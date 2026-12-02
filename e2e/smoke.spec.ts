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
    await expect(page).toHaveURL(/\/admin/);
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
  });
});
