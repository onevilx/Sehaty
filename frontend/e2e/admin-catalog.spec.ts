import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";

interface Fixture {
  runId: string;
  resourceId: string;
  users: Record<string, { email: string; password: string; token: string }>;
}
const root = path.resolve(import.meta.dirname, "../..");
const evidence = path.join(root, ".impeccable/review/catalog");

async function verifySidebarMotion(page: Page) {
  const result = await page.evaluate(
    () =>
      new Promise<{ duration: number | string | null; intermediate: boolean }>(
        (resolve) => {
          const shell = document.querySelector<HTMLElement>(".shared-shell")!;
          const main = shell.querySelector<HTMLElement>(".doctor-main")!;
          const rtl = getComputedStyle(shell).direction === "rtl";
          const edge = () => {
            const rect = main.getBoundingClientRect();
            return rtl ? rect.right : rect.left;
          };
          const before = edge();
          shell
            .querySelector(".shell-toggle")!
            .dispatchEvent(
              new MouseEvent("click", { bubbles: true, detail: 1 }),
            );
          requestAnimationFrame(() => {
            const animation = main.getAnimations()[0];
            const duration = animation?.effect?.getTiming().duration ?? null;
            if (!animation || typeof duration !== "number") {
              resolve({ duration, intermediate: false });
              return;
            }
            // Inspect a stable point on the timeline rather than racing page load.
            animation.pause();
            animation.currentTime = duration / 4;
            const during = edge();
            animation.finish();
            const after = edge();
            const min = Math.min(before, after),
              max = Math.max(before, after);
            resolve({
              duration,
              intermediate:
                max - min > 100 && during > min + 5 && during < max - 5,
            });
          });
        },
      ),
  );
  // Test the production CSS token too: minification may turn 220ms into .22s.
  expect(result.duration).toBe(220);
  expect(result.intermediate).toBe(true);
  await page.locator(".shell-desktop-sidebar .shell-toggle").click();
  await page
    .locator(".doctor-main")
    .evaluate((main) =>
      Promise.all(
        main
          .getAnimations()
          .map((animation) => animation.finished.catch(() => {})),
      ),
    );
}
let fixture: Fixture | undefined;
const fixtureCommand = (action: string, input?: string) =>
  execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "node",
      "scripts/browser-fixture.cjs",
      action,
    ],
    { cwd: root, input, encoding: "utf8", timeout: 30000 },
  );

test.describe("Admin Catalog with the existing backend", () => {
  test.beforeAll(() => {
    fixture = JSON.parse(fixtureCommand("create"));
  });
  test.afterAll(() => {
    if (!fixture) return;
    // Delete only the machine created by this run. The production endpoint retires it.
    const cleanup = `const {PrismaClient}=require('@prisma/client');const fs=require('fs');const p=new PrismaClient();const runId=JSON.parse(fs.readFileSync(0,'utf8'));p.resource.deleteMany({where:{name:{startsWith:'Catalog browser '+runId},type:'MACHINE',userId:null}}).finally(()=>p.$disconnect());`;
    try {
      execFileSync(
        "docker",
        ["compose", "exec", "-T", "backend", "node", "-e", cleanup],
        { cwd: root, input: JSON.stringify(fixture.runId), timeout: 30000 },
      );
    } finally {
      fixtureCommand("cleanup", JSON.stringify(fixture));
    }
  });

  test("creates, edits, filters, changes status, retires and links to the selected schedule in EN/AR", async ({
    page,
  }) => {
    const current = fixture!;
    fs.mkdirSync(evidence, { recursive: true });
    const name = `Catalog browser ${current.runId}`;
    const errors: string[] = [];
    const invalidMutations: string[] = [];
    const a11yWarnings: string[] = [];
    page.on("pageerror", (error) => errors.push(error.message));
    page.on("console", (message) => {
      if (/Missing.*(Title|Description)/.test(message.text()))
        a11yWarnings.push(message.text());
    });
    page.on("request", (request) => {
      if (
        request.method() !== "GET" &&
        /\/api\/(slots|schedules|queue|doctor)\b/.test(
          new URL(request.url()).pathname,
        )
      )
        invalidMutations.push(request.url());
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.locator('input[type="email"]').fill(current.users.admin.email);
    await page
      .locator('input[type="password"]')
      .fill(current.users.admin.password);
    await page.locator('button[type="submit"]').click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto("/admin/resources");
    await expect(
      page.getByRole("heading", { name: "Resource catalog" }),
    ).toBeVisible();
    await verifySidebarMotion(page);
    await expect(
      page.getByRole("button", { name: "+ Add resource" }),
    ).toBeEnabled();
    await expect(
      page.locator(
        '.shell-desktop-sidebar .admin-nav-child[href="/admin/resources"]',
      ),
    ).toHaveAttribute("aria-current", "page");
    await expect(
      page.locator(".shell-desktop-sidebar .admin-nav-parent .active"),
    ).toHaveCount(0);
    await page.getByRole("button", { name: "+ Add resource" }).click();
    let drawer = page.getByRole("dialog", {
      name: "Add resource",
      exact: true,
    });
    await drawer
      .getByRole("radio", { name: "Machine", exact: true })
      .locator("..")
      .click();
    await expect(
      drawer.getByRole("combobox", {
        name: "Assigned doctor (optional)",
        exact: true,
      }),
    ).toHaveCount(0);
    await drawer.getByLabel("Resource name", { exact: true }).fill(name);
    await drawer.getByLabel("Average service time (minutes)").fill("25");
    const createdResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/resources" &&
        response.request().method() === "POST",
    );
    await drawer.getByRole("button", { name: "Create resource" }).click();
    const response = await createdResponse;
    expect(response.ok()).toBe(true);
    const resource = await response.json();
    expect(response.request().postDataJSON()).not.toHaveProperty("userId");
    await expect(drawer).not.toBeVisible();
    await page.getByRole("searchbox").fill(name);
    const row = page.getByRole("row", { name, exact: true });
    await expect(row).toBeVisible();
    await row
      .getByRole("button", {
        name: `Edit service time for ${name}`,
        exact: true,
      })
      .click();
    drawer = page.getByRole("dialog", { name: "Edit resource", exact: true });
    await expect(
      drawer.getByRole("radio", { name: "Machine", exact: true }),
    ).toHaveCount(0);
    await expect(drawer.locator(".catalog-form-identity")).toContainText(
      "Machine",
    );
    await drawer.getByLabel("Average service time (minutes)").fill("35");
    await drawer.getByRole("button", { name: "Cancel", exact: true }).click();
    await page
      .getByRole("alertdialog")
      .getByRole("button", { name: "Keep editing" })
      .click();
    await expect(
      drawer.getByLabel("Average service time (minutes)"),
    ).toHaveValue("35");
    await drawer.getByRole("button", { name: "Review changes" }).click();
    const review = page.getByRole("alertdialog", {
      name: "Save resource changes?",
    });
    await expect(review).toBeVisible();
    await page.screenshot({
      path: path.join(evidence, "review-en.png"),
      fullPage: true,
    });
    await review.getByRole("button", { name: "Save changes" }).click();
    await expect(drawer).not.toBeVisible();
    await expect(row).toContainText("35");

    await row
      .getByRole("button", { name: `Actions for ${name}`, exact: true })
      .click();
    await page
      .getByRole("button", { name: "Change status", exact: true })
      .click();
    const statusDialog = page.getByRole("dialog", {
      name: "Change resource status",
      exact: true,
    });
    await statusDialog
      .getByRole("button", { name: "Maintenance", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Confirm status change" }),
    ).toBeVisible();
    await page.screenshot({
      path: path.join(evidence, "status-review-en.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Change status", exact: true })
      .click();
    await expect(
      page.getByRole("dialog", { name: "Confirm status change" }),
    ).not.toBeVisible();
    await expect(row).toContainText("Maintenance");
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Refresh", exact: true }),
    ).toBeEnabled();
    await expect(row).toContainText("Maintenance");
    await page
      .getByRole("combobox", { name: "Resource status", exact: true })
      .click();
    await page.getByRole("option", { name: "Online", exact: true }).click();
    await expect(
      page.getByText("No matching resources", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .first()
      .click();
    await expect
      .poll(() => new URL(page.url()).searchParams.get("q"))
      .toBeNull();
    await expect(page.getByRole("searchbox")).toHaveValue("");
    await page.getByRole("searchbox").fill(name);
    await expect
      .poll(() => new URL(page.url()).searchParams.get("q"))
      .toBe(name);
    await row
      .getByRole("button", { name: `Actions for ${name}`, exact: true })
      .click();
    await page
      .getByRole("link", { name: "Open Schedule & Slots", exact: true })
      .click();
    await expect(page).toHaveURL(new RegExp(`resourceId=${resource.id}`));
    await expect(
      page.getByRole("heading", { name: "Weekly Schedule" }),
    ).toBeVisible();
    await expect(page.getByText(name, { exact: true })).toBeVisible();
    await page
      .getByRole("region", { name: "Weekly Schedule", exact: true })
      .getByRole("link", { name: "Catalog", exact: true })
      .click();
    await expect(page.getByRole("searchbox")).toHaveValue(name);
    await expect(row).toContainText("Maintenance");

    fs.mkdirSync(evidence, { recursive: true });
    // Capture a populated table directory using current backend data.
    await page
      .getByRole("button", { name: "Clear filters", exact: true })
      .first()
      .click();
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(evidence, "desktop-en.png"),
      fullPage: true,
    });
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("radio", { name: /العربية/ }).click();
    await expect(
      page.getByRole("heading", { name: "دليل الموارد", exact: true }),
    ).toBeVisible();
    await verifySidebarMotion(page);
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(evidence, "desktop-ar.png"),
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "+ إضافة مورد", exact: true })
      .click();
    await expect(page.locator(".catalog-drawer")).toBeVisible();
    expect(
      await page
        .locator('.catalog-drawer label[for="catalog-name"]')
        .evaluate((label) => getComputedStyle(label).color),
    ).toBe("rgb(21, 58, 51)");
    await page.screenshot({
      path: path.join(evidence, "drawer-ar.png"),
      fullPage: true,
    });
    await page.locator(".catalog-drawer footer button").first().click();
    await expect(page.locator(".catalog-drawer")).not.toBeVisible();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.screenshot({
      path: path.join(evidence, "mobile-ar.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.getByRole("button", { name: "اللغة", exact: true }).click();
    await page.getByRole("radio", { name: /English/ }).click();
    await page.getByRole("searchbox").fill(name);
    await row
      .getByRole("button", { name: `Actions for ${name}`, exact: true })
      .click();
    await page
      .getByRole("button", { name: "Retire Resource", exact: true })
      .click();
    const confirm = page.getByRole("alertdialog");
    await expect(confirm).toContainText("will be kept");
    await confirm
      .getByRole("button", { name: "Retire Resource", exact: true })
      .click();
    await expect(confirm).not.toBeVisible();
    await expect(row).toContainText("Retired");
    await page.getByRole("button", { name: "Refresh", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Refresh", exact: true }),
    ).toBeEnabled();
    await expect(row).toContainText("Retired");
    expect(
      await page
        .locator(".admin-catalog img")
        .evaluateAll((images) =>
          images.every(
            (image) =>
              image instanceof HTMLImageElement &&
              image.complete &&
              image.naturalWidth > 0,
          ),
        ),
    ).toBe(true);
    expect(errors).toEqual([]);
    expect(a11yWarnings).toEqual([]);
    expect(invalidMutations).toEqual([]);
  });
});
