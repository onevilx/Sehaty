import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
interface Fixture {
  runId: string;
  users: Record<
    string,
    { id: string; email: string; password: string; token: string }
  >;
}
const root = path.resolve(import.meta.dirname, "../..");
const evidence = path.join(root, ".impeccable/review/clinic-settings");
const command = (action: string, input?: string) =>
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
    { cwd: root, encoding: "utf8", input, timeout: 30000 },
  );
let fixture: Fixture;
test.beforeAll(() => {
  fixture = JSON.parse(command("create"));
  fs.mkdirSync(evidence, { recursive: true });
});
test.afterAll(() => {
  if (fixture) command("cleanup", JSON.stringify(fixture));
});
async function login(page: Page) {
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.locator("input[type=email]").fill(fixture.users.admin.email);
  await page.locator("input[type=password]").fill(fixture.users.admin.password);
  await page.locator("button[type=submit]").click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/admin/settings");
  await expect(
    page.getByRole("textbox", { name: "Clinic name *", exact: true }),
  ).toBeVisible();
}
async function select(page: Page, label: string, option: string) {
  await page.getByRole("combobox", { name: label, exact: true }).click();
  await page.getByRole("option", { name: option, exact: true }).click();
}
async function shot(page: Page, name: string) {
  const geometry = await page
    .locator(".cs-controls .cs-icon")
    .evaluateAll((images) =>
      images
        .filter(
          (image) =>
            image.getBoundingClientRect().width &&
            getComputedStyle(image).visibility !== "hidden",
        )
        .map((image) => {
          const img = image as HTMLImageElement;
          const box = img.getBoundingClientRect();
          return {
            slot: img.dataset.asset,
            loaded: img.complete && img.naturalWidth > 0,
            width: box.width,
            height: box.height,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
          };
        }),
    );
  for (const asset of geometry) {
    expect(asset.loaded).toBe(true);
    expect(asset.width).toBe(asset.naturalWidth);
    expect(asset.height).toBe(asset.naturalHeight);
  }
  fs.writeFileSync(
    path.join(evidence, name + "-assets.json"),
    JSON.stringify(geometry, null, 2),
  );
  await page.screenshot({
    path: path.join(evidence, name + ".png"),
    fullPage: true,
  });
}
async function discard(page: Page) {
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await page
    .getByRole("alertdialog", { name: "Discard unsaved changes?", exact: true })
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
}

test("Clinic Settings matches desktop, Arabic and mobile workflows with draft protection", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  const writes: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (r.url().endsWith("/api/clinic") && r.method() === "PATCH")
      writes.push(r.postData() ?? "");
  });
  await login(page);
  const original = await page
    .getByRole("textbox", { name: "Clinic name *", exact: true })
    .inputValue();
  await expect(
    page.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "desktop-en");
  expect(
    await page
      .locator("#clinic-timezone")
      .evaluate((e) => e.getBoundingClientRect().height),
  ).toBe(48);
  expect(
    await page
      .locator("#clinic-timezone")
      .evaluate((e) => getComputedStyle(e).fontWeight),
  ).toBe("400");
  expect(
    await page
      .locator("#clinic-timezone")
      .evaluate((e) => getComputedStyle(e).justifyContent),
  ).toBe("space-between");
  expect(
    await page
      .locator(".clinic-settings")
      .evaluate((e) => e.getBoundingClientRect().width),
  ).toBe(960);
  expect(
    await page
      .locator("#clinic-name")
      .evaluate((e) => e.getBoundingClientRect().height),
  ).toBe(48);
  await page
    .getByRole("textbox", { name: "Clinic name *", exact: true })
    .fill(original + " Draft");
  await page
    .getByRole("textbox", { name: "Contact email", exact: true })
    .fill("contact@example.com");
  await page
    .getByRole("textbox", { name: "Phone number", exact: true })
    .fill("+212 522 000 000");
  await page
    .getByRole("textbox", { name: "Address", exact: true })
    .fill("Maârif, Casablanca, Morocco");
  await shot(page, "editing-en");
  await page
    .getByRole("textbox", { name: "Clinic name *", exact: true })
    .fill("");
  await page
    .getByRole("textbox", { name: "Contact email", exact: true })
    .fill("invalid email");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByText("Enter the clinic name.", { exact: true }),
  ).toBeVisible();
  await shot(page, "validation-en");
  await page.getByRole("button", { name: "Cancel", exact: true }).click();
  await shot(page, "discard-en");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard changes", exact: true })
    .click();
  await expect(
    page.getByRole("textbox", { name: "Clinic name *", exact: true }),
  ).toHaveValue(original);
  await select(page, "Clinic timezone", "Paris · Europe/Paris");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByRole("alertdialog", {
      name: "Change clinic timezone?",
      exact: true,
    }),
  ).toBeVisible();
  await shot(page, "timezone-confirmation-en");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await discard(page);
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("radio", { name: /العربية/ }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "desktop-ar");
  await page.setViewportSize({ width: 390, height: 844 });
  await shot(page, "mobile-ar");
  expect(
    await page.evaluate(
      () => document.documentElement.scrollWidth <= innerWidth,
    ),
  ).toBe(true);
  const currentLanguage = await page
    .getByRole("combobox", { name: "اللغة الافتراضية", exact: true })
    .textContent();
  await select(
    page,
    "اللغة الافتراضية",
    currentLanguage?.includes("العربية") ? "الإنجليزية" : "العربية",
  );
  await expect(
    page.getByRole("heading", { name: "إعدادات العيادة", exact: true }),
  ).toBeVisible();
  await page.getByRole("button", { name: "إلغاء", exact: true }).click();
  await shot(page, "discard-mobile-ar");
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "تجاهل التغييرات", exact: true })
    .click();
  expect(errors).toEqual([]);
  expect(writes).toEqual([]);
});

test("Clinic Settings saves a live name change, refreshes the header and restores the test value", async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
  const read = async () => {
    const response = await request.get("/api/clinic", { headers });
    expect(response.ok()).toBe(true);
    return response.json();
  };
  const original = await read();
  const testName = `${original.name} · verification ${fixture.runId.slice(0, 6)}`;
  try {
    await login(page);
    await page
      .getByRole("textbox", { name: "Clinic name *", exact: true })
      .fill(testName);
    const patch = page.waitForRequest(
      (r) => r.url().endsWith("/api/clinic") && r.method() === "PATCH",
    );
    await page
      .getByRole("button", { name: "Save changes", exact: true })
      .click();
    expect((await patch).postDataJSON()).toEqual({ name: testName });
    await expect(
      page.getByText("Clinic settings updated.", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".cs-identity h2")).toHaveText(testName);
    await shot(page, "saved-en");
    const updated = await read();
    expect(updated.name).toBe(testName);
    for (const field of [
      "address",
      "phone",
      "contactEmail",
      "timezone",
      "defaultLanguage",
    ])
      expect(updated[field]).toEqual(original[field]);
    await page.reload();
    await expect(
      page.getByRole("textbox", { name: "Clinic name *", exact: true }),
    ).toHaveValue(testName);
    await expect(
      page.getByRole("button", { name: "Save changes", exact: true }),
    ).toBeDisabled();
  } finally {
    // Restore only this test's field and only while it still has our temporary value.
    const current = await read();
    if (current.name === testName) {
      const restored = await request.patch("/api/clinic", {
        headers,
        data: { name: original.name },
      });
      expect(restored.ok()).toBe(true);
      expect((await read()).name).toBe(original.name);
    }
  }
});

test("Clinic Settings recovers from failed reads and saves and preserves offline edits", async ({
  page,
}) => {
  test.setTimeout(90000);
  await login(page);
  await page.route("**/api/clinic", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 503,
          contentType: "application/json",
          body: JSON.stringify({ message: "Intentional save failure" }),
        })
      : route.continue(),
  );
  const original = await page
    .getByRole("textbox", { name: "Clinic name *", exact: true })
    .inputValue();
  await page
    .getByRole("textbox", { name: "Clinic name *", exact: true })
    .fill(original + " Draft");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByText("Couldn’t save clinic settings", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Clinic name *", exact: true }),
  ).toHaveValue(original + " Draft");
  await shot(page, "save-error-en");
  await discard(page);
  await page.unroute("**/api/clinic");
  await page
    .getByRole("textbox", { name: "Address", exact: true })
    .fill("Offline draft");
  await page.context().setOffline(true);
  await expect(page.getByText("You’re offline", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "Save changes", exact: true }),
  ).toBeDisabled();
  await shot(page, "offline-en");
  await page.context().setOffline(false);
  await discard(page);
  await page.route("**/api/clinic", (route) =>
    route.fulfill({
      status: 404,
      contentType: "application/json",
      body: JSON.stringify({ message: "Clinic not found" }),
    }),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", { name: "Clinic not found", exact: true }),
  ).toBeVisible();
  await shot(page, "not-found-en");
  await page.unroute("**/api/clinic");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("textbox", { name: "Clinic name *", exact: true }),
  ).toBeVisible();
  await page.route("**/api/clinic", (route) =>
    route.request().method() === "PATCH"
      ? route.fulfill({
          status: 403,
          contentType: "application/json",
          body: JSON.stringify({ message: "Forbidden" }),
        })
      : route.continue(),
  );
  await page
    .getByRole("textbox", { name: "Clinic name *", exact: true })
    .fill(original + " Forbidden draft");
  await page.getByRole("button", { name: "Save changes", exact: true }).click();
  await expect(
    page.getByText("You can view clinic settings", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("textbox", { name: "Clinic name *", exact: true }),
  ).toBeDisabled();
  await shot(page, "read-only-en");
  await discard(page);
  await page.unroute("**/api/clinic");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/clinic", async (route) => {
    await gate;
    await route.continue();
  });
  await page.reload();
  await expect(
    page.getByRole("status", { name: "Loading clinic settings…", exact: true }),
  ).toBeVisible();
  await shot(page, "loading-en");
  release();
  await expect(
    page.getByRole("textbox", { name: "Clinic name *", exact: true }),
  ).toBeVisible();
});
