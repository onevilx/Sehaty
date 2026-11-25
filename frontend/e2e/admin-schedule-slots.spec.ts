import { expect, test } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import fs from "node:fs";
import {
  addDays,
  currentMonday,
} from "../src/app/admin/schedules/schedule-slots-calendar";

interface Fixture {
  runId: string;
  resourceId: string;
  resourceName: string;
  bookingId: string;
  clinic: { name: string; timezone: string };
  users: Record<
    string,
    { id: string; email: string; password: string; token: string }
  >;
}
const root = path.resolve(import.meta.dirname, "../..");
const evidence = path.join(root, ".impeccable/review");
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
    { cwd: root, encoding: "utf8", input, timeout: 30000 },
  );

test.describe("Admin Schedule & Slots with the existing backend", () => {
  test.beforeAll(() => {
    fixture = JSON.parse(fixtureCommand("create"));
  });
  test.afterAll(() => {
    if (fixture) fixtureCommand("cleanup", JSON.stringify(fixture));
  });

  test("reads, edits, previews, confirms, preserves holds and renders EN/AR/mobile", async ({
    page,
    request,
  }) => {
    const current = fixture!;
    const api = (suffix: string) => `/api${suffix}`;
    const admin = { Authorization: `Bearer ${current.users.admin.token}` };
    const weekStart = addDays(currentMonday(current.clinic.timezone), 7);
    const apiRules = await request.get(
      api(`/schedules?resourceId=${current.resourceId}`),
      { headers: admin },
    );
    expect(apiRules.ok()).toBe(true);
    const initialRules = await apiRules.json();
    // Only this fixture's resource is prepared. Production resources are read-only.
    for (const day of [1, 2, 3, 5, 6]) {
      const existing = initialRules.find(
        (rule: { dayOfWeek: number }) => rule.dayOfWeek === day,
      );
      const input = {
        dayOfWeek: day,
        startTime: day === 5 ? "10:00" : "09:00",
        endTime: day === 6 ? "10:00" : "12:00",
      };
      const response = existing
        ? await request.patch(api(`/schedules/${existing.id}`), {
            headers: admin,
            data: input,
          })
        : await request.post(api("/schedules"), {
            headers: admin,
            data: { resourceId: current.resourceId, ...input },
          });
      expect(response.ok()).toBe(true);
    }
    expect(
      (
        await request.patch(api(`/resources/${current.resourceId}`), {
          headers: admin,
          data: { name: "Schedule Slots test · Dr. Amal Benali" },
        })
      ).ok(),
    ).toBe(true);

    const runtimeErrors: string[] = [];
    const clinicalRequests: string[] = [];
    page.on("pageerror", (error) => runtimeErrors.push(error.message));
    page.on("request", (r) => {
      const pathname = new URL(r.url()).pathname;
      if (/^\/api\/(slots|queue|doctor)\//.test(pathname)) {
        clinicalRequests.push(pathname);
      }
    });
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.goto("/login");
    await page.locator('input[type="email"]').fill(current.users.admin.email);
    await page
      .locator('input[type="password"]')
      .fill(current.users.admin.password);
    await page.locator('button[type="submit"]').click();
    await expect(page).not.toHaveURL(/\/login/);
    await page.goto(
      `/admin/schedules?resourceId=${current.resourceId}&weekStart=${weekStart}`,
    );
    await expect(
      page.getByRole("heading", { name: "Weekly Schedule" }),
    ).toBeVisible();
    await expect(
      page.getByText("Schedule Slots test · Dr. Amal Benali", { exact: true }),
    ).toBeVisible();
    await expect(page.locator(".doctor-clinic")).toHaveText(
      current.clinic.name,
    );
    await expect(
      page.locator('.shell-desktop-sidebar a[href="/admin/schedules"]'),
    ).toHaveAttribute("aria-current", "page");

    const navigation = page.locator(".shell-desktop-sidebar .admin-navigation");
    for (const [group, child] of [
      ["Team", "Users"],
      ["Resources", "Catalog"],
    ]) {
      await navigation.getByRole("link", { name: group, exact: true }).click();
      const parent = navigation.getByRole("link", { name: group, exact: true });
      await expect(parent).not.toHaveClass(/active/);
      await expect(parent).not.toHaveAttribute("aria-current");
      await expect(
        navigation.getByRole("link", { name: child, exact: true }),
      ).toHaveClass(/active/);
      await expect(navigation.locator(".active")).toHaveCount(1);
    }
    await page.goto(
      `/admin/schedules?resourceId=${current.resourceId}&weekStart=${weekStart}`,
    );
    await expect(
      page.getByText("Schedule Slots test · Dr. Amal Benali", { exact: true }),
    ).toBeVisible();

    await page.getByRole("button", { name: "Edit", exact: true }).click();
    await page.getByLabel("Avg. duration", { exact: true }).fill("30");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText(/Saved hours and slots may differ/),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Generate Slots", exact: true }),
    ).toBeEnabled();

    await page
      .getByRole("button", { name: "Add working hours for Monday" })
      .click();
    await page.getByLabel("Start", { exact: true }).fill("14:00");
    await page.getByLabel("End", { exact: true }).fill("16:00");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    const afternoon = page.getByRole("button", {
      name: "Edit Monday hours 14:00–16:00",
    });
    await expect(afternoon).toBeVisible();
    await afternoon.click();
    await page.getByLabel("End", { exact: true }).fill("17:00");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByRole("button", { name: "Edit Monday hours 14:00–17:00" }),
    ).toBeVisible();

    await page
      .getByRole("button", { name: "Add working hours for Monday" })
      .click();
    await page.getByLabel("Start", { exact: true }).fill("14:30");
    await page.getByLabel("End", { exact: true }).fill("15:00");
    const overlapResponse = page.waitForResponse(
      (response) =>
        new URL(response.url()).pathname === "/api/schedules" &&
        response.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Save", exact: true }).click();
    expect((await overlapResponse).status()).toBe(409);
    await expect(page.getByRole("alert")).toContainText(
      "Changes could not be confirmed. Check the refreshed records before retrying.",
    );
    await expect(page.getByLabel("Start", { exact: true })).toHaveValue(
      "14:30",
    );
    await page.getByRole("button", { name: "Cancel", exact: true }).click();

    let generationWrites = 0;
    page.on("request", (r) => {
      if (
        r.method() === "POST" &&
        r.url().includes(`/resources/${current.resourceId}/slots/generate`)
      )
        generationWrites++;
    });
    await page
      .getByRole("button", { name: "Generate Slots", exact: true })
      .click();
    await expect(page.getByText(/Preview · Not saved/)).toBeVisible();
    expect(generationWrites).toBe(0);
    await page.getByRole("button", { name: "Cancel Preview" }).click();
    expect(generationWrites).toBe(0);
    await page
      .getByRole("button", { name: "Generate Slots", exact: true })
      .click();
    const generationResponse = page.waitForResponse(
      (r) =>
        r.url().includes(`/resources/${current.resourceId}/slots/generate`) &&
        r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Confirm Generation" }).click();
    const generated = await generationResponse;
    expect(generated.ok()).toBe(true);
    expect(generated.request().postDataJSON()).toEqual({ weekStart });
    await expect(
      page.getByText("Generation report", { exact: true }),
    ).toBeVisible();
    expect(generationWrites).toBe(1);

    const slots = await (
      await request.get(
        api(`/resources/${current.resourceId}/slots?date=${weekStart}`),
      )
    ).json();
    const protectedSlot = slots.find(
      (slot: { status: string }) => slot.status === "AVAILABLE",
    );
    expect(protectedSlot).toBeTruthy();
    expect(
      (
        await request.post(api(`/slots/${protectedSlot.id}/hold`), {
          headers: { Authorization: `Bearer ${current.users.patient.token}` },
          data: {},
        })
      ).ok(),
    ).toBe(true);
    const refresh = page.getByRole("button", { name: "Refresh", exact: true });
    await expect(
      page
        .locator(".wb-week-actions")
        .getByRole("button", { name: "Refresh", exact: true }),
    ).toBeVisible();
    let releaseMembers!: () => void;
    const pendingMembers = new Promise<void>((resolve) => {
      releaseMembers = resolve;
    });
    await page.route(
      "**/api/clinic/members",
      async (route) => {
        await pendingMembers;
        await route.continue();
      },
      { times: 1 },
    );
    await refresh.click();
    await expect(refresh).toBeDisabled();
    await expect(refresh).toHaveAttribute("aria-busy", "true");
    expect(
      await refresh
        .locator("svg")
        .evaluate((icon) => getComputedStyle(icon).animationName),
    ).toBe("refresh-turn");
    releaseMembers();
    await expect(refresh).toBeEnabled();
    await expect(page.locator(".wb-slot-held").first()).toBeVisible();
    await page
      .getByRole("button", { name: "Generate Slots", exact: true })
      .click();
    const secondResponse = page.waitForResponse(
      (r) =>
        r.url().includes(`/resources/${current.resourceId}/slots/generate`) &&
        r.request().method() === "POST",
    );
    await page.getByRole("button", { name: "Confirm Generation" }).click();
    const second = await secondResponse;
    expect(second.ok()).toBe(true);
    expect((await second.json()).protected).toBeGreaterThanOrEqual(1);
    await expect(
      page.getByText("Generation report", { exact: true }),
    ).toBeVisible();
    const heldAfter = await (
      await request.get(
        api(`/resources/${current.resourceId}/slots?date=${weekStart}`),
      )
    ).json();
    expect(
      heldAfter.find((slot: { id: string }) => slot.id === protectedSlot.id)
        .status,
    ).toBe("HELD");

    await page
      .getByRole("button", { name: "Change resource", exact: true })
      .click();
    await page
      .getByLabel("Search resources", { exact: true })
      .fill("Schedule Slots test");
    const picker = page.getByRole("dialog", {
      name: "Change resource",
      exact: true,
    });
    await expect(
      picker.getByText("Schedule Slots test · Dr. Amal Benali", {
        exact: true,
      }),
    ).toBeVisible();
    await picker.getByRole("button", { name: "Machines", exact: true }).click();
    await expect(picker.getByText(/No resources found/)).toBeVisible();
    await picker.getByRole("button", { name: "Doctors", exact: true }).click();
    await picker
      .getByRole("button", { name: /Schedule Slots test · Dr. Amal Benali/ })
      .click();

    fs.mkdirSync(evidence, { recursive: true });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(evidence, "desktop.png"),
      fullPage: true,
    });
    await expect(page.locator(".wb-icon").first()).toHaveJSProperty(
      "naturalWidth",
      16,
    );
    const assets = await page
      .locator(".wb-icon")
      .evaluateAll((images) =>
        images.every(
          (image) =>
            image instanceof HTMLImageElement &&
            image.complete &&
            image.naturalWidth > 0 &&
            Math.abs(image.width - image.naturalWidth) < 1,
        ),
      );
    expect(assets).toBe(true);

    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    await page.getByRole("button", { name: "Resources", exact: true }).click();
    await page
      .getByRole("dialog", { name: "Resources", exact: true })
      .getByRole("link", { name: "Schedule & Slots" })
      .click();
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    // A direct entry retains the test resource and week after exercising nav links.
    await page.goto(
      `/admin/schedules?resourceId=${current.resourceId}&weekStart=${weekStart}`,
    );
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("radio", { name: /العربية/ }).click();
    await expect(
      page.getByRole("heading", { name: "الجدول الأسبوعي" }),
    ).toBeVisible();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({
      path: path.join(evidence, "desktop-ar.png"),
      fullPage: true,
    });

    await page.setViewportSize({ width: 390, height: 844 });
    const firstDayBounds = await page
      .locator(".wb-time-column")
      .first()
      .evaluate((column) => {
        const viewport = document
          .querySelector(".wb-grid-viewport")!
          .getBoundingClientRect();
        const label = column
          .querySelector(".wb-hour > span")!
          .getBoundingClientRect();
        return { labelRight: label.right, viewportRight: viewport.right };
      });
    expect(firstDayBounds.labelRight).toBeLessThanOrEqual(
      firstDayBounds.viewportRight - 1,
    );
    await page.screenshot({
      path: path.join(evidence, "mobile-ar.png"),
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth,
      ),
    ).toBe(true);
    await page.getByRole("button", { name: "فتح قائمة التنقل" }).click();
    const drawer = page.getByRole("dialog", { name: /التنقل|Navigation/ });
    await expect(
      drawer.getByRole("link", { name: "الجداول والفترات", exact: true }),
    ).toBeVisible();
    await expect
      .poll(() =>
        drawer.evaluate((element) => element.contains(document.activeElement)),
      )
      .toBe(true);
    // Focus mounts in a layout effect; allow the dialog's passive Escape
    // listener to register before sending the first keyboard action.
    await drawer.evaluate(
      () =>
        new Promise<void>((resolve) =>
          requestAnimationFrame(() => requestAnimationFrame(() => resolve())),
        ),
    );
    await page.keyboard.press("Escape");
    await expect(drawer).not.toBeVisible();

    // No patient hold/book/release or clinical endpoint is called by this page.
    expect(runtimeErrors).toEqual([]);
    expect(clinicalRequests).toEqual([]);
  });
});
