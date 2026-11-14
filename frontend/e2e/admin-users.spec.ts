import { expect, test } from "@playwright/test";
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
const evidence = path.join(root, ".impeccable/review/users");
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

test("Users directory uses backend data, filters, details and EN/AR/mobile layouts without account writes", async ({
  page,
}) => {
  const errors: string[] = [];
  const writes: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (request) => {
    if (
      /\/api\/(admin\/users|clinic\/members)/.test(request.url()) &&
      request.method() !== "GET"
    )
      writes.push(request.url());
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(fixture.users.admin.email);
  await page
    .locator('input[type="password"]')
    .fill(fixture.users.admin.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/admin/users");
  await expect(
    page.getByRole("heading", { name: "Users", exact: true }),
  ).toBeVisible();
  await expect(
    page.getByRole("region", { name: "People directory" }),
  ).toBeVisible();
  await page
    .getByRole("searchbox", { name: "Search users" })
    .fill(fixture.runId);
  await expect(page.getByText("4 users", { exact: true })).toBeVisible();
  await expect(
    page.getByRole("button", { name: "+ Add user", exact: true }),
  ).toHaveCount(0);
  await page.getByRole("combobox", { name: "Application roles" }).click();
  await page.getByRole("option", { name: "Doctor", exact: true }).click();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await page.getByRole("combobox", { name: "Application roles" }).click();
  await page.getByRole("option", { name: "All roles", exact: true }).click();
  await page.getByRole("combobox", { name: "Clinic membership" }).click();
  await page.getByRole("option", { name: "Not a member", exact: true }).click();
  await expect(
    page.getByText("Dev5 browser patient", { exact: true }),
  ).toBeVisible();
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await page.getByRole("combobox", { name: "Clinic membership" }).click();
  await page.getByRole("option", { name: "All users", exact: true }).click();
  await page.getByRole("combobox", { name: "Sort users" }).click();
  await page.getByRole("option", { name: "Name Z–A", exact: true }).click();
  await expect(page.getByRole("table").getByRole("row").nth(1)).toContainText(
    "Dev5 browser receptionist",
  );
  await page.getByRole("combobox", { name: "Sort users" }).click();
  await page.getByRole("option", { name: "Name A–Z", exact: true }).click();
  await page.evaluate(() => document.fonts.ready);
  expect(
    await page
      .locator(".users-identity > div")
      .first()
      .evaluate((avatar) => getComputedStyle(avatar).fontFamily),
  ).toContain("Space Grotesk");
  expect(
    await page
      .locator(".users-search input")
      .evaluate((input) => getComputedStyle(input).backgroundColor),
  ).toBe("rgba(0, 0, 0, 0)");
  await page.screenshot({
    path: path.join(evidence, "desktop-en.png"),
    fullPage: true,
  });
  await page
    .getByRole("button", {
      name: "Account actions for Dev5 browser doctor",
      exact: true,
    })
    .click();
  await expect(
    page.getByRole("menuitem", { name: "Manage clinic role", exact: true }),
  ).toBeEnabled();
  await expect(
    page.getByRole("menuitem", { name: "Edit user", exact: true }),
  ).toBeDisabled();
  await expect(
    page.getByRole("menuitem", { name: "Remove from clinic", exact: true }),
  ).toBeEnabled();
  await page.screenshot({
    path: path.join(evidence, "account-menu.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  const origin = page.getByRole("button", {
    name: "View details for Dev5 browser doctor",
    exact: true,
  });
  await origin.click();
  let drawer = page.getByRole("dialog", { name: "User details", exact: true });
  await expect(drawer.getByText("Member", { exact: true })).toBeVisible();
  await expect(
    drawer.getByRole("button", { name: "Manage clinic role", exact: true }),
  ).toBeEnabled();
  await expect(
    drawer.getByRole("link", { name: "Role permissions", exact: true }),
  ).toHaveAttribute("href", "/admin/roles");
  await expect(
    drawer.getByRole("link", { name: "Doctor resources", exact: true }),
  ).toHaveAttribute("href", "/admin/resources?type=DOCTOR");
  await page.screenshot({
    path: path.join(evidence, "details-en.png"),
    fullPage: true,
  });
  await page.keyboard.press("Escape");
  await expect(origin).toBeFocused();
  await page.getByRole("button", { name: "Language", exact: true }).click();
  await page.getByRole("radio", { name: /العربية/ }).click();
  await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
  await page.evaluate(() => document.fonts.ready);
  await page.screenshot({
    path: path.join(evidence, "desktop-ar.png"),
    fullPage: true,
  });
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
  await page
    .getByRole("button", {
      name: "عرض تفاصيل Dev5 browser doctor",
      exact: true,
    })
    .click();
  drawer = page.getByRole("dialog", { name: "تفاصيل المستخدم", exact: true });
  await expect(
    drawer.getByText("عضو في العيادة", { exact: true }),
  ).toBeVisible();
  await page.screenshot({
    path: path.join(evidence, "details-mobile-ar.png"),
    fullPage: true,
  });
  const geometry = await page
    .locator(".users-icon")
    .evaluateAll((images) =>
      images.every(
        (image) =>
          image instanceof HTMLImageElement &&
          image.complete &&
          image.naturalWidth > 0 &&
          image.width === image.naturalWidth &&
          image.height === image.naturalHeight,
      ),
    );
  expect(geometry).toBe(true);
  expect(errors).toEqual([]);
  expect(writes).toEqual([]);
});

test("assigns a registered account, changes its clinic role, cancels and confirms membership removal", async ({
  page,
  request,
}) => {
  const errors: string[] = [];
  const mutations: { path: string; method: string; body: unknown }[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("request", (r) => {
    if (/\/api\/clinic\/members/.test(r.url()) && r.method() !== "GET")
      mutations.push({
        path: new URL(r.url()).pathname,
        method: r.method(),
        body: r.postData() ? r.postDataJSON() : null,
      });
  });
  await page.setViewportSize({ width: 1440, height: 900 });
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(fixture.users.admin.email);
  await page
    .locator('input[type="password"]')
    .fill(fixture.users.admin.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login/);
  await page.goto("/admin/users");
  await page
    .getByRole("searchbox", { name: "Search users" })
    .fill(fixture.users.patient.email);
  await expect(page.getByRole("table").getByRole("row")).toHaveCount(2);
  await page
    .getByRole("button", {
      name: "View details for Dev5 browser patient",
      exact: true,
    })
    .click();
  const drawer = page.getByRole("dialog", {
    name: "User details",
    exact: true,
  });
  await drawer
    .getByRole("button", { name: "Assign clinic role", exact: true })
    .click();
  await expect(
    drawer.getByRole("combobox", { name: "Clinic role", exact: true }),
  ).toHaveText("Doctor");
  await page.screenshot({
    path: path.join(evidence, "assign-clinic-role-en.png"),
    fullPage: true,
  });
  await drawer
    .getByRole("button", { name: "Save clinic role", exact: true })
    .click();
  await expect(drawer.getByRole("status")).toHaveText(
    "Clinic role saved. Application access updated.",
  );
  await expect(
    drawer.getByRole("button", { name: "Manage clinic role", exact: true }),
  ).toBeEnabled();
  expect(mutations[0]).toEqual({
    path: "/api/clinic/members",
    method: "POST",
    body: { email: fixture.users.patient.email, staffRole: "DOCTOR" },
  });
  const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
  const detail = async () => {
    const response = await request.get(
      `/api/admin/users/${fixture.users.patient.id}`,
      { headers },
    );
    expect(response.ok()).toBe(true);
    return response.json();
  };
  let account = await detail();
  expect(account.roles).toEqual(["doctor"]);
  const membership = account.clinic_memberships.find(
    (m: { clinic: { id: string } }) => m.clinic.id === "clinic-main",
  );
  expect(membership.staff_role).toBe("DOCTOR");
  await expect(
    drawer.getByRole("link", { name: "Doctor resources", exact: true }),
  ).toHaveAttribute("href", "/admin/resources?type=DOCTOR");
  await drawer
    .getByRole("link", { name: "Doctor resources", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/resources\?type=DOCTOR$/);
  await page
    .getByRole("button", { name: "+ Add resource", exact: true })
    .click();
  const resourceForm = page.getByRole("dialog", {
    name: "Add resource",
    exact: true,
  });
  await resourceForm
    .getByRole("combobox", { name: "Assigned doctor (optional)", exact: true })
    .click();
  await expect(
    page.getByRole("option", { name: "Dev5 browser patient", exact: true }),
  ).toBeVisible();
  await page.keyboard.press("Escape");
  await resourceForm
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  await page.goto("/admin/users");
  await page
    .getByRole("searchbox", { name: "Search users" })
    .fill(fixture.users.patient.email);
  await page
    .getByRole("button", {
      name: "View details for Dev5 browser patient",
      exact: true,
    })
    .click();
  await drawer
    .getByRole("button", { name: "Manage clinic role", exact: true })
    .click();
  await drawer
    .getByRole("combobox", { name: "Clinic role", exact: true })
    .click();
  await page.getByRole("option", { name: "Receptionist", exact: true }).click();
  await drawer
    .getByRole("button", { name: "Save clinic role", exact: true })
    .click();
  await expect(
    drawer.getByRole("button", { name: "Manage clinic role", exact: true }),
  ).toBeEnabled();
  account = await detail();
  expect(account.roles).toEqual(["receptionist"]);
  expect(
    account.clinic_memberships.find(
      (m: { id: string }) => m.id === membership.id,
    ).staff_role,
  ).toBe("RECEPTIONIST");
  expect(mutations[1]).toEqual({
    path: `/api/clinic/members/${membership.id}`,
    method: "PATCH",
    body: { staffRole: "RECEPTIONIST" },
  });
  await drawer
    .getByRole("button", { name: "Remove from clinic", exact: true })
    .click();
  let confirmation = page.getByRole("alertdialog");
  await confirmation
    .getByRole("button", { name: "Cancel", exact: true })
    .click();
  expect(mutations).toHaveLength(2);
  await drawer
    .getByRole("button", { name: "Remove from clinic", exact: true })
    .click();
  confirmation = page.getByRole("alertdialog");
  await page.screenshot({
    path: path.join(evidence, "remove-membership-en.png"),
    fullPage: true,
  });
  await confirmation
    .getByRole("button", { name: "Remove from clinic", exact: true })
    .click();
  await expect(drawer.getByRole("status")).toHaveText(
    "Membership removed. The account remains as Patient.",
  );
  await expect(
    drawer.getByRole("button", { name: "Assign clinic role", exact: true }),
  ).toBeEnabled();
  account = await detail();
  expect(account.id).toBe(fixture.users.patient.id);
  expect(account.roles).toEqual(["patient"]);
  expect(
    account.clinic_memberships.some(
      (m: { id: string }) => m.id === membership.id,
    ),
  ).toBe(false);
  expect(mutations[2]).toEqual({
    path: `/api/clinic/members/${membership.id}`,
    method: "DELETE",
    body: null,
  });
  await drawer
    .getByRole("link", { name: "Role permissions", exact: true })
    .click();
  await expect(page).toHaveURL(/\/admin\/roles$/);
  await expect(
    page.getByRole("heading", { name: "Roles and permissions", exact: true }),
  ).toBeVisible();
  expect(errors).toEqual([]);
});
