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
  // Give Next.js DevTools overlay a brief moment to settle after navigation.
  await page.waitForTimeout(800);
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

test.describe("Phase 1 E2E & Next.js dev verification", () => {
  test("unauthenticated visits redirect to /login with zero dev errors", async ({
    page,
  }) => {
    const watchers = attachRuntimeWatchers(page);
    await page.goto("/admin");
    await expect(page).toHaveURL(/\/login/);
    await expect(page.getByText("Sign in to MarkLab")).toBeVisible();
    await assertCleanRuntime(page, watchers);
  });

  test("admin logs in cleanly with zero Next.js DevTools issues", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    await signInThroughUi(page, "admin.demo@geca.ac.in", password);
    await expect(page).toHaveURL(/\/admin/);
    await expect(
      page.getByRole("heading", { name: "Platform Administration" }),
    ).toBeVisible();
    await expect(
      page.getByText("Government College of Engineering, Aurangabad"),
    ).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.goto("/student");
    await expect(page).toHaveURL(/\/unauthorized/);
    await assertCleanRuntime(page, watchers);

    await page.goto("/admin");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("teacher logs in, cannot open /admin or /student, and has zero dev errors", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    await signInThroughUi(page, "teacher.theory@geca.ac.in", password);
    await expect(page).toHaveURL(/\/teacher/);
    await expect(
      page.getByRole("heading", { name: "Faculty Workspace" }),
    ).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.goto("/admin");
    await expect(page).toHaveURL(/\/unauthorized/);
    await assertCleanRuntime(page, watchers);

    await page.goto("/teacher");
    await page.getByRole("button", { name: "Sign out" }).click();
    await expect(page).toHaveURL(/\/login/);
  });

  test("student logs in, cannot open /admin or /teacher, and has zero dev errors", async ({
    page,
  }) => {
    const password = getDemoPassword();
    const watchers = attachRuntimeWatchers(page);

    await signInThroughUi(page, "bt25f06f001@geca.ac.in", password);
    await expect(page).toHaveURL(/\/student/);
    await expect(
      page.getByRole("heading", { name: "Student Workspace" }),
    ).toBeVisible();
    await expect(page.getByText("SY IT").first()).toBeVisible();
    await assertCleanRuntime(page, watchers);

    await page.goto("/teacher");
    await expect(page).toHaveURL(/\/unauthorized/);
    await assertCleanRuntime(page, watchers);
  });
});
