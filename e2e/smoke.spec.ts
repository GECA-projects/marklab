import fs from "node:fs";
import path from "node:path";
import { expect, test, type Page } from "@playwright/test";

function getDemoPassword(): string {
  const envPath = path.resolve(process.cwd(), ".env.local");
  if (fs.existsSync(envPath) && typeof process.loadEnvFile === "function") {
    process.loadEnvFile(envPath);
  }
  const pw = process.env.SEED_DEMO_PASSWORD;
  if (!pw) {
    throw new Error("SEED_DEMO_PASSWORD must be set in .env.local for E2E checks.");
  }
  return pw;
}

async function collectNextDevErrors(page: Page): Promise<string[]> {
  return page.evaluate(() => {
    const errors: string[] = [];
    const portals = document.querySelectorAll("nextjs-portal");
    portals.forEach((portal) => {
      const shadow = portal.shadowRoot;
      if (!shadow) return;
      const visibleParts: string[] = [];
      shadow.childNodes.forEach((node) => {
        if (node.nodeType === Node.ELEMENT_NODE) {
          const el = node as HTMLElement;
          if (el.tagName === "STYLE" || el.tagName === "SCRIPT") return;
          const t = (el.innerText ?? el.textContent ?? "").replace(/\s+/g, " ").trim();
          if (t) visibleParts.push(t);
        }
      });
      const visibleText = visibleParts.join(" ").trim();
      if (
        visibleText.length > 0 &&
        (/\b\d+\s+Issue/i.test(visibleText) ||
          /Blocking Route|Runtime Error|Unhandled|Hydration|Error Type/i.test(
            visibleText,
          ))
      ) {
        errors.push(visibleText.slice(0, 500));
      }
    });
    return errors;
  });
}

function attachRuntimeWatchers(page: Page) {
  const pageErrors: string[] = [];
  const consoleErrors: string[] = [];

  page.on("pageerror", (err) => {
    pageErrors.push(err.message);
  });
  page.on("console", (msg) => {
    if (msg.type() === "error") {
      consoleErrors.push(msg.text());
    }
  });

  return { pageErrors, consoleErrors };
}

async function assertCleanRuntime(
  page: Page,
  watchers: { pageErrors: string[]; consoleErrors: string[] },
) {
  await page.waitForTimeout(700);
  const devIssues = await collectNextDevErrors(page);
  expect(watchers.pageErrors, "Uncaught page errors").toEqual([]);
  expect(watchers.consoleErrors, "Browser console errors").toEqual([]);
  expect(devIssues, "Next.js DevTools overlay issues").toEqual([]);
}

async function signInThroughUi(page: Page, email: string, password: string) {
  await page.goto("/login");
  await page.getByLabel("Institutional Email").fill(email);
  await page.getByLabel("Password").fill(password);
  await page.getByRole("button", { name: "Sign in" }).click();
}

test.describe("MarkLab Phase 1 & 2 E2E verification", () => {
  test("unauthenticated visits redirect to /login with zero dev errors", async ({
    page,
  }) => {
    const watchers = attachRuntimeWatchers(page);
    await page.goto("/admin/structure");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText("Sign in to MarkLab")).toBeVisible();
    await assertCleanRuntime(page, watchers);
  });

  test("admin navigates structure/users/allocations and creates a persisted entity without code edits", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    await signInThroughUi(page, "admin.demo@geca.ac.in", password);
    await expect(page).toHaveURL(/\/admin/, { timeout: 20_000 });
    await expect(
      page.getByRole("heading", { name: "Platform Administration" }),
    ).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.goto("/admin/structure");
    await expect(
      page.getByRole("heading", { name: "Academic Setup" }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Classes & Batches" }).click();

    const uniqueBatch = `Batch T${Date.now().toString().slice(-4)}`;
    await page.getByPlaceholder("e.g., Batch C").fill(uniqueBatch);
    await page.getByRole("button", { name: "Create Batch" }).click();
    await expect(page.getByText(`Added ${uniqueBatch}.`)).toBeVisible();

    await page.reload();
    await page.getByRole("button", { name: "Classes & Batches" }).click();
    await expect(page.getByText(uniqueBatch)).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.goto("/admin/users");
    await expect(
      page.getByRole("heading", { name: "Users & Roster" }),
    ).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.goto("/admin/allocations");
    await expect(
      page.getByRole("heading", { name: "Teaching Allocations & Enrollments" }),
    ).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("theory teacher sees both allocated offerings, cannot open admin or practical-only API", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    await signInThroughUi(page, "teacher.theory@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await expect(page.getByText("2 Assigned Offerings")).toBeVisible();
    await expect(page.getByText("Object Oriented Programming")).toBeVisible();
    await expect(page.getByText("Database Management Systems")).toBeVisible();
    await assertCleanRuntime(page, watchers);

    const offeringId = "geca-it-geca-2026-27-sy-it-geca-it-it201";
    const theoryRes = await page.request.get(
      `/api/teacher/offerings/${offeringId}?component=theory`,
    );
    expect(theoryRes.status()).toBe(200);

    const practicalRes = await page.request.get(
      `/api/teacher/offerings/${offeringId}?component=practical`,
    );
    expect(practicalRes.status()).toBe(403);

    await page.goto("/admin/structure");
    await expect(page).toHaveURL(/\/unauthorized/);
    await assertCleanRuntime(page, watchers);

    await page.goto("/teacher");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("practical-only teacher cannot access theory resources or unallocated offerings", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    await signInThroughUi(page, "teacher.practical@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await expect(page.getByText("1 Assigned Offering")).toBeVisible();
    await expect(page.getByText("Object Oriented Programming")).toBeVisible();
    await expect(page.getByText("Database Management Systems")).toHaveCount(0);
    await assertCleanRuntime(page, watchers);

    const oopId = "geca-it-geca-2026-27-sy-it-geca-it-it201";
    const dbmsId = "geca-it-geca-2026-27-sy-it-geca-it-it202";

    const oopPractical = await page.request.get(
      `/api/teacher/offerings/${oopId}?component=practical`,
    );
    expect(oopPractical.status()).toBe(200);

    const oopTheory = await page.request.get(
      `/api/teacher/offerings/${oopId}?component=theory`,
    );
    expect(oopTheory.status()).toBe(403);

    const dbmsAny = await page.request.get(`/api/teacher/offerings/${dbmsId}`);
    expect(dbmsAny.status()).toBe(403);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("student sees enrolled class, batch, subjects, and is blocked from admin/teacher", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    await signInThroughUi(page, "bt25f06f001@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    await expect(page.getByText("SY IT").first()).toBeVisible();
    await expect(page.getByText("Batch A")).toBeVisible();
    await expect(page.getByText("Object Oriented Programming")).toBeVisible();
    await expect(page.getByText("Database Management Systems")).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.goto("/admin/allocations");
    await expect(page).toHaveURL(/\/unauthorized/);
    await assertCleanRuntime(page, watchers);

    await page.goto("/student");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("HOD manages department approvals and teacher views approved student roster", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    // Public /onboarding rejects unlisted student email cleanly
    await page.goto("/onboarding");
    await expect(
      page.getByRole("heading", { name: "First-Time Student Activation" }),
    ).toBeVisible();
    await page.getByLabel("College Email").fill("notlisted999@geca.ac.in");
    await page.getByLabel("Set Password (min 8 characters)").fill(password);
    await page
      .getByRole("button", { name: "Activate Student Account" })
      .click();
    await expect(
      page.getByText(/not on the approved subject roster/i),
    ).toBeVisible();
    // Clear the intentional HTTP 403 resource log produced by the negative allowlist check.
    watchers.consoleErrors.length = 0;

    // HOD signs in -> can access /teacher/onboarding and /teacher/roster, blocked from /admin
    await signInThroughUi(page, "hod.it@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/onboarding");
    await expect(
      page.getByRole("heading", { name: "Department Faculty Approvals" }),
    ).toBeVisible();

    await page.goto("/teacher/roster");
    await expect(
      page.getByRole("heading", {
        name: "Approved Student Roster",
        exact: true,
      }),
    ).toBeVisible();
    await expect(page.getByText("bt25f06f001@geca.ac.in")).toBeVisible();

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/unauthorized/);
    await assertCleanRuntime(page, watchers);

    await page.goto("/teacher");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("Phase 3 golden path: publish batch practical + targeted theory, student PDF upload, cross-student isolation", async ({
    page,
  }) => {
    test.setTimeout(90_000);
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);
    const suffix = Date.now().toString().slice(-4);
    const practicalTitle = `OOP Lab ${suffix}`;
    const theoryTitle = `Targeted Theory ${suffix}`;

    // 1. Practical teacher publishes 1 master practical with different deadlines for Batch A & B
    await signInThroughUi(page, "teacher.practical@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/activities");
    await expect(
      page.getByRole("heading", { name: "Assignments & Practicals" }),
    ).toBeVisible();

    await page.getByLabel("Practical Aim / Title").fill(practicalTitle);
    await page
      .getByLabel("Master Instructions")
      .fill("Write a C++ program for operator overloading and upload PDF.");
    await page.getByLabel("Batch A Deadline").fill("2026-12-10");
    await page.getByLabel("Batch B Deadline").fill("2026-12-18");
    await page
      .getByRole("button", { name: "Publish Master Practical" })
      .click();
    await expect(page.getByText("Published successfully.")).toBeVisible();
    await expect(page.getByText(practicalTitle)).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 2. Theory teacher publishes a theory assignment targeted ONLY to Student A (bt25f06f001)
    await signInThroughUi(page, "teacher.theory@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/activities");
    await page.getByLabel("Assignment Title").fill(theoryTitle);
    await page
      .getByLabel("Instructions")
      .fill("Targeted theory assignment for Aarav Patil only.");
    await page.getByRole("button", { name: "Specific Student(s)" }).click();
    await page.getByLabel(/Aarav Patil/i).check();
    await page
      .getByRole("button", { name: "Publish Theory Assignment" })
      .click();
    await expect(page.getByText("Published successfully.")).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 3. Student A logs in -> sees Batch A deadline (2026-12-10) + targeted theory, uploads a PDF
    await signInThroughUi(page, "bt25f06f001@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/work");
    const practicalCard = page
      .locator(".bento-card")
      .filter({ hasText: practicalTitle });
    await expect(practicalCard).toBeVisible();
    await expect(practicalCard.getByText("Deadline: 2026-12-10")).toBeVisible();
    await expect(practicalCard.getByText("Deadline: 2026-12-18")).toHaveCount(0);
    await expect(page.getByText(theoryTitle)).toBeVisible();

    // Upload real PDF bytes to the Master Practical card
    await practicalCard.locator('input[type="file"]').setInputFiles({
      name: `oop-lab-${suffix}.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%MarkLab E2E Student PDF\n", "utf8"),
    });
    await practicalCard.getByRole("button", { name: "Upload PDF" }).click();
    await expect(
      page.getByText(/Uploaded PDF successfully \(Revision #1\)/),
    ).toBeVisible();

    await page.reload();
    const openPdfLink = page
      .locator(".bento-card")
      .filter({ hasText: practicalTitle })
      .getByRole("link", { name: "Open PDF" });
    await expect(openPdfLink).toBeVisible();
    const pdfHref = await openPdfLink.getAttribute("href");
    expect(pdfHref).toBeTruthy();

    const ownPdfRes = await page.request.get(pdfHref!);
    expect(ownPdfRes.status()).toBe(200);
    expect(ownPdfRes.headers()["content-type"]).toContain("application/pdf");

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 4. Student B logs in -> sees Batch B deadline (2026-12-18), NOT targeted theory, and gets 403 on Student A's PDF
    await signInThroughUi(page, "bt25f06f002@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/work");
    const practicalCardB = page
      .locator(".bento-card")
      .filter({ hasText: practicalTitle });
    await expect(practicalCardB).toBeVisible();
    await expect(practicalCardB.getByText("Deadline: 2026-12-18")).toBeVisible();
    await expect(practicalCardB.getByText("Deadline: 2026-12-10")).toHaveCount(0);
    await expect(page.getByText(theoryTitle)).toHaveCount(0);

    const otherPdfRes = await page.request.get(pdfHref!);
    expect(otherPdfRes.status()).toBe(403);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 5. Practical teacher logs in -> sees Student A's submission and can open the PDF
    await signInThroughUi(page, "teacher.practical@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/activities");
    await expect(page.getByText(`oop-lab-${suffix}.pdf`).first()).toBeVisible();
    const teacherPdfRes = await page.request.get(pdfHref!);
    expect(teacherPdfRes.status()).toBe(200);
    expect(teacherPdfRes.headers()["content-type"]).toContain("application/pdf");

    await assertCleanRuntime(page, watchers);
  });

  test("Phase 4 golden path: My Signature -> correction request -> resubmit -> index Approve with signature & date -> post-approval revision invalidation", async ({
    page,
  }) => {
    test.setTimeout(120_000);
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);
    const suffix = Date.now().toString().slice(-4);
    const practicalTitle = `Phase4 Eval Lab ${suffix}`;

    // Minimal valid 1x1 PNG image for My Signature upload
    const validPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );

    // 1. Practical teacher registers/updates My Signature and publishes a practical
    await signInThroughUi(page, "teacher.practical@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/settings");
    await expect(
      page.getByRole("heading", { name: /Teacher Settings/ }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Upload PNG / JPEG" }).click();
    await page.locator("#sig-file").setInputFiles({
      name: "demo-sig.png",
      mimeType: "image/png",
      buffer: validPng,
    });
    const confirmBox = page.locator('input[type="checkbox"]');
    if ((await confirmBox.count()) > 0) {
      await confirmBox.check();
    }
    await page
      .getByRole("button", {
        name: /Save My Signature|Replace Saved Signature/,
      })
      .click();
    await expect(page.getByText(/Signature saved cleanly/)).toBeVisible();
    await expect(page.getByText(/Ready for practical index approvals/)).toBeVisible();

    await page.goto("/teacher/activities");
    await page.getByLabel("Practical Aim / Title").fill(practicalTitle);
    await page
      .getByLabel("Master Instructions")
      .fill("Implement operator overloading and submit scanned PDF.");
    await page
      .getByRole("button", { name: "Publish Master Practical" })
      .click();
    await expect(page.getByText("Published successfully.")).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 2. Student A uploads Revision #1 PDF
    await signInThroughUi(page, "bt25f06f001@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/work");
    const pracCard1 = page
      .locator(".bento-card")
      .filter({ hasText: practicalTitle });
    await expect(pracCard1).toBeVisible();
    await pracCard1.locator('input[type="file"]').setInputFiles({
      name: `rev1-${suffix}.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%Rev 1\n", "utf8"),
    });
    await pracCard1.getByRole("button", { name: "Upload PDF" }).click();
    await expect(
      page.getByText(/Uploaded PDF successfully \(Revision #1\)/),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 3. Theory teacher cannot evaluate or access Practical teacher's evaluation queue
    await signInThroughUi(page, "teacher.theory@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/evaluations");
    await expect(page.getByText(practicalTitle)).toHaveCount(0);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 4. Practical teacher requests corrections on Revision #1
    await signInThroughUi(page, "teacher.practical@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/evaluations");
    const queueCard1 = page
      .locator(".bento-card")
      .filter({ hasText: practicalTitle });
    await expect(queueCard1).toBeVisible();
    await queueCard1
      .getByPlaceholder(/Optional approval remarks/i)
      .fill("Include sample output page and resubmit.");
    await queueCard1.getByRole("button", { name: "Request Corrections" }).click();
    await expect(
      page.getByText("Correction feedback sent to the student."),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 5. Student A sees correction feedback and resubmits Revision #2
    await signInThroughUi(page, "bt25f06f001@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/work");
    const pracCard2 = page
      .locator(".bento-card")
      .filter({ hasText: practicalTitle });
    await expect(
      pracCard2.getByText(/Include sample output page and resubmit\./),
    ).toBeVisible();
    await pracCard2.locator('input[type="file"]').setInputFiles({
      name: `rev2-${suffix}.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%Rev 2\n", "utf8"),
    });
    await pracCard2.getByRole("button", { name: "Resubmit PDF" }).click();
    await expect(
      page.getByText(/Uploaded PDF successfully \(Revision #2\)/),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 6. Practical teacher approves directly inside Student Practical Index signature column
    await signInThroughUi(page, "teacher.practical@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/evaluations");
    await page
      .getByRole("button", { name: /Student Practical Indexes/ })
      .click();
    const indexRow = page.locator("tr").filter({ hasText: practicalTitle });
    await expect(indexRow).toBeVisible();
    await indexRow.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(
      page.getByText(/Submission approved as Completed/),
    ).toBeVisible();
    await expect(indexRow.getByText(/Approved: \d{4}-\d{2}-\d{2}/)).toBeVisible();
    await expect(indexRow.locator("img")).toBeVisible();

    // Persistence across reload
    await page.reload();
    await page
      .getByRole("button", { name: /Student Practical Indexes/ })
      .click();
    const reloadedRow = page.locator("tr").filter({ hasText: practicalTitle });
    await expect(reloadedRow.getByText(/Approved: \d{4}-\d{2}-\d{2}/)).toBeVisible();
    await expect(reloadedRow.locator("img")).toBeVisible();
    await page.waitForFunction(() =>
      Array.from(document.querySelectorAll("img")).every((img) => img.complete),
    );

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 7. Student A views Digital Practical Index -> sees saved teacher signature + approval date,
    // and uploading Revision #3 invalidates prior approval
    await signInThroughUi(page, "bt25f06f001@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/index");
    const stuIndexRow = page.locator("tr").filter({ hasText: practicalTitle });
    await expect(stuIndexRow).toBeVisible();
    await expect(stuIndexRow.getByText("Completed")).toBeVisible();
    await expect(stuIndexRow.getByText(/Approved: \d{4}-\d{2}-\d{2}/)).toBeVisible();
    const sigSrc = await stuIndexRow.locator("img").getAttribute("src");
    expect(sigSrc).toBeTruthy();

    const sigRes = await page.request.get(sigSrc!);
    expect(sigRes.status()).toBe(200);
    expect(sigRes.headers()["content-type"]).toContain("image/png");

    // Post-approval Revision #3 invalidates prior approval rather than keeping it
    await page.goto("/student/work");
    const pracCard3 = page
      .locator(".bento-card")
      .filter({ hasText: practicalTitle });
    await pracCard3.locator('input[type="file"]').setInputFiles({
      name: `rev3-${suffix}.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%Rev 3\n", "utf8"),
    });
    await pracCard3.getByRole("button", { name: "Resubmit PDF" }).click();
    await expect(
      page.getByText(/Uploaded PDF successfully \(Revision #3\)/),
    ).toBeVisible();
    await expect(
      pracCard3.getByText(/prior approval no longer applies/i),
    ).toBeVisible();

    await page.goto("/student/index");
    const invalidatedRow = page
      .locator("tr")
      .filter({ hasText: practicalTitle });
    await expect(
      invalidatedRow.getByText(/Re-approval Required/i),
    ).toBeVisible();
    await expect(invalidatedRow.locator("img")).toHaveCount(0);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 8. Student B cannot fetch Student A's approval signature asset
    await signInThroughUi(page, "bt25f06f002@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    const forbiddenSigRes = await page.request.get(sigSrc!);
    expect(forbiddenSigRes.status()).toBe(403);

    await assertCleanRuntime(page, watchers);
  });

  test("Phase 5 golden path: Batch Tracker -> HOD signature & PA delegation -> incomplete block + teacher flag -> PA certifies as HOD -> PDF index export -> revocation", async ({
    page,
  }) => {
    test.setTimeout(150_000);
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);
    const suffix = Date.now().toString().slice(-5);
    const validPng = Buffer.from(
      "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==",
      "base64",
    );

    // 1. Admin provisions an isolated Class, Batch A, Practical Subject/Offering,
    //    allocates teacher.practical@geca.ac.in, and creates + enrolls a clean E2E student
    await signInThroughUi(page, "admin.demo@geca.ac.in", password);
    await expect(page).toHaveURL(/\/admin/);

    const clsRes = await page.request.post("/api/admin/structure", {
      data: {
        entityType: "class",
        data: {
          tenantId: "geca",
          departmentId: "geca-it",
          programId: "geca-it-btech-it",
          academicSessionId: "geca-2026-27",
          yearLabel: "Second Year",
          semesterLabel: "Semester 3",
          name: `P5 Class ${suffix}`,
        },
      },
    });
    expect(clsRes.status()).toBe(201);
    const classId = ((await clsRes.json()) as { item: { id: string } }).item.id;

    const batchRes = await page.request.post("/api/admin/structure", {
      data: {
        entityType: "batch",
        data: {
          tenantId: "geca",
          departmentId: "geca-it",
          classId,
          name: "Batch A",
        },
      },
    });
    expect(batchRes.status()).toBe(201);
    const batchId = ((await batchRes.json()) as { item: { id: string } }).item.id;

    const subjRes = await page.request.post("/api/admin/structure", {
      data: {
        entityType: "subject",
        data: {
          tenantId: "geca",
          departmentId: "geca-it",
          code: `P5LAB${suffix}`,
          name: `Phase5 Lab ${suffix}`,
          shortName: `P5-${suffix}`,
          hasTheory: false,
          hasPractical: true,
        },
      },
    });
    expect(subjRes.status()).toBe(201);
    const subjectId = ((await subjRes.json()) as { item: { id: string } }).item.id;

    const offRes = await page.request.post("/api/admin/structure", {
      data: {
        entityType: "offering",
        data: {
          tenantId: "geca",
          departmentId: "geca-it",
          academicSessionId: "geca-2026-27",
          classId,
          subjectId,
        },
      },
    });
    expect(offRes.status()).toBe(201);
    const offeringId = ((await offRes.json()) as { item: { id: string } }).item.id;

    const p5TeacherEmail = `teacher.p5.${suffix}@geca.ac.in`;
    const teacherRes = await page.request.post("/api/admin/users", {
      data: {
        email: p5TeacherEmail,
        displayName: `Phase5 Teacher ${suffix}`,
        password,
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["teacher"],
        yearLevels: ["Second Year"],
      },
    });
    expect(teacherRes.status()).toBe(201);
    const pracTeacherUid = ((await teacherRes.json()) as { user: { uid: string } }).user.uid;

    const allocRes = await page.request.post("/api/admin/allocations", {
      data: {
        kind: "allocation",
        data: {
          subjectOfferingId: offeringId,
          teacherId: pracTeacherUid,
          component: "practical",
          batchIds: [batchId],
        },
      },
    });
    expect(allocRes.status()).toBe(201);

    const stuEmail = `bt25f06p5${suffix}@geca.ac.in`;
    const stuRes = await page.request.post("/api/admin/users", {
      data: {
        email: stuEmail,
        displayName: `Phase5 Student ${suffix}`,
        password,
        tenantId: "geca",
        departmentId: "geca-it",
        roles: ["student"],
        classId,
        batchId,
        rollNo: `bt25p5${suffix}`,
      },
    });
    expect(stuRes.status()).toBe(201);
    const studentId = ((await stuRes.json()) as { user: { uid: string } }).user.uid;

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 2. Isolated Phase 5 teacher saves signature and publishes 2 practicals for the new offering
    await signInThroughUi(page, p5TeacherEmail, password);
    await expect(page).toHaveURL(/\/teacher/);

    const sigCheck = (await (
      await page.request.get("/api/teacher/signature")
    ).json()) as { profile: unknown };
    if (!sigCheck.profile) {
      await page.goto("/teacher/settings");
      await page.getByRole("button", { name: "Upload PNG / JPEG" }).click();
      await page.locator("#sig-file").setInputFiles({
        name: "prac-sig.png",
        mimeType: "image/png",
        buffer: validPng,
      });
      await page.getByRole("button", { name: /Save My Signature/ }).click();
      await expect(page.getByText(/Signature saved cleanly/)).toBeVisible();
    }

    const p1Title = `P5 Prac 1 ${suffix}`;
    const p2Title = `P5 Prac 2 ${suffix}`;

    for (const [num, title] of [
      [1, p1Title],
      [2, p2Title],
    ] as const) {
      const actRes = await page.request.post("/api/teacher/activities", {
        data: {
          type: "practical",
          subjectOfferingId: offeringId,
          practicalNumber: num,
          title,
          instructions: `Complete ${title} and upload PDF.`,
          requiresLabVerification: false,
          batches: [
            {
              batchId,
              labDate: "2026-12-01",
              dueAt: "2026-12-02",
            },
          ],
        },
      });
      expect(actRes.status()).toBe(201);
    }

    // Teacher opens Batch Tracker -> checks "Show Not Submitted Only" sees new student before upload
    await page.goto("/teacher/tracker");
    await page.locator("#trk-class").selectOption(classId);
    await page.getByRole("button", { name: /Show Not Submitted Only/ }).click();
    await expect(
      page.getByText(`Phase5 Student ${suffix}`),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 3. New student uploads ONLY Practical #1 (leaves Practical #2 missing!)
    await signInThroughUi(page, stuEmail, password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/work");
    const p1Card = page.locator(".bento-card").filter({ hasText: p1Title });
    await expect(p1Card).toBeVisible();
    await p1Card.locator('input[type="file"]').setInputFiles({
      name: `p1-${suffix}.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%P5 P1\n", "utf8"),
    });
    await p1Card.getByRole("button", { name: "Upload PDF" }).click();
    await expect(
      page.getByText(/Uploaded PDF successfully \(Revision #1\)/),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // Teacher approves Practical #1 (now 1/2 completed -> incomplete!)
    await signInThroughUi(page, p5TeacherEmail, password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto(
      `/teacher/evaluations?view=index&key=${encodeURIComponent(`${offeringId}:${studentId}`)}`,
    );
    const p1IdxRow = page.locator("tr").filter({ hasText: p1Title });
    await p1IdxRow.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByText(/Submission approved as Completed/)).toBeVisible();
    await expect(p1IdxRow.locator("img")).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 4. HOD registers HOD Signature, grants PA delegation, sees Incomplete Warning + flags teacher
    await signInThroughUi(page, "hod.it@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/certifications");
    await expect(
      page.getByRole("heading", { name: /HOD Practical Index Certification/ }),
    ).toBeVisible();

    // Save/replace HOD signature via upload
    await page.getByRole("button", { name: "Upload", exact: true }).click();
    await page.locator("#hod-sig-file").setInputFiles({
      name: "hod-sig.png",
      mimeType: "image/png",
      buffer: validPng,
    });
    const hodReplaceChk = page
      .locator("label")
      .filter({ hasText: /Confirm replacement of active HOD signature/ })
      .locator('input[type="checkbox"]');
    if ((await hodReplaceChk.count()) > 0) {
      await hodReplaceChk.check();
    }
    await page
      .getByRole("button", { name: /Save HOD Signature|Replace HOD Signature/ })
      .click();
    await expect(page.getByText("HOD certification signature saved.")).toBeVisible();

    // Grant PA delegation if not already active
    await page.locator("#pa-email-input").fill("pa.it@geca.ac.in");
    await page
      .getByRole("button", { name: "Grant PA Certification Access" })
      .click();
    await expect(
      page.getByText(/Delegated final HOD certification authority|already holds active/),
    ).toBeVisible();

    // Verify incomplete student index cannot be certified (button disabled + API 409) & flag teacher
    const candCard = page
      .locator(".rounded-\\[18px\\]")
      .filter({ hasText: `Phase5 Student ${suffix}` });
    await expect(candCard.getByText("Incomplete (1/2)")).toBeVisible();
    await expect(
      candCard.getByRole("button", { name: /Certify Index/ }),
    ).toBeDisabled();

    const blockedCertRes = await page.request.post("/api/certifications", {
      data: { subjectOfferingId: offeringId, studentId },
    });
    expect(blockedCertRes.status()).toBe(409);

    await candCard
      .getByRole("button", { name: /Flag Teacher to Review/ })
      .click();
    await expect(
      page.getByText(/Incomplete-work alert sent to the allocated practical teacher/),
    ).toBeVisible();

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 5. Teacher sees HOD incomplete alert on Batch Tracker -> resolves/completes Practical #2
    await signInThroughUi(page, p5TeacherEmail, password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/tracker");
    await expect(
      page.getByText(/Incomplete Index Alerts from HOD Office/),
    ).toBeVisible();
    await expect(page.getByText(`Phase5 Student ${suffix}`).first()).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // Student uploads Practical #2
    await signInThroughUi(page, stuEmail, password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/work");
    const p2Card = page.locator(".bento-card").filter({ hasText: p2Title });
    await p2Card.locator('input[type="file"]').setInputFiles({
      name: `p2-${suffix}.pdf`,
      mimeType: "application/pdf",
      buffer: Buffer.from("%PDF-1.4\n%P5 P2\n", "utf8"),
    });
    await p2Card.getByRole("button", { name: "Upload PDF" }).click();
    await expect(
      page.getByText(/Uploaded PDF successfully \(Revision #1\)/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // Teacher approves Practical #2 (now 2/2 Complete!)
    await signInThroughUi(page, p5TeacherEmail, password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto(
      `/teacher/evaluations?view=index&key=${encodeURIComponent(`${offeringId}:${studentId}`)}`,
    );
    const p2IdxRow = page.locator("tr").filter({ hasText: p2Title });
    await p2IdxRow.getByRole("button", { name: "Approve", exact: true }).click();
    await expect(page.getByText(/Submission approved as Completed/)).toBeVisible();
    await expect(p2IdxRow.locator("img")).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 6. PA logs in -> cannot access teacher or admin routes -> certifies 2/2 index as HOD ONLY (no "on behalf of") -> PDF downloads
    await signInThroughUi(page, "pa.it@geca.ac.in", password);
    await expect(page).toHaveURL(/\/pa/);

    // PA cannot open teacher evaluation or admin routes
    await page.goto("/teacher/evaluations");
    await expect(page).toHaveURL(/\/unauthorized/);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/unauthorized/);

    await page.goto("/pa");
    await expect(page.getByText(/on behalf of/i)).toHaveCount(0);

    const paCandCard = page
      .locator(".rounded-\\[18px\\]")
      .filter({ hasText: `Phase5 Student ${suffix}` });
    await expect(paCandCard.getByText("100% Complete · Ready")).toBeVisible();
    await paCandCard
      .getByRole("button", { name: "Certify Index (as HOD)" })
      .click();
    await expect(page.getByText(/Certified by HOD \(IT\)/).first()).toBeVisible();
    await expect(page.getByText(/on behalf of/i)).toHaveCount(0);

    const pdfUrl = `/api/files/index-pdf?offeringId=${encodeURIComponent(offeringId)}&studentId=${encodeURIComponent(studentId)}&download=1`;
    const pdfRes = await page.request.get(pdfUrl);
    expect(pdfRes.status()).toBe(200);
    expect(pdfRes.headers()["content-type"]).toContain("application/pdf");
    const pdfBuf = await pdfRes.body();
    expect(pdfBuf.subarray(0, 5).toString("ascii")).toBe("%PDF-");

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 7. Student checks /student/index -> sees HOD certification, signature, Verification ID, PDF export
    await signInThroughUi(page, stuEmail, password);
    await expect(page).toHaveURL(/\/student/);
    await page.goto("/student/index");
    await expect(page.getByText(/Certified by HOD \(IT\)/).first()).toBeVisible();
    await expect(page.getByText(/on behalf of/i)).toHaveCount(0);
    await expect(
      page.getByRole("link", { name: /Export Index PDF/ }),
    ).toBeVisible();
    const stuPdfRes = await page.request.get(pdfUrl);
    expect(stuPdfRes.status()).toBe(200);

    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    // 8. HOD revokes PA delegation -> PA is blocked from future certifications; Admin Overview reflects real counts
    await signInThroughUi(page, "hod.it@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await page.goto("/teacher/certifications");
    const revokeBtn = page.getByRole("button", { name: "Revoke" }).first();
    await revokeBtn.click();
    await expect(
      page.getByText(/Certification delegation revoked/),
    ).toBeVisible();
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await signInThroughUi(page, "pa.it@geca.ac.in", password);
    await expect(page).toHaveURL(/\/pa/);
    await expect(
      page.getByText("No active HOD certification delegation"),
    ).toBeVisible();
    const revokedRes = await page.request.post("/api/certifications", {
      data: { subjectOfferingId: offeringId, studentId },
    });
    expect(revokedRes.status()).toBe(403);
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);

    await signInThroughUi(page, "admin.demo@geca.ac.in", password);
    await expect(page).toHaveURL(/\/admin/);
    await expect(page.getByText("HOD Certified Indexes")).toBeVisible();

    // Clean up temporary Phase 5 class/offering so subsequent runs see clean seeded state
    await page.request.patch("/api/admin/structure", {
      data: {
        entityType: "offering",
        data: { id: offeringId, status: "inactive" },
      },
    });
    await page.request.patch("/api/admin/structure", {
      data: {
        entityType: "class",
        data: { id: classId, status: "inactive" },
      },
    });
    await page.request.patch("/api/admin/structure", {
      data: {
        entityType: "subject",
        data: { id: subjectId, status: "inactive" },
      },
    });

    await assertCleanRuntime(page, watchers);
  });
});
