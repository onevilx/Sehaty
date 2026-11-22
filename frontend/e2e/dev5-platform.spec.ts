import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { io, type Socket } from "socket.io-client";

const root = path.resolve(import.meta.dirname, "../..");
interface Fixture {
  runId: string;
  resourceId: string;
  resourceName: string;
  bookingId: string;
  documentId: string;
  users: Record<
    string,
    { id: string; email: string; password: string; token: string }
  >;
}
let fixture: Fixture;
const fixtureCommand = (operation: string, input?: string) =>
  execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "node",
      "scripts/browser-fixture.cjs",
      operation,
    ],
    { cwd: root, encoding: "utf8", input, timeout: 30000 },
  );
async function login(page: Page, role: string) {
  await page.goto("/login");
  await page.evaluate(() => localStorage.setItem("i18nextLng", "en"));
  await page.reload();
  await page.locator('input[type="email"]').fill(fixture.users[role].email);
  await page
    .locator('input[type="password"]')
    .fill(fixture.users[role].password);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login/);
}
async function connected(role: string) {
  const socket = io("https://localhost", {
    auth: { token: fixture.users[role].token },
    rejectUnauthorized: false,
    transports: ["websocket"],
    forceNew: true,
  });
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
  });
  return socket;
}

test.describe("Dev5 remaining module fixes with PostgreSQL and separate sessions", () => {
  test.describe.configure({ mode: "serial" });
  test.beforeAll(() => {
    fixture = JSON.parse(fixtureCommand("create-review"));
  });
  test.afterAll(() => {
    if (fixture) fixtureCommand("cleanup", JSON.stringify(fixture));
  });

  test("summary and overview both deny a current admin without clinic membership", async ({
    request,
  }) => {
    for (const endpoint of ["summary", "overview"]) {
      expect(
        (
          await request.get(`/api/analytics/${endpoint}`, {
            headers: {
              Authorization: `Bearer ${fixture.users.outsider.token}`,
            },
          })
        ).status(),
      ).toBe(403);
      expect(
        (
          await request.get(`/api/analytics/${endpoint}`, {
            headers: { Authorization: `Bearer ${fixture.users.admin.token}` },
          })
        ).status(),
      ).toBe(200);
    }
  });

  test("Admin opens the submitted booking review from Notifications", async ({
    page,
  }) => {
    await login(page, "admin");
    await page.goto("/notifications");
    const review = page.waitForResponse(
      (response) =>
        response.url().endsWith(`/api/booking/${fixture.bookingId}/staff`) &&
        response.request().method() === "GET",
    );
    await page
      .locator(`a[href="/reception/reviews/${fixture.bookingId}"]`)
      .click();
    await expect(page).toHaveURL(`/reception/reviews/${fixture.bookingId}`);
    expect((await review).status()).toBe(200);
  });

  test("corrected documents notify the patient and current reviewers once, including unchanged review retries", async ({
    request,
  }) => {
    const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
    const patientHeaders = {
      Authorization: `Bearer ${fixture.users.patient.token}`,
    };
    const endpoint = `/api/booking/${fixture.bookingId}/staff/documents/${fixture.documentId}/review`;
    const alerts = async (role: string) =>
      (
        await request.get("/api/notifications", {
          headers: { Authorization: `Bearer ${fixture.users[role].token}` },
        })
      ).json();
    const correction = {
      action: "request_correction",
      expectedVersion: 0,
      reason: "Please upload a readable copy",
    };
    expect(
      (await request.post(endpoint, { headers, data: correction })).ok(),
    ).toBe(true);
    const count = (await alerts("admin")).length;
    expect(
      (await request.post(endpoint, { headers, data: correction })).ok(),
    ).toBe(true);
    expect((await alerts("admin")).length).toBe(count);
    expect(
      (await alerts("patient")).filter(
        (n: any) => n.type === "document.correction_requested",
      ),
    ).toHaveLength(1);
    const replacement = await request.put(
      `/api/booking/${fixture.bookingId}/documents/${fixture.documentId}/replacement`,
      {
        headers: patientHeaders,
        multipart: {
          expectedVersion: "1",
          file: {
            name: "corrected.pdf",
            mimeType: "application/pdf",
            buffer: Buffer.from(
              "%PDF-1.4\n1 0 obj<</Type/Catalog>>endobj\n%%EOF",
            ),
          },
        },
      },
    );
    expect(replacement.ok()).toBe(true);
    for (const role of ["patient", "admin", "receptionist"]) {
      const notices = (await alerts(role)).filter(
        (n: any) => n.type === "document.replaced",
      );
      expect(notices).toHaveLength(1);
      expect(notices[0].payload.documentId).toBe(fixture.documentId);
    }
    expect(await alerts("outsider")).toHaveLength(0);
    expect(await alerts("doctor")).toHaveLength(0);
    expect(
      (
        await request.post(endpoint, {
          headers,
          data: { action: "accept", expectedVersion: 2 },
        })
      ).ok(),
    ).toBe(true);
  });

  test("approval refreshes Doctor and Patient, unchanged retries add no alerts, reconnect restores current data", async ({
    page,
    browser,
    request,
  }) => {
    test.setTimeout(60000);
    const patientContext = await browser.newContext({
      ignoreHTTPSErrors: true,
    });
    const patient = await patientContext.newPage();
    const receptionContext = await browser.newContext({
      ignoreHTTPSErrors: true,
    });
    const reception = await receptionContext.newPage();
    const sockets: Socket[] = [];
    try {
      const staff = await connected("receptionist");
      const outsider = await connected("outsider");
      sockets.push(staff, outsider);
      const staffUpdates: any[] = [],
        outsiderUpdates: any[] = [];
      staff.on("booking.updated", (event) => staffUpdates.push(event));
      outsider.on("booking.updated", (event) => outsiderUpdates.push(event));
      await login(page, "doctor");
      await expect(
        page.getByRole("heading", { name: "My Workspace", exact: true }),
      ).toBeVisible();
      await login(patient, "patient");
      await patient.goto("/appointments");
      await expect(
        patient
          .locator(".patient-appointment-card")
          .filter({ hasText: fixture.resourceName }),
      ).toContainText("review");
      const row = page.getByTestId(`booking-${fixture.bookingId}`);
      await expect(row).toHaveCount(0);
      await login(reception, "receptionist");
      await reception.goto("/reception/visits");
      const receptionRow = reception
        .locator(".visits-table-row")
        .filter({ hasText: fixture.resourceName });
      await expect(receptionRow).toContainText("In review");
      const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
      const alerts = async (role: string) => {
        const response = await request.get("/api/notifications", {
          headers: { Authorization: `Bearer ${fixture.users[role].token}` },
        });
        expect(response.ok()).toBe(true);
        return response.json();
      };
      const approve = () =>
        request.post(`/api/reviews/${fixture.bookingId}/action`, {
          headers,
          data: { action: "approve" },
        });
      const beforeApproval = (await alerts("admin")).length;
      for (const response of await Promise.all([approve(), approve()]))
        expect(response.ok()).toBe(true);
      await expect(row).toContainText("Approved");
      await expect(receptionRow).toContainText("Approved");
      await expect
        .poll(
          async () =>
            (await alerts("doctor")).filter(
              (n: any) => n.type === "booking.approved",
            ).length,
        )
        .toBe(1);
      await expect
        .poll(
          async () =>
            (await alerts("patient")).filter(
              (n: any) => n.type === "booking.approved",
            ).length,
        )
        .toBe(1);
      const actorBefore = (await alerts("admin")).length;
      expect(actorBefore).toBe(beforeApproval + 1);
      expect((await approve()).ok()).toBe(true);
      expect((await alerts("admin")).length).toBe(actorBefore);
      expect(
        staffUpdates.filter((event) => event.status === "APPROVED"),
      ).toHaveLength(1);
      expect(
        (await alerts("patient")).filter(
          (n: any) => n.type === "booking.approved",
        ),
      ).toHaveLength(1);
      expect(
        (
          await request.patch(`/api/resources/${fixture.resourceId}`, {
            headers,
            data: { name: fixture.resourceName },
          })
        ).ok(),
      ).toBe(true);
      expect((await alerts("admin")).length).toBe(actorBefore);
      await page.context().setOffline(true);
      await receptionContext.setOffline(true);
      const enqueue = await request.post(
        `/api/reviews/${fixture.bookingId}/queue`,
        { headers },
      );
      expect(enqueue.ok()).toBe(true);
      const { queueEntry: entry } = await enqueue.json();
      expect(
        (await request.post(`/api/queue/${entry.id}/call`, { headers })).ok(),
      ).toBe(true);
      expect(
        (
          await request.post(`/api/queue/${entry.id}/start`, {
            headers: { Authorization: `Bearer ${fixture.users.doctor.token}` },
          })
        ).ok(),
      ).toBe(true);
      await page.context().setOffline(false);
      await receptionContext.setOffline(false);
      await expect(row).toContainText("In progress");
      await expect(receptionRow).toContainText("In progress");
      expect(
        (
          await request.post(`/api/queue/${entry.id}/complete`, {
            headers: { Authorization: `Bearer ${fixture.users.doctor.token}` },
          })
        ).ok(),
      ).toBe(true);
      await expect(row).toContainText("Done");
      await expect(receptionRow).toContainText("Done");
      await expect
        .poll(() => staffUpdates.some((event) => event.status === "DONE"))
        .toBe(true);
      expect(outsiderUpdates).toEqual([]);
      for (const event of staffUpdates)
        expect(Object.keys(event).sort()).toEqual([
          "bookingId",
          "resourceId",
          "status",
        ]);
      // Dev3's merged listener should reconcile the existing patient appointment too.
      await expect(
        patient
          .locator(".patient-appointment-card")
          .filter({ hasText: fixture.resourceName }),
      ).toContainText(/Completed|completed/);
    } finally {
      for (const socket of sockets) socket.disconnect();
      await page.context().setOffline(false);
      await patientContext.close();
      await receptionContext.close();
    }
  });

  test("Dev3 cancellation reaches current clinic staff and the linked Doctor without notifying unrelated users", async ({
    request,
  }) => {
    const cancellation: Fixture = JSON.parse(
      fixtureCommand("create-cancellation"),
    );
    try {
      const alerts = async (role: string) =>
        (
          await request.get("/api/notifications", {
            headers: {
              Authorization: `Bearer ${cancellation.users[role].token}`,
            },
          })
        ).json();
      const cancel = () =>
        request.post(`/api/booking/${cancellation.bookingId}/cancel`, {
          headers: {
            Authorization: `Bearer ${cancellation.users.patient.token}`,
          },
          data: { expectedStatus: "APPROVED" },
        });
      expect((await cancel()).ok()).toBe(true);
      for (const role of ["admin", "receptionist", "doctor"]) {
        expect(
          (await alerts(role)).filter(
            (n: any) => n.type === "booking.cancelled",
          ),
        ).toHaveLength(1);
      }
      const patientCount = (await alerts("patient")).length;
      expect(patientCount).toBe(1);
      expect((await cancel()).ok()).toBe(true);
      expect((await alerts("patient")).length).toBe(patientCount);
      for (const role of ["admin", "receptionist", "doctor"])
        expect(
          (await alerts(role)).filter(
            (n: any) => n.type === "booking.cancelled",
          ),
        ).toHaveLength(1);
      expect(await alerts("outsider")).toHaveLength(0);
    } finally {
      fixtureCommand("cleanup", JSON.stringify(cancellation));
    }
  });
});
