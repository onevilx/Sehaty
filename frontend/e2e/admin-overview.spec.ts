import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";

interface Fixture {
  accounts: Record<
    string,
    { id: string; email: string; password: string; token: string }
  >;
  resources: { id: string; name: string }[];
  today: string;
  from: string;
  totalBookings: number;
}
const root = path.resolve(import.meta.dirname, "../..");
let fixture: Fixture;
let clinicBookingsToday: number;
let clinicBookingsTotal: number;
let clinicResourceCount: number;
let clinicAttentionCount: number;
const fixtureCommand = (action: string, input?: string) =>
  execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "node",
      "scripts/admin-overview-fixture.cjs",
      action,
    ],
    { cwd: root, encoding: "utf8", input, timeout: 45000 },
  );
async function login(page: Page) {
  await page.goto("/login");
  await page.locator("input[type=email]").fill(fixture.accounts.admin.email);
  await page
    .locator("input[type=password]")
    .fill(fixture.accounts.admin.password);
  await page.locator("button[type=submit]").click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("Official Figma Admin Overview with real API data", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeAll(() => {
    fixture = JSON.parse(fixtureCommand("create"));
  });
  test.afterAll(() => {
    if (fixture) fixtureCommand("cleanup", JSON.stringify(fixture));
  });

  test("API enforces admin access and reconciles scheduled dates, flow and totals", async ({
    request,
  }) => {
    for (const endpoint of [
      "/api/analytics/operations",
      "/api/analytics/overview",
    ]) {
      expect((await request.get(endpoint)).status()).toBe(401);
      expect(
        (
          await request.get(endpoint, {
            headers: {
              Authorization: `Bearer ${fixture.accounts.patient.token}`,
            },
          })
        ).status(),
      ).toBe(403);
    }
    const headers = { Authorization: `Bearer ${fixture.accounts.admin.token}` };
    const operations = await request.get("/api/analytics/operations", {
      headers,
    });
    expect(operations.ok()).toBe(true);
    const today = await operations.json();
    // The local clinic may already contain preview data. Reconcile the shared
    // totals and assert our disposable resources separately; never delete it.
    clinicBookingsToday = today.bookingsToday;
    clinicAttentionCount = today.resources.filter(
      (resource: { status: string }) =>
        ["BROKEN", "MAINTENANCE", "PAUSED", "OFFLINE"].includes(
          resource.status,
        ),
    ).length;
    const ownedIds = new Set(fixture.resources.map((resource) => resource.id));
    const ownedResources = today.resources.filter((resource: { id: string }) =>
      ownedIds.has(resource.id),
    );
    expect(ownedResources).toHaveLength(6);
    expect(
      ownedResources.every(
        (resource: { booked: number }) => resource.booked === 6,
      ),
    ).toBe(true);
    expect(
      ownedResources.reduce(
        (sum: number, resource: { inService: number }) =>
          sum + resource.inService,
        0,
      ),
    ).toBe(4);
    expect(
      today.resources.reduce(
        (sum: number, resource: { booked: number }) => sum + resource.booked,
        0,
      ),
    ).toBe(today.bookingsToday);
    for (const [stage, count] of Object.entries({
      scheduled: 8,
      waiting: 6,
      called: 2,
      inService: 4,
      completed: 16,
    }))
      expect(today.flow[stage]).toBeGreaterThanOrEqual(count);
    expect(today.averageWaitMin).toBeGreaterThanOrEqual(0);
    const analytics = await (
      await request.get("/api/analytics/overview", { headers })
    ).json();
    clinicBookingsTotal = analytics.totalBookings;
    clinicResourceCount = analytics.resources.length;
    expect(
      analytics.resources
        .filter((resource: { id: string }) => ownedIds.has(resource.id))
        .reduce(
          (sum: number, resource: { totalBookings: number }) =>
            sum + resource.totalBookings,
          0,
        ),
    ).toBe(fixture.totalBookings);
    expect(
      analytics.series.reduce(
        (sum: number, point: { bookings: number }) => sum + point.bookings,
        0,
      ),
    ).toBe(analytics.totalBookings);
    expect(
      analytics.resources.reduce(
        (sum: number, resource: { totalBookings: number }) =>
          sum + resource.totalBookings,
        0,
      ),
    ).toBe(analytics.totalBookings);
    expect(analytics.averageWaitMin).toBeNull();
    expect(
      (
        await request.get(
          "/api/analytics/overview?range=custom&from=2026-02-30&to=2026-03-01",
          { headers },
        )
      ).status(),
    ).toBe(400);
    expect(
      (
        await request.get("/api/analytics/overview?resourceId=outside-clinic", {
          headers,
        })
      ).status(),
    ).toBe(404);
  });

  test("Operations matches the populated structure and preserves resource destinations", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page);
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "Operations", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("heading", { name: "Today’s patient flow" }),
    ).toBeVisible();
    await expect(
      page.locator(".overview-kpis .overview-metric").first(),
    ).toHaveText(String(clinicBookingsToday));
    await expect(
      page.getByRole("link", {
        name: `Open schedule for ${fixture.resources[0].name}`,
      }),
    ).toHaveAttribute(
      "href",
      `/admin/schedules?resourceId=${fixture.resources[0].id}&date=${fixture.today}`,
    );
    await expect(page.locator(".overview-attention-list > li")).toHaveCount(
      clinicAttentionCount,
    );
    await page.screenshot({
      path: "/tmp/sehaty-admin-operations-en.png",
      fullPage: true,
    });
    const assets = await page.locator(".overview-icon").evaluateAll((images) =>
      images.map((element) => {
        const image = element as HTMLImageElement;
        return {
          complete: image.complete && image.naturalWidth > 0,
          actual: image.getBoundingClientRect().width,
          native: image.naturalWidth,
        };
      }),
    );
    expect(assets.length).toBeGreaterThan(15);
    expect(
      assets.every((asset) => asset.complete && asset.actual === asset.native),
    ).toBe(true);
  });

  test("Analytics supports ranges, resources, exact values and sortable totals", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page);
    await page.getByRole("link", { name: "Analytics", exact: true }).click();
    await expect(
      page.locator(".overview-kpis .overview-metric").first(),
    ).toHaveText(String(clinicBookingsTotal));
    await page.screenshot({
      path: "/tmp/sehaty-admin-analytics-en.png",
      fullPage: true,
    });
    const values = page.getByRole("button", { name: "View values" });
    await values.click();
    const dialog = page.getByRole("dialog", { name: "Booking values" });
    await expect(dialog.locator("li")).toHaveCount(7);
    await expect(
      dialog.getByText(`${clinicBookingsToday} bookings`),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(values).toBeFocused();
    await page.getByRole("button", { name: "Last 30 days" }).click();
    await expect(page).toHaveURL(/range=30/);
    await expect(page.getByText("Bookings grouped by week")).toBeVisible();
    await page.getByRole("button", { name: "View values" }).click();
    await expect(page.getByRole("dialog").locator("li")).toHaveCount(5);
    await page.keyboard.press("Escape");
    await page.getByRole("button", { name: "Filter by resource" }).click();
    await page
      .getByRole("textbox", { name: "Search resources" })
      .fill("Demo ECG");
    await page
      .getByRole("button", { name: fixture.resources[1].name, exact: true })
      .click();
    await expect(page).toHaveURL(
      new RegExp(`resourceId=${fixture.resources[1].id}`),
    );
    await expect(page.locator(".overview-resource-bars > li")).toHaveCount(1);
    await page.getByRole("button", { name: "Filter by resource" }).click();
    await page
      .getByRole("button", { name: "All resources", exact: true })
      .click();
    await expect(page.locator(".overview-resource-bars > li")).toHaveCount(
      clinicResourceCount,
    );
    const header = page.getByRole("columnheader", { name: /Total bookings/ });
    await header.getByRole("button").click();
    await expect(header).toHaveAttribute("aria-sort", "ascending");
    await page.getByRole("button", { name: "Resource table" }).click();
    await expect(
      page.getByRole("heading", { name: "Detailed breakdown" }),
    ).toBeFocused();
  });

  test("custom dates validate, select actual dates and preserve filters on empty results", async ({
    page,
  }) => {
    await login(page);
    await page.goto("/admin/analytics");
    await page.getByRole("button", { name: "Custom range" }).click();
    const dialog = page.getByRole("dialog", { name: "Custom date range" });
    await dialog.getByLabel("Start date").fill(fixture.today);
    await dialog.getByLabel("End date").fill(fixture.from);
    await dialog.getByRole("button", { name: "Apply range" }).click();
    await expect(dialog.getByRole("alert")).toBeVisible();
    await dialog.getByLabel("End date").fill(fixture.today);
    await dialog.getByRole("button", { name: "Apply range" }).click();
    await expect(page).toHaveURL(/range=custom/);
    await expect(
      page.locator(".overview-kpis .overview-metric").first(),
    ).toHaveText(String(clinicBookingsToday));
    await page.getByRole("button", { name: "Custom range" }).click();
    await dialog.getByLabel("Start date").fill("2020-01-01");
    await dialog.getByLabel("End date").fill("2020-01-02");
    await dialog.getByRole("button", { name: "Apply range" }).click();
    await expect(
      page.getByRole("heading", { name: "No bookings in this period" }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "Last 7 days" }),
    ).toBeVisible();
  });

  test("loading, partial failure and retry keep success and failure states distinct", async ({
    page,
  }) => {
    await login(page);
    await page.route("**/api/analytics/operations", async (route) => {
      const response = await route.fetch();
      const body = await response.json();
      await route.fulfill({
        json: {
          ...body,
          averageWaitMin: null,
          modules: { bookings: true, queue: false, capacity: false },
        },
      });
    });
    await page.goto("/admin");
    await expect(
      page.getByText(
        "Some booking, queue timing or capacity measurements are unavailable.",
      ),
    ).toBeVisible();
    await expect(page.getByRole("table")).toBeVisible();
    await page.unroute("**/api/analytics/operations");
    await page.route("**/api/analytics/overview*", (route) =>
      route.fulfill({ status: 503, json: { message: "Test unavailable" } }),
    );
    await page.goto("/admin/analytics");
    await expect(page.getByText("Analytics could not be loaded")).toBeVisible();
    await expect(page.getByText("No bookings in this period")).toHaveCount(0);
    await page.unroute("**/api/analytics/overview*");
    await page.getByRole("button", { name: "Retry" }).click();
    await expect(page.getByRole("table")).toBeVisible();
  });

  test("Arabic, compact navigation and mobile dialogs remain usable", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 1440, height: 900 });
    await login(page);
    await page.goto("/admin/analytics");
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    expect(
      Math.round(
        (await page.locator(".shell-desktop-sidebar").boundingBox())!.width,
      ),
    ).toBe(72);
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("radio", { name: "العربية AR" }).click();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(
      page.getByRole("heading", { name: "التحليلات", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: "/tmp/sehaty-admin-analytics-ar.png",
      fullPage: true,
    });
    await page.goto("/admin");
    await expect(
      page.getByRole("heading", { name: "العمليات", exact: true }),
    ).toBeVisible();
    await page.screenshot({
      path: "/tmp/sehaty-admin-operations-ar.png",
      fullPage: true,
    });
    for (const width of [390, 320]) {
      await page.setViewportSize({ width, height: 844 });
      await page.goto("/admin/analytics");
      await expect(page.locator(".overview-kpis")).toBeVisible();
      expect(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
      ).toBe(true);
      await page
        .getByRole("button", { name: "فترة مخصصة", exact: true })
        .click();
      const box = await page.getByRole("dialog").boundingBox();
      expect(box!.x).toBeGreaterThanOrEqual(0);
      expect(box!.x + box!.width).toBeLessThanOrEqual(width);
      await page.keyboard.press("Escape");
    }
    await page.screenshot({
      path: "/tmp/sehaty-admin-analytics-mobile.png",
      fullPage: true,
    });
  });
});
