import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
interface Fixture {
  runId: string;
  resourceId: string;
  users: Record<
    string,
    { id: string; email: string; password: string; token: string }
  >;
}
const root = path.resolve(import.meta.dirname, "../..");
const evidence = path.join(root, ".impeccable/review/staff");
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
  await page.goto("/admin/organizations");
  await expect(
    page.getByRole("region", { name: "Clinic staff directory" }),
  ).toBeVisible();
  await page.getByRole("searchbox").fill(fixture.runId);
}
const shot = async (page: Page, name: string) => {
  const geometry = await page
    .locator(".staff-controls img")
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
            icon: img.className,
            loaded: img.complete && img.naturalWidth > 0,
            width: box.width,
            height: box.height,
            naturalWidth: img.naturalWidth,
            naturalHeight: img.naturalHeight,
          };
        }),
    );
  for (const asset of geometry) {
    expect(asset.loaded, asset.icon).toBe(true);
    expect(asset.width, asset.icon).toBe(asset.naturalWidth);
    expect(asset.height, asset.icon).toBe(asset.naturalHeight);
  }
  fs.writeFileSync(
    path.join(evidence, name + "-assets.json"),
    JSON.stringify(geometry, null, 2),
  );
  return page.screenshot({
    path: path.join(evidence, name + ".png"),
    fullPage: true,
  });
};

test("Clinic Staff Figma directory and workflows in EN, RTL and mobile", async ({
  page,
}) => {
  test.setTimeout(120000);
  const errors: string[] = [];
  const writes: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("request", (r) => {
    if (
      /\/api\/(clinic\/members|admin\/users)/.test(r.url()) &&
      r.method() !== "GET"
    )
      writes.push(r.method());
  });
  await login(page);
  await expect(
    page.getByText("3 staff members", { exact: true }),
  ).toBeVisible();
  await page.evaluate(() => document.fonts.ready);
  await shot(page, "desktop-en");
  await page
    .getByRole("combobox", { name: "Clinic role", exact: true })
    .click();
  await page.getByRole("option", { name: "Doctor", exact: true }).click();
  await expect(page.getByText("1 staff member", { exact: true })).toBeVisible();
  await page
    .getByRole("combobox", { name: "Clinic role", exact: true })
    .click();
  await page.getByRole("option", { name: "All Staff", exact: true }).click();
  await page.getByRole("button", { name: "+ Add Staff", exact: true }).click();
  let drawer = page.getByRole("dialog", {
    name: "Add Clinic Staff",
    exact: true,
  });
  await expect(drawer).toBeVisible();
  await shot(page, "add-default-en");
  await drawer
    .getByRole("textbox", { name: "Account Email" })
    .fill(fixture.users.patient.email);
  await drawer.getByRole("button", { name: "Find account" }).click();
  await expect(
    drawer.getByText("Dev5 browser patient", { exact: true }),
  ).toBeVisible();
  await drawer.getByRole("radio", { name: /^Doctor/ }).click();
  await shot(page, "add-selected-en");
  await drawer.getByRole("button", { name: "Close", exact: true }).click();
  await page
    .getByRole("alertdialog")
    .getByRole("button", { name: "Discard changes" })
    .click();
  await page
    .getByRole("button", {
      name: "Staff actions for Dev5 browser doctor",
      exact: true,
    })
    .click();
  await expect(page.getByRole("menu")).toBeVisible();
  await shot(page, "row-actions");
  await page.keyboard.press("Escape");
  await page
    .getByRole("button", {
      name: "View staff details for Dev5 browser doctor",
      exact: true,
    })
    .click();
  drawer = page.getByRole("dialog", { name: "Staff details", exact: true });
  await expect(drawer.getByText("Assigned", { exact: false })).toBeVisible();
  await shot(page, "details-en");
  await drawer
    .getByRole("button", { name: "Remove from Clinic", exact: true })
    .click();
  let warning = page.getByRole("alertdialog", {
    name: "Review the assigned resource",
    exact: true,
  });
  await expect(warning).toBeVisible();
  await shot(page, "linked-warning-en");
  await warning.getByRole("button", { name: "Cancel", exact: true }).click();
  await drawer.getByRole("link", { name: "View Account", exact: true }).click();
  await expect(page).toHaveURL(
    new RegExp("/admin/users\\?userId=" + fixture.users.doctor.id),
  );
  await expect(
    page.getByRole("dialog", { name: "User details", exact: true }),
  ).toContainText("Dev5 browser doctor");
  await page.goto("/admin/organizations");
  await page.getByRole("searchbox").fill(fixture.runId);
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
  await page
    .getByRole("button", {
      name: "عرض تفاصيل Dev5 browser doctor",
      exact: true,
    })
    .click();
  drawer = page.getByRole("dialog", { name: "تفاصيل العضو", exact: true });
  await expect(drawer).toBeVisible();
  await shot(page, "details-mobile-ar");
  expect(await drawer.evaluate((e) => e.scrollWidth <= e.clientWidth)).toBe(
    true,
  );
  await drawer.getByRole("button", { name: "إغلاق", exact: true }).click();
  await page.getByRole("button", { name: "+ إضافة عضو", exact: true }).click();
  await expect(
    page.getByRole("dialog", { name: "إضافة عضو للعيادة", exact: true }),
  ).toBeVisible();
  await shot(page, "add-mobile-ar");
  expect(errors).toEqual([]);
  expect(writes).toEqual([]);
});
test("staff writes use real membership IDs and retain registered accounts", async ({
  page,
  request,
}) => {
  test.setTimeout(90000);
  await login(page);
  await page.getByRole("button", { name: "+ Add Staff", exact: true }).click();
  let drawer = page.getByRole("dialog", {
    name: "Add Clinic Staff",
    exact: true,
  });
  await drawer
    .getByRole("textbox", { name: "Account Email" })
    .fill(fixture.users.patient.email);
  await drawer.getByRole("button", { name: "Find account" }).click();
  await expect(
    drawer.getByText("Dev5 browser patient", { exact: true }),
  ).toBeVisible();
  await drawer.getByRole("radio", { name: /^Doctor/ }).click();
  await drawer.getByRole("button", { name: "Add Staff", exact: true }).click();
  await expect(
    page.getByText("Staff member added.", { exact: true }),
  ).toBeVisible();
  const read = async () => {
    const response = await request.get(
      `/api/admin/users/${fixture.users.patient.id}`,
      { headers: { Authorization: `Bearer ${fixture.users.admin.token}` } },
    );
    expect(response.ok()).toBe(true);
    return response.json();
  };
  let account = await read();
  expect(account.roles).toEqual(["doctor"]);
  const membership = account.clinic_memberships.find(
    (m: { clinic: { id: string } }) => m.clinic.id === "clinic-main",
  );
  expect(membership.staff_role).toBe("DOCTOR");
  await page
    .getByRole("button", {
      name: "View staff details for Dev5 browser patient",
      exact: true,
    })
    .click();
  drawer = page.getByRole("dialog", { name: "Staff details", exact: true });
  await drawer
    .getByRole("button", { name: "Change Clinic Role", exact: true })
    .click();
  let editor = page.getByRole("dialog", {
    name: "Change clinic role",
    exact: true,
  });
  await editor.getByRole("radio", { name: /^Receptionist/ }).click();
  await shot(page, "role-editor-en");
  await editor.getByRole("button", { name: "Review change" }).click();
  let confirm = page.getByRole("alertdialog", {
    name: "Confirm role change",
    exact: true,
  });
  await shot(page, "role-confirmation-en");
  const patched = page.waitForRequest(
    (r) =>
      r.url().endsWith(`/clinic/members/${membership.id}`) &&
      r.method() === "PATCH",
  );
  await confirm.getByRole("button", { name: "Save Changes" }).click();
  expect((await patched).postDataJSON()).toEqual({ staffRole: "RECEPTIONIST" });
  await expect(
    page.getByText("Clinic role updated.", { exact: true }),
  ).toBeVisible();
  expect((await read()).roles).toEqual(["receptionist"]);
  await page
    .getByRole("button", {
      name: "View staff details for Dev5 browser patient",
      exact: true,
    })
    .click();
  drawer = page.getByRole("dialog", { name: "Staff details", exact: true });
  await drawer
    .getByRole("button", { name: "Remove from Clinic", exact: true })
    .click();
  confirm = page.getByRole("alertdialog", {
    name: "Remove from clinic?",
    exact: true,
  });
  await shot(page, "remove-confirmation-en");
  const removed = page.waitForRequest(
    (r) =>
      r.url().endsWith(`/clinic/members/${membership.id}`) &&
      r.method() === "DELETE",
  );
  await confirm.getByRole("button", { name: "Remove Member" }).click();
  await removed;
  await expect(
    page.getByText("Membership removed. The account remains as Patient.", {
      exact: true,
    }),
  ).toBeVisible();
  account = await read();
  expect(account.roles).toEqual(["patient"]);
  expect(
    account.clinic_memberships.filter(
      (m: { clinic: { id: string } }) => m.clinic.id === "clinic-main",
    ),
  ).toHaveLength(0);
  expect(account.id).toBe(fixture.users.patient.id);
});

test("staff lookup, loading, fetch failure and unknown assignments recover", async ({
  page,
}) => {
  await login(page);
  await page.getByRole("button", { name: "+ Add Staff", exact: true }).click();
  const drawer = page.getByRole("dialog", {
    name: "Add Clinic Staff",
    exact: true,
  });
  await drawer
    .getByRole("textbox", { name: "Account Email" })
    .fill(`missing-${fixture.runId}@example.test`);
  await drawer.getByRole("button", { name: "Find account" }).click();
  const warning = page.getByRole("alertdialog", {
    name: "Account not found",
    exact: true,
  });
  await expect(warning).toBeVisible();
  await shot(page, "account-not-found-en");
  await warning.getByRole("button", {name:"Cancel",exact:true}).click();
  await drawer.getByRole("button", {name:"Close",exact:true}).click();
  await page.getByRole("alertdialog").getByRole("button", {name:"Discard changes",exact:true}).click();
  await page.goto("/admin/organizations");
  await page.route("**/api/clinic/members", (route) =>
    route.fulfill({
      status: 503,
      contentType: "application/json",
      body: JSON.stringify({ message: "Intentional test failure" }),
    }),
  );
  await page.reload();
  await expect(
    page.getByRole("heading", {
      name: "Couldn’t load clinic staff",
      exact: true,
    }),
  ).toBeVisible();
  await shot(page, "fetch-error-en");
  await page.unroute("**/api/clinic/members");
  await page.getByRole("button", { name: "Retry", exact: true }).click();
  await expect(
    page.getByRole("region", { name: "Clinic staff directory" }),
  ).toBeVisible();
  await page.route("**/api/resources?**", (route) =>
    route.fulfill({ status: 503, contentType: "application/json", body: "{}" }),
  );
  await page.reload();
  await expect(
    page.getByText("Resource assignments are unavailable.", { exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("combobox", { name: "Resource assignment", exact: true }),
  ).toBeDisabled();
  await shot(page, "assignments-unavailable-en");
  await page.unroute("**/api/resources?**");
  let release!: () => void;
  const gate = new Promise<void>((resolve) => {
    release = resolve;
  });
  await page.route("**/api/clinic/members", async (route) => {
    await gate;
    await route.continue();
  });
  await page.reload();
  await expect(
    page.getByRole("status", { name: "Loading clinic staff…", exact: true }),
  ).toBeVisible();
  await shot(page, "loading-en");
  release();
  await expect(
    page.getByRole("region", { name: "Clinic staff directory" }),
  ).toBeVisible();
});
