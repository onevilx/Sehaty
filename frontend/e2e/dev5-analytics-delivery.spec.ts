import { expect, test, type Page } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { io, type Socket } from "socket.io-client";

const root = path.resolve(import.meta.dirname, "../..");
function fixtureCommand(action: string, fixture?: any) {
  return execFileSync(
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
    {
      cwd: root,
      encoding: "utf8",
      timeout: 30000,
      input: fixture ? JSON.stringify(fixture) : undefined,
    },
  );
}
function scopedDb(fixture: any, action: string) {
  return execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "node",
      "-",
      fixture.users.patient.id,
      `dev5-queue-check-${fixture.runId}`,
      action,
    ],
    {
      cwd: root,
      encoding: "utf8",
      timeout: 30000,
      input: `
      const { PrismaClient } = require('@prisma/client'); const db = new PrismaClient();
      const [userId, roleName, action] = process.argv.slice(2);
      (async () => {
        if (action === 'cleanup') { await db.role.deleteMany({ where: { name: roleName } }); return; }
        if (action === 'prepare') {
          const defaults = await db.role.findUniqueOrThrow({ where: { name: 'patient' }, include: { rolePermissions: true } });
          const role = await db.role.create({ data: { name: roleName, rolePermissions: { create: defaults.rolePermissions.map(p => ({ permissionId: p.permissionId })) } } });
          await db.userRole.deleteMany({ where: { userId } });
          await db.userRole.create({ data: { userId, roleId: role.id } });
          return;
        }
        const role = await db.role.findUniqueOrThrow({ where: { name: roleName } });
        const permission = await db.permission.findUniqueOrThrow({ where: { action_resource: { action: 'read', resource: 'queue' } } });
        if (action === 'revoke') await db.rolePermission.deleteMany({ where: { roleId: role.id, permissionId: permission.id } });
        else await db.rolePermission.create({ data: { roleId: role.id, permissionId: permission.id } });
      })().finally(() => db.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
    `,
    },
  );
}
async function connected(token: string) {
  const socket = io("https://localhost", {
    autoConnect: false,
    auth: { token },
    rejectUnauthorized: false,
    forceNew: true,
    transports: ["websocket"],
    reconnection: false,
  });
  await new Promise<void>((resolve, reject) => {
    socket.once("connect", resolve);
    socket.once("connect_error", reject);
    socket.connect();
  });
  return socket;
}
async function login(page: Page, account: any) {
  await page.goto("/login");
  await page.locator('input[type="email"]').fill(account.email);
  await page.locator('input[type="password"]').fill(account.password);
  await page.locator('button[type="submit"]').click();
  await expect(page).not.toHaveURL(/\/login/);
}

test("Analytics updates from another account's booking approval and completion without a refresh", async ({
  page,
  request,
}) => {
  const fixture = JSON.parse(fixtureCommand("create-review"));
  const frames: string[] = [];
  await page.addInitScript(() => {
    const sockets: WebSocket[] = [];
    const NativeSocket = window.WebSocket;
    (window as any).__verificationSockets = sockets;
    window.WebSocket = class extends NativeSocket {
      constructor(url: string | URL, protocols?: string | string[]) {
        super(url, protocols);
        sockets.push(this);
      }
    };
  });
  page.on("websocket", (socket) =>
    socket.on("framereceived", (frame) => frames.push(String(frame.payload))),
  );
  try {
    await login(page, fixture.users.admin);
    const day = new Intl.DateTimeFormat("en-CA", {
      timeZone: fixture.clinic.timezone,
    }).format(new Date(fixture.scheduledAt));
    const query = new URLSearchParams({
      range: "custom",
      from: day,
      to: day,
      resourceId: fixture.resourceId,
    });
    await page.goto(`/admin/analytics?${query}`);
    await expect(
      page.locator(".overview-kpis .overview-metric").nth(0),
    ).toHaveText("1");
    await expect(
      page.locator(".overview-kpis .overview-metric").nth(1),
    ).toHaveText("0");
    const point = page.locator(".overview-chart-hit").first();
    await point.focus();
    await expect(page.locator(".overview-chart-tooltip")).toHaveText(
      (await point.getAttribute("aria-label"))!,
    );
    const initialFrames = frames.length;
    const refreshed = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/analytics/overview?${query}`) &&
        response.ok(),
      { timeout: 5000 },
    );
    // Reception acts through its own token; Admin remains on Analytics.
    const approval = await request.post(
      `/api/reviews/${fixture.bookingId}/action`,
      {
        headers: {
          Authorization: `Bearer ${fixture.users.receptionist.token}`,
        },
        data: { action: "approve" },
      },
    );
    expect(approval.ok()).toBe(true);
    await refreshed;
    expect(
      frames
        .slice(initialFrames)
        .some((frame) => frame.includes('"analytics.updated"')),
    ).toBe(true);
    const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
    const enqueue = await request.post(
      `/api/reviews/${fixture.bookingId}/queue`,
      { headers },
    );
    expect(enqueue.ok()).toBe(true);
    const { queueEntry } = await enqueue.json();
    const doctorHeaders = {
      Authorization: `Bearer ${fixture.users.doctor.token}`,
    };
    for (const action of ["call", "start"]) {
      expect(
        (
          await request.post(`/api/queue/${queueEntry.id}/${action}`, {
            headers: doctorHeaders,
          })
        ).ok(),
      ).toBe(true);
    }
    const completed = page.waitForResponse(
      async (response) =>
        response.url().includes(`/api/analytics/overview?${query}`) &&
        response.ok() &&
        (await response.json()).completedVisits === 1,
      { timeout: 5000 },
    );
    expect(
      (
        await request.post(`/api/queue/${queueEntry.id}/complete`, {
          headers: doctorHeaders,
        })
      ).ok(),
    ).toBe(true);
    const metrics = await (await completed).json();
    expect(metrics.outcomes).toEqual({
      completed: 1,
      cancelled: 0,
      rejected: 0,
      pending: 0,
    });
    await expect(
      page.locator(".overview-kpis .overview-metric").nth(1),
    ).toHaveText("1", { timeout: 5000 });
    await expect(page.locator(".overview-outcomes li").first()).toContainText(
      "100%",
    );
    await expect(page.locator(".overview-resource-bars > li")).toHaveCount(1);
    expect(new URL(page.url()).searchParams.toString()).toBe(query.toString());
    await page.screenshot({
      path: "/tmp/sehaty-nov23-analytics-live.png",
      fullPage: true,
    });

    // The same screen recovers the latest outcomes after reconnect.
    await page.context().setOffline(true);
    // Chromium's offline toggle alone need not close an established WebSocket.
    // Explicitly break the transport so this actually exercises Socket.IO reconnect.
    await page.evaluate(() => {
      for (const socket of (window as any).__verificationSockets as WebSocket[])
        socket.close();
    });
    const updatedName = `${fixture.resourceName} after offline change`;
    expect(
      (
        await request.patch(`/api/resources/${fixture.resourceId}`, {
          headers,
          data: { name: updatedName },
        })
      ).ok(),
    ).toBe(true);
    const recovered = page.waitForResponse(
      (response) =>
        response.url().includes(`/api/analytics/overview?${query}`) &&
        response.ok(),
      { timeout: 10000 },
    );
    await page.context().setOffline(false);
    const latest = await (await recovered).json();
    expect(latest.outcomes).toEqual(metrics.outcomes);
    expect(latest.resources[0].name).toBe(updatedName);
    await expect(page.locator(".overview-resource-bars > li")).toContainText(
      updatedName,
    );
  } finally {
    fixtureCommand("cleanup", fixture);
  }
});

test("personal queue delivery checks current read-queue for connected and reconnected sockets", async ({
  request,
}) => {
  const fixture = JSON.parse(fixtureCommand("create"));
  const sockets: Socket[] = [];
  try {
    scopedDb(fixture, "prepare");
    const patient = await connected(fixture.users.patient.token);
    const outsider = await connected(fixture.users.receptionist.token);
    sockets.push(patient, outsider);
    const received: any[] = [],
      unrelated: any[] = [];
    patient.on("queue-status-updated", (payload) => received.push(payload));
    outsider.on("queue-status-updated", (payload) => unrelated.push(payload));
    const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
    const enqueue = await request.post(
      `/api/reviews/${fixture.bookingId}/queue`,
      { headers },
    );
    expect(enqueue.ok()).toBe(true);
    const { queueEntry } = await enqueue.json();
    await expect
      .poll(() => received.map((event) => event.status))
      .toEqual(["WAITING"]);
    // Remove only this fixture's grant without disconnecting: prove the delivery check itself.
    scopedDb(fixture, "revoke");
    expect(
      (
        await request.post(`/api/queue/${queueEntry.id}/call`, { headers })
      ).ok(),
    ).toBe(true);
    expect(patient.connected).toBe(true);

    // Reconnecting only restores the authenticated personal room. It must not
    // restore queue delivery while the current database grant is still absent.
    patient.disconnect();
    const reconnectedPatient = await connected(fixture.users.patient.token);
    sockets.push(reconnectedPatient);
    const afterReconnect: any[] = [];
    reconnectedPatient.on("queue-status-updated", (payload) =>
      afterReconnect.push(payload),
    );
    expect(reconnectedPatient.connected).toBe(true);
    expect(
      (
        await request.post(`/api/queue/${queueEntry.id}/start`, { headers })
      ).ok(),
    ).toBe(true);
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(afterReconnect).toEqual([]);

    scopedDb(fixture, "restore");
    expect(
      (
        await request.post(`/api/queue/${queueEntry.id}/complete`, { headers })
      ).ok(),
    ).toBe(true);
    await expect
      .poll(() => afterReconnect.map((event) => event.status))
      .toEqual(["DONE"]);
    expect(received.map((event) => event.status)).toEqual(["WAITING"]);
    expect(unrelated).toEqual([]);
  } finally {
    sockets.forEach((socket) => socket.disconnect());
    try {
      fixtureCommand("cleanup", fixture);
    } finally {
      scopedDb(fixture, "cleanup");
    }
  }
});

test("rejection alerts omit free text in stored, HTTP and live payloads while keeping the booking destination", async ({
  request,
}) => {
  const fixture = JSON.parse(fixtureCommand("create-review"));
  let patient: Socket | undefined;
  try {
    patient = await connected(fixture.users.patient.token);
    const notices: any[] = [];
    patient.on("notification", (value) => notices.push(value));
    const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
    const reason = "Private clinical review detail: browser privacy sentinel";
    expect(
      (
        await request.post(`/api/reviews/${fixture.bookingId}/action`, {
          headers,
          data: { action: "reject", reason },
        })
      ).ok(),
    ).toBe(true);
    await expect
      .poll(
        () =>
          notices.filter((notice) => notice.type === "booking.rejected").length,
      )
      .toBe(1);
    const patientHeaders = {
      Authorization: `Bearer ${fixture.users.patient.token}`,
    };
    const response = await request.get("/api/notifications", {
      headers: patientHeaders,
    });
    expect(response.ok()).toBe(true);
    const rejection = (await response.json()).find(
      (notice: any) => notice.type === "booking.rejected",
    );
    const safePayload = {
      bookingId: fixture.bookingId,
      message: "Your booking has been rejected.",
    };
    expect(rejection.payload).toEqual(safePayload);
    expect(
      notices.find((notice) => notice.type === "booking.rejected").payload,
    ).toEqual(safePayload);
    const acknowledged = await request.post(
      `/api/notifications/${rejection.id}/read`,
      { headers: patientHeaders },
    );
    expect((await acknowledged.json()).payload).toEqual(safePayload);
    // Inspect persistence too; redacting just the UI/HTTP is insufficient for new alerts.
    const stored = execFileSync(
      "docker",
      ["compose", "exec", "-T", "backend", "node", "-", rejection.id],
      {
        cwd: root,
        encoding: "utf8",
        input: `const {PrismaClient}=require('@prisma/client'); const db=new PrismaClient(); db.notification.findUniqueOrThrow({where:{id:process.argv[2]}}).then(row=>console.log(JSON.stringify(row.payload))).finally(()=>db.$disconnect());`,
      },
    );
    expect(JSON.parse(stored)).toEqual(safePayload);
    expect(JSON.stringify(notices)).not.toContain(reason);
  } finally {
    patient?.disconnect();
    fixtureCommand("cleanup", fixture);
  }
});
