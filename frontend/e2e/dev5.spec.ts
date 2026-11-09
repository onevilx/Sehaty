import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";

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
    const logo = page.locator(".doctor-logo-full");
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
    await panel.getByRole("link", { name: "Open consultation" }).click();
    await expect(
      page.getByRole("heading", { name: "Consultation", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".workspace-reason")).toHaveText(fixture.reason);
    await expect(page.locator(".workspace-visit-details")).toContainText(
      fixture.clinic.name,
    );
    await expect(page.locator(".workspace-visit-details")).toContainText(
      new Date(fixture.scheduledAt).toLocaleString("en", {
        timeZone: fixture.clinic.timezone,
        dateStyle: "medium",
        timeStyle: "short",
      }),
    );
    await page
      .getByLabel("Consultation note")
      .fill("Dev5 browser consultation note");
    await page
      .getByLabel("Instructions / treatment")
      .fill("Dev5 browser instructions");
    await page.getByRole("button", { name: "Save", exact: true }).click();
    await expect(
      page.getByText("Consultation saved.", { exact: true }),
    ).toBeVisible();
    await page.reload();
    await expect(page.getByLabel("Consultation note")).toHaveValue(
      "Dev5 browser consultation note",
    );
    await page
      .getByRole("button", { name: "Save and complete consultation" })
      .click();
    await expect(page).toHaveURL(/\/doctor$/);
    await expect(
      page
        .getByTestId(`booking-${fixture.bookingId}`)
        .getByText("Done", { exact: true }),
    ).toBeVisible();
  });

  test("doctor sees the scoped patient history and their saved note", async ({
    page,
  }) => {
    await login(page, "doctor");
    await page.getByRole("link", { name: "My patients", exact: true }).click();
    await page
      .getByRole("link", { name: "Dev5 browser patient", exact: true })
      .click();
    await expect(
      page.getByRole("heading", { name: "Dev5 browser patient" }),
    ).toBeVisible();
    await expect(
      page.getByText("Dev5 browser consultation note", { exact: true }),
    ).toBeVisible();
  });

  test("patient sees their completed visit summary and can mark notifications read", async ({
    page,
  }) => {
    await login(page, "patient");
    await page
      .getByRole("link", { name: "Visit summaries", exact: true })
      .click();
    await page
      .getByRole("link")
      .filter({ hasText: "Dev5 browser doctor" })
      .click();
    await expect(
      page.getByRole("heading", { name: "Visit summary", exact: true }),
    ).toBeVisible();
    await expect(page.locator(".workspace-visit-details")).toContainText(
      fixture.clinic.name,
    );
    await expect(
      page.getByText("Dev5 browser consultation note", { exact: true }),
    ).toBeVisible();
    await page
      .getByRole("link", { name: "Notifications", exact: true })
      .click();
    await expect(
      page.getByText("Your consultation is complete", { exact: true }),
    ).toBeVisible();
    await page.getByRole("button", { name: "Mark all as read" }).click();
    await expect(
      page.getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();
    await expect(
      page.getByRole("link", { name: "Notifications (0)", exact: true }),
    ).toBeVisible();
    const completedVisit = page.locator("li").filter({
      has: page.getByText("Your consultation is complete", { exact: true }),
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

  test("admin analytics uses real recorded doctor completion data", async ({
    page,
  }) => {
    await login(page, "admin");
    await page.getByRole("link", { name: "Analytics", exact: true }).click();
    await expect(
      page.getByRole("heading", { name: "Analytics", exact: true }),
    ).toBeVisible();
    await expect(
      page.getByText(`${fixture.resourceName} · 1`, { exact: true }),
    ).toBeVisible();
  });

  test("doctor workspace supports Arabic and a narrow mobile viewport", async ({
    page,
  }) => {
    await page.setViewportSize({ width: 390, height: 844 });
    await login(page, "doctor");
    await page.locator('input[name="lang"][value="ar"]').check();
    await expect(page.locator("html")).toHaveAttribute("dir", "rtl");
    await expect(
      page.getByRole("heading", { name: "مساحة عملي" }),
    ).toBeVisible();
    await expect(page.locator(".doctor-logo-full")).toHaveJSProperty(
      "naturalWidth",
      131,
    );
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
});
