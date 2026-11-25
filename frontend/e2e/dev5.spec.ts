import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { io } from "socket.io-client";
import type { WeekBoard } from "../src/app/doctor/types";

const root = path.resolve(import.meta.dirname, "../..");
interface Account {
  id: string;
  email: string;
  password: string;
  token: string;
}
interface Fixture {
  runId: string;
  resourceId: string;
  resourceName: string;
  bookingId: string;
  documentId: string;
  reason: string;
  scheduledAt: string;
  clinic: { name: string; timezone: string };
  users: Record<string, Account>;
}
let fixture: Fixture;
const docker = (args: string[], input?: string) =>
  execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "node",
      "scripts/browser-fixture.cjs",
      ...args,
    ],
    {
      cwd: root,
      encoding: "utf8",
      input,
      timeout: 30000,
    },
  );
async function login(page: Page, role: string) {
  const account = fixture.users[role];
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login/);
}

test.describe("Dev5 MVP with real authentication and PostgreSQL", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeAll(() => {
    fixture = JSON.parse(docker(["create"]));
  });
  test.afterAll(() => {
    if (fixture) docker(["cleanup"], JSON.stringify(fixture));
  });

  test("doctor calls, starts, saves and completes the consultation", async ({
    page,
    request,
  }) => {
    const checkedIn = await request.post(
      `/api/reviews/${fixture.bookingId}/queue`,
      {
        headers: {
          Authorization: `Bearer ${fixture.users.receptionist.token}`,
        },
      },
    );
    expect(checkedIn.ok()).toBe(true);
    await login(page, "doctor");
    await expect(page).toHaveURL(/\/doctor$/);
    await expect(
      page.getByRole("heading", { name: "My Workspace" }),
    ).toBeVisible();
    const logo = page.locator(".shell-desktop-sidebar .doctor-logo-full");
    await expect(logo).toHaveJSProperty("naturalWidth", 159);
    await expect(logo).toHaveJSProperty("naturalHeight", 54);
    expect((await logo.boundingBox())!.width).toBe(159);
    expect((await logo.boundingBox())!.height).toBe(54);
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    expect(
      Math.round((await page.locator(".doctor-sidebar").boundingBox())!.width),
    ).toBe(72);
    await expect(page.locator(".doctor-logo-symbol img")).toHaveJSProperty(
      "naturalWidth",
      36,
    );
    expect(
      (await page.locator(".doctor-logo-symbol img").boundingBox())!.width,
    ).toBe(36);
    await page.getByRole("button", { name: "Expand sidebar" }).click();
    const row = page.getByTestId(`booking-${fixture.bookingId}`);
    await expect(row).toContainText("09:00");
    await row.getByRole("button").click();
    const panel = page.getByRole("dialog");
    await expect(panel).toBeVisible();
    await expect(panel.locator(".workspace-reason")).toHaveText(fixture.reason);
    await expect(
      panel.getByRole("button", { name: "Call", exact: true }),
    ).toBeVisible();
    const popupBounds = (await panel.boundingBox())!;
    expect(popupBounds.x).toBeGreaterThanOrEqual(0);
    expect(popupBounds.x + popupBounds.width).toBeLessThanOrEqual(
      page.viewportSize()!.width,
    );
    await page.keyboard.press("Escape");
    await expect(row.getByRole("button")).toBeFocused();
    await row.getByRole("button").click();
    const visit = await request.get(
      `/api/doctor/consultations/${fixture.bookingId}`,
      {
        headers: { Authorization: `Bearer ${fixture.users.doctor.token}` },
      },
    );
    expect((await visit.json()).documents[0]).not.toHaveProperty("fileUrl");
    const preview = await request.get(
      `/api/booking/${fixture.bookingId}/staff/documents/${fixture.documentId}`,
      { headers: { Authorization: `Bearer ${fixture.users.doctor.token}` } },
    );
    expect(preview.ok()).toBe(true);
    const previewUrl = (await preview.json()).url;
    const file = await request.get(previewUrl);
    expect(file.status()).toBe(200);
    expect(file.headers()["content-type"]).toContain("application/pdf");
    const anonymousFile = await request.get(previewUrl.split("?")[0]);
    expect(anonymousFile.status()).toBe(403);
    const foreignPreview = await request.get(
      `/api/booking/${fixture.bookingId}/staff/documents/${fixture.documentId}`,
      { headers: { Authorization: `Bearer ${fixture.users.patient.token}` } },
    );
    expect(foreignPreview.status()).toBe(403);
    const popup = page.waitForEvent("popup");
    await panel.getByRole("button", { name: "Preview document" }).click();
    const documentTab = await popup;
    await expect(documentTab).toHaveURL(
      /\/(sihaty|sehaty)-documents\/dev5-browser\//,
    );
    await documentTab.close();
    await panel.getByRole("button", { name: "Call", exact: true }).click();
    await expect(panel.getByText("Called", { exact: true })).toBeVisible();
    await panel.getByRole("button", { name: "Start", exact: true }).click();
    // Reopening an already-started visit must still show its details.
    await page.keyboard.press("Escape");
    await expect(panel).toBeHidden();
    await expect(row).toHaveClass(/doctor-slot-in_progress/);
    await row.getByRole("button").click();
    await expect(panel).toBeVisible();
    await expect(panel.locator(".workspace-reason")).toHaveText(fixture.reason);
    await panel.getByRole("link", { name: "Open consultation" }).click();
    await expect(
      page.getByRole("heading", { name: "Consultation Studio", exact: true }),
    ).toBeVisible();
    await page.setViewportSize({ width: 1440, height: 900 });
    const field = async (label: string, value: string) => {
      await page
        .getByRole("button", { name: `Edit ${label}`, exact: true })
        .click();
      const dialog = page.getByRole("dialog");
      await dialog.getByRole("textbox").fill(value);
      await dialog
        .getByRole("button", { name: "Apply Changes", exact: true })
        .click();
    };
    await expect(
      page.getByRole("button", { name: "Edit Reason for Visit", exact: true }),
    ).toContainText(fixture.reason);
    await field(
      "Symptoms & Relevant History",
      "Private browser clinical history",
    );
    await field("Assessment", "Private browser assessment");
    await field("Consultation Summary", "Dev5 browser consultation note");
    await field("Doctor’s Recommendations", "Dev5 browser instructions");
    await field("Next Steps", "Return to the clinic in a week");
    await expect(page.getByTestId("visit-summary-preview")).not.toContainText(
      "Private browser",
    );
    await expect(page.getByTestId("visit-summary-preview")).not.toContainText(
      fixture.reason,
    );
    await page
      .getByRole("button", { name: "Review reason for sharing", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Include in Patient Report", exact: true })
      .click();
    await field("Reason for Visit", "Private edited wording");
    await expect(page.getByTestId("visit-summary-preview")).toContainText(
      fixture.reason,
    );
    await expect(page.getByTestId("visit-summary-preview")).not.toContainText(
      "Private edited wording",
    );
    await page
      .getByRole("button", { name: "Save Progress", exact: true })
      .click();
    await expect(page.getByRole("status")).toHaveText("Progress saved.");
    await page.reload();
    await expect(page.getByTestId("visit-summary-preview")).toContainText(
      "Dev5 browser consultation note",
    );
    await expect(
      page.getByRole("button", { name: "Edit Assessment", exact: true }),
    ).toContainText("Private browser assessment");
    await page.screenshot({
      path: "/tmp/sehaty-studio-desktop.png",
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "Review & Complete", exact: true })
      .click();
    const review = page.getByRole("dialog", {
      name: "Review Patient Summary",
      exact: true,
    });
    await expect(review).toContainText("Dev5 browser consultation note");
    await expect(review).not.toContainText("Private browser");
    await review
      .getByRole("button", { name: "Finalize & Complete", exact: true })
      .click();
    const success = page.getByRole("dialog", {
      name: "Consultation Completed",
      exact: true,
    });
    await expect(success).toBeVisible();
    await success
      .getByRole("link", { name: "View in My Consultations", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Consultation Details", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "View Summary", exact: true })
      .click();
    await expect(page.getByRole("dialog")).toContainText(
      "Dev5 browser consultation note",
    );
    await expect(page.getByRole("dialog")).not.toContainText("Private browser");
  });

  test("doctor consults scoped history with working search, filters, sorting and report viewer", async ({
    page,
  }) => {
    await login(page, "doctor");
    await page
      .getByRole("link", { name: "My Consultations", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "My Consultations", exact: true }),
    ).toBeVisible();
    await page
      .getByRole("textbox", {
        name: "Search by patient or booking reference",
        exact: true,
      })
      .fill("no matching consultation");
    await page.getByRole("button", { name: "Search", exact: true }).click();
    await expect(
      page.getByText("No consultations match these filters."),
    ).toBeVisible();
    await page
      .getByRole("button", { name: "Clear Filters", exact: true })
      .click();
    await page
      .getByRole("combobox", {
        name: "Filter by report availability",
        exact: true,
      })
      .selectOption("finalized");
    await expect(page.locator("tbody tr")).toHaveCount(1);
    await page.getByRole("button", { name: /Consultation date/ }).click();
    await expect(
      page.getByRole("columnheader", { name: /Consultation date/ }),
    ).toHaveAttribute("aria-sort", "ascending");
    await page.setViewportSize({ width: 1440, height: 900 });
    await page.screenshot({
      path: "/tmp/sehaty-consultations-desktop.png",
      fullPage: true,
    });
    await page
      .getByRole("button", { name: "View Details", exact: true })
      .click();
    await page
      .getByRole("button", { name: "View Summary", exact: true })
      .click();
    const viewer = page.getByRole("dialog");
    await expect(viewer).toContainText("Dev5 browser consultation note");
    await expect(viewer).not.toContainText("Private browser");
    await viewer
      .getByRole("button", { name: "Back to Details", exact: true })
      .click();
    await expect(viewer).toContainText("Visit Timeline");
    await page.keyboard.press("Escape");
    await expect(viewer).not.toBeVisible();
    await expect(
      page.getByRole("button", { name: "View Details", exact: true }),
    ).toBeFocused();
  });

  test("doctor history, report viewer and read-only Studio support Arabic on desktop and mobile", async ({
    page,
  }) => {
    await login(page, "doctor");
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("radio", { name: "العربية AR" }).click();
    await page.keyboard.press("Escape");
    await page.goto("/doctor/consultations");
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      await expect(
        page.getByRole("heading", { name: "استشاراتي", exact: true }),
      ).toBeVisible();
      await page
        .getByRole("button", { name: "عرض التفاصيل", exact: true })
        .click();
      const details = page.getByRole("dialog");
      await expect(details).toHaveAttribute("dir", "rtl");
      const box = (await details.boundingBox())!;
      expect(box.x).toBeGreaterThanOrEqual(0);
      expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
      await details
        .getByRole("button", { name: "عرض الملخص", exact: true })
        .click();
      await expect(details).toContainText("Dev5 browser consultation note");
      await expect(details).not.toContainText("Private browser");
      await page.keyboard.press("Escape");
      await page.screenshot({
        path: `/tmp/sehaty-history-ar-${viewport.width}.png`,
        fullPage: true,
      });
    }
    await page.goto(`/doctor/consultations/${fixture.bookingId}`);
    await expect(
      page.getByRole("heading", { name: "مساحة الاستشارة", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByRole("button", { name: "حفظ التقدم", exact: true }),
    ).toBeDisabled();
    await page.screenshot({
      path: "/tmp/sehaty-studio-ar-mobile.png",
      fullPage: true,
    });
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });

  test("patient sees their completed visit summary and can mark notifications read", async ({
    page,
  }) => {
    await login(page, "patient");
    await page.getByRole("link", { name: "Appointments", exact: true }).click();
    await page
      .getByRole("button", { name: "My Visit Summaries", exact: true })
      .click();
    await page
      .locator(".visit-summary-row")
      .filter({ hasText: "Dev5 browser doctor" })
      .getByRole("link")
      .click();
    await expect(
      page.getByRole("heading", { name: /Visit Summary/, level: 1 }),
    ).toBeVisible();
    await expect(page.locator(".visit-document")).toContainText(
      fixture.clinic.name,
    );
    await expect(
      page.getByText("Dev5 browser consultation note", { exact: true }),
    ).toBeVisible();
    const notificationTrigger = page.getByRole("button", {
      name: /^Notifications \(/,
    });
    await notificationTrigger.click();
    const preview = page.getByRole("dialog", {
      name: "Notifications",
      exact: true,
    });
    await expect(preview).toContainText("Your consultation is complete");
    await expect(
      preview.getByRole("button", { name: "Close", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(preview).toBeHidden();
    await expect(notificationTrigger).toBeFocused();
    await notificationTrigger.click();
    await preview.getByRole("link", { name: "View all notifications" }).click();
    await expect(
      page.getByText("Your consultation is complete", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(
      page.getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Notifications (0)", exact: true }),
    ).toBeVisible();
    const completedVisit = page.locator("li").filter({
      has: page.getByText("Your visit summary is ready", { exact: true }),
    });
    const summaryLink = completedVisit.getByRole("link");
    await expect(summaryLink).toHaveAttribute(
      "href",
      `/visits/${fixture.bookingId}`,
    );
    await summaryLink.click();
    await expect(page).toHaveURL(`/visits/${fixture.bookingId}`);
    await expect(
      page.getByText("Dev5 browser consultation note", { exact: true }),
    ).toBeVisible();
  });

  test("an offline patient receives a persisted chat alert without private message contents", async ({
    request,
  }) => {
    const socket = io("https://localhost", {
      autoConnect: false,
      auth: { token: fixture.users.receptionist.token },
      rejectUnauthorized: false,
      transports: ["websocket"],
      reconnection: false,
    });
    try {
      await new Promise<void>((resolve, reject) => {
        socket.once("connect", resolve);
        socket.once("connect_error", reject);
        socket.connect();
      });
      const privateText =
        "Private content must not appear in the notification payload";
      await socket.timeout(5000).emitWithAck("send-chat-message", {
        bookingId: fixture.bookingId,
        text: privateText,
        kind: "text",
      });
      const headers = {
        Authorization: `Bearer ${fixture.users.patient.token}`,
      };
      let notifications: { type: string; payload: unknown }[] = [];
      await expect
        .poll(async () => {
          notifications = await (
            await request.get("/api/notifications", { headers })
          ).json();
          return notifications.some(
            (item) => item.type === "chat.message.created",
          );
        })
        .toBe(true);
      const alert = notifications.find(
        (item) => item.type === "chat.message.created",
      )!;
      expect(alert.payload).toEqual({ bookingId: fixture.bookingId });
      expect(JSON.stringify(alert)).not.toContain(privateText);
    } finally {
      socket.disconnect();
    }
  });

  test("notification loading, errors, read history and recovery are distinct", async ({
    page,
  }) => {
    let release!: () => void;
    let failInitialLoads = true;
    const initialLoadGate = new Promise<void>((resolve) => {
      release = resolve;
    });
    let rows = [
      {
        id: "mock-unread",
        userId: fixture.users.doctor.id,
        type: "patient.called",
        payload: { reason: "Unread browser example" },
        isRead: false,
        createdAt: new Date().toISOString(),
      },
      {
        id: "mock-read",
        userId: fixture.users.doctor.id,
        type: "booking.approved",
        payload: { reason: "Already read browser example" },
        isRead: true,
        createdAt: new Date().toISOString(),
      },
    ];
    await page.route("**/api/notifications/unread-count", (route) =>
      route.fulfill({
        json: { count: rows.filter((row) => !row.isRead).length },
      }),
    );
    await page.route("**/api/notifications", async (route) => {
      if (failInitialLoads) {
        await initialLoadGate;
        await route.fulfill({
          status: 503,
          json: { message: "Simulated load failure" },
        });
      } else await route.fulfill({ json: rows });
    });
    await page.route("**/api/notifications/mock-unread/read", async (route) => {
      rows = rows.map((row) => ({ ...row, isRead: true }));
      await route.fulfill({ status: 201, json: rows[0] });
    });
    await login(page, "doctor");
    await page.getByRole("button", { name: /^Notifications \(/ }).click();
    const popup = page.getByRole("dialog", {
      name: "Notifications",
      exact: true,
    });
    await expect(popup.getByRole("status")).toHaveText("Loading…");
    await expect(popup.getByText("You are all caught up.")).toHaveCount(0);
    release();
    await expect(popup.getByRole("alert")).toBeVisible();
    await expect(popup.getByText("You are all caught up.")).toHaveCount(0);
    failInitialLoads = false;
    await popup.getByRole("button", { name: "Retry", exact: true }).click();
    await expect(popup.getByRole("alert")).toHaveCount(0);
    await expect(popup.getByText("Unread browser example")).toBeVisible();
    await expect(popup.getByText("Already read browser example")).toBeVisible();
    expect(rows[0].isRead).toBe(false);
    await popup
      .getByRole("link", { name: "View all notifications", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Mark as read", exact: true }),
    ).toHaveCount(1);
    await page
      .getByRole("button", { name: "Mark as read", exact: true })
      .click();
    await expect(
      page.getByRole("button", { name: "Mark as read", exact: true }),
    ).toHaveCount(0);
    await expect(
      page.getByRole("button", { name: "Mark all as read", exact: true }),
    ).toBeDisabled();
    await expect(
      page.getByRole("button", { name: "Notifications (0)", exact: true }),
    ).toBeVisible();
  });

  test("admin analytics uses real recorded doctor completion data", async ({
    page,
  }) => {
    await login(page, "admin");
    await page.getByRole("link", { name: "Analytics", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Analytics", exact: true }),
    ).toBeVisible();
    const resourceRow = page.getByRole("row").filter({
      has: page.getByRole("link", { name: fixture.resourceName, exact: true }),
    });
    await expect(resourceRow).toBeVisible();
    await expect(resourceRow.getByRole("cell").nth(2)).toHaveText("1");
    await expect(resourceRow.getByRole("cell").nth(3)).toHaveText("1");
  });

  test("doctor workspace supports Arabic and a narrow mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, "doctor");
    await page
      .getByRole("button", { name: "Open navigation menu", exact: true })
      .click();
    await page.getByRole("button", { name: "Language", exact: true }).click();
    await page.getByRole("radio", { name: "العربية AR" }).click();
    await page.keyboard.press("Escape");
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(
      page.getByRole("heading", { name: "مساحة عملي" }),
    ).toBeVisible();
    await expect(
      page.locator(".shell-mobile-bar .doctor-logo-full"),
    ).toHaveJSProperty("naturalWidth", 131);
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= window.innerWidth + 2,
      ),
    ).toBe(true);
    const booking = page
      .getByTestId(`booking-${fixture.bookingId}`)
      .getByRole("button");
    await booking.click();
    const panel = page.getByRole("dialog");
    await expect(panel.locator(".doctor-patient-panel")).toBeVisible();
    await expect
      .poll(async () => {
        const box = await panel.boundingBox();
        return Boolean(
          box &&
          box.x >= -1 &&
          box.y >= -1 &&
          box.x + box.width <= 391 &&
          box.y + box.height <= 845,
        );
      })
      .toBe(true);
    await panel
      .getByRole("link", { name: "سجل المريض", exact: true })
      .scrollIntoViewIfNeeded();
    await expect(
      panel.getByRole("link", { name: "سجل المريض", exact: true }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(panel).toHaveCount(0);
    await expect(booking).toBeFocused();
  });

  test("shared shell supports compact utilities and a keyboard-safe RTL drawer", async ({
    page,
  }) => {
    await login(page, "doctor");
    await page.getByRole("button", { name: "Collapse sidebar" }).click();
    const language = page.getByRole("button", {
      name: "Language",
      exact: true,
    });
    await language.click();
    await page.getByRole("radio", { name: "Français FR" }).focus();
    // Radix moves focus on the next task; keep the physical key down until
    // that focus change selects the next radio, then release it.
    await page.keyboard.down("ArrowDown");
    await expect(page.locator("html")).toHaveAttribute("lang", "ar");
    await page.keyboard.up("ArrowDown");
    await expect(page.locator(".shell-desktop-sidebar")).toHaveCSS(
      "width",
      "72px",
    );
    await page.setViewportSize({ width: 320, height: 700 });
    const menu = page.getByRole("button", {
      name: "فتح قائمة التنقل",
    });
    await menu.click();
    const drawer = page.locator(".shell-drawer");
    await drawer.getByRole("button", { name: "اللغة", exact: true }).click();
    await page.getByRole("radio", { name: "العربية AR" }).click();
    await expect(drawer).toHaveAttribute("dir", "rtl");
    const box = await drawer.boundingBox();
    expect(box!.x).toBe(76);
    expect(box!.width).toBe(244);
    await drawer.getByRole("button", { name: "الحساب", exact: true }).click();
    const account = page.locator(".shell-popup");
    await expect
      .poll(async () => {
        const popup = await account.boundingBox();
        return Boolean(
          popup &&
          popup.width >= 280 &&
          popup.x >= 0 &&
          popup.y >= 0 &&
          popup.x + popup.width <= 320 &&
          popup.y + popup.height <= 700,
        );
      })
      .toBe(true);
    await expect(
      account.getByRole("link", { name: "الملف الشخصي" }),
    ).toBeVisible();
    await page.keyboard.press("Escape");
    await expect(
      drawer.getByRole("button", { name: "الحساب", exact: true }),
    ).toBeFocused();
    await page.keyboard.press("Escape");
    await expect(
      page.getByRole("button", { name: "فتح قائمة التنقل" }),
    ).toBeFocused();
    expect(
      await page.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
    ).toBe(true);
  });
  test("a carried-over visit opens details only beside the clicked occurrence", async ({
    page,
  }) => {
    // One booking may appear at its scheduled slot and in today's arrivals.
    // Model that read response without changing the user's or fixture's queue.
    await page.route("**/api/doctor/week*", async (route) => {
      const response = await route.fetch();
      const week: WeekBoard = await response.json();
      const scheduledDay = week.days.find((day) =>
        day.bookings.some((booking) => booking.id === fixture.bookingId),
      )!;
      const booking = scheduledDay.bookings.find(
        (booking) => booking.id === fixture.bookingId,
      )!;
      const arrivalDay = week.days.find(
        (day) => day.date !== scheduledDay.date,
      )!;
      const activeBooking = { ...booking, status: "IN_PROGRESS" };
      const queue = [
        {
          id: "carried-over-entry",
          bookingId: booking.id,
          status: "IN_PROGRESS",
          position: 1,
        },
      ];
      scheduledDay.bookings = [activeBooking];
      scheduledDay.queue = queue;
      arrivalDay.bookings = [activeBooking];
      arrivalDay.queue = queue;
      await route.fulfill({ response, json: week });
    });
    await login(page, "doctor");
    const occurrences = page.getByTestId(`booking-${fixture.bookingId}`);
    await expect(occurrences).toHaveCount(2);
    for (const viewport of [
      { width: 1440, height: 900 },
      { width: 390, height: 844 },
    ]) {
      await page.setViewportSize(viewport);
      for (const occurrence of [occurrences.first(), occurrences.last()]) {
        await occurrence.getByRole("button").click();
        const panel = page.getByRole("dialog", {
          name: "Booking details",
          exact: true,
        });
        await expect(panel).toHaveCount(1);
        await expect(panel.locator(".workspace-reason")).toHaveText(
          fixture.reason,
        );
        await expect(
          panel.getByRole("heading", { name: "Dev5 browser patient" }),
        ).toBeVisible();
        await page.keyboard.press("Escape");
        await expect(panel).toHaveCount(0);
        await expect(occurrence.getByRole("button")).toBeFocused();
      }
    }
  });
});
