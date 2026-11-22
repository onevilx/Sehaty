import { test, expect } from "@playwright/test";
import { execFileSync } from "node:child_process";
import path from "node:path";
import { io, type Socket } from "socket.io-client";

const root = path.resolve(import.meta.dirname, "../..");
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

// Only a disposable account/role changes. Never remove grants from shared roles.
function grants(fixture: any, operation: string) {
  const script = `
    const { PrismaClient } = require('@prisma/client');
    const db = new PrismaClient();
    const [userId, roleName, operation, bookingId] = process.argv.slice(2);
    (async () => {
      if (operation === 'prepare') {
        const defaults = await db.role.findUniqueOrThrow({ where: { name: 'patient' }, include: { rolePermissions: true } });
        const role = await db.role.create({ data: { name: roleName, rolePermissions: { create: defaults.rolePermissions.map(p => ({ permissionId: p.permissionId })) } } });
        await db.userRole.deleteMany({ where: { userId } });
        await db.userRole.create({ data: { userId, roleId: role.id } });
      } else if (operation === 'cleanup') {
        await db.role.deleteMany({ where: { name: roleName } });
      } else if (operation === 'count') {
        console.log(await db.notification.count({ where: { userId, type: 'booking.approved', payload: { path: ['bookingId'], equals: bookingId } } }));
      } else {
        const role = await db.role.findUniqueOrThrow({ where: { name: roleName } });
        if (operation === 'restore') {
          for (const action of ['read', 'update']) {
            const permission = await db.permission.findUniqueOrThrow({ where: { action_resource: { action, resource: 'notification' } } });
            await db.rolePermission.upsert({ where: { roleId_permissionId: { roleId: role.id, permissionId: permission.id } }, update: {}, create: { roleId: role.id, permissionId: permission.id } });
          }
        } else {
          await db.rolePermission.deleteMany({ where: { roleId: role.id, permission: { action: operation === 'booking-read' ? 'read' : operation, resource: operation === 'booking-read' ? 'booking' : 'notification' } } });
        }
      }
    })().finally(() => db.$disconnect()).catch(e => { console.error(e); process.exitCode = 1; });
  `;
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
      `dev5-access-${fixture.runId}`,
      operation,
      fixture.bookingId,
    ],
    { cwd: root, encoding: "utf8", input: script, timeout: 30000 },
  ).trim();
}

test("notification grant revocation blocks HTTP and existing-socket delivery without changing shared roles", async ({
  request,
}) => {
  const fixture = JSON.parse(fixtureCommand("create-review"));
  let socket: Socket | undefined;
  let control: Socket | undefined;
  try {
    grants(fixture, "prepare");
    const headers = { Authorization: `Bearer ${fixture.users.patient.token}` };
    expect(
      (await request.get("/api/notifications", { headers })).status(),
    ).toBe(200);
    expect(
      (await request.post("/api/notifications/read-all", { headers })).status(),
    ).toBe(201);
    socket = io("https://localhost", {
      auth: { token: fixture.users.patient.token },
      rejectUnauthorized: false,
      forceNew: true,
      transports: ["websocket"],
    });
    await new Promise<void>((resolve, reject) => {
      socket!.once("connect", resolve);
      socket!.once("connect_error", reject);
    });
    const received: unknown[] = [];
    const bookingEvents: unknown[] = [];
    const controlEvents: unknown[] = [];
    socket.on("booking.updated", (value) => bookingEvents.push(value));
    socket.on("booking-updated", (value) => bookingEvents.push(value));
    control = io("https://localhost", {
      auth: { token: fixture.users.admin.token },
      rejectUnauthorized: false,
      forceNew: true,
      transports: ["websocket"],
    });
    await new Promise<void>((resolve, reject) => {
      control!.once("connect", resolve);
      control!.once("connect_error", reject);
    });
    control.on("booking.updated", (value) => controlEvents.push(value));
    socket.on("notification", (value) => received.push(value));
    grants(fixture, "update");
    expect(
      (await request.post("/api/notifications/read-all", { headers })).status(),
    ).toBe(403);
    expect(
      (
        await request.post(`/api/notifications/${fixture.bookingId}/read`, {
          headers,
        })
      ).status(),
    ).toBe(403);
    expect(
      (await request.get("/api/notifications", { headers })).status(),
    ).toBe(200);
    grants(fixture, "read");
    grants(fixture, "booking-read");
    for (const route of [
      "/api/notifications",
      "/api/notifications/unread-count",
    ]) {
      expect((await request.get(route, { headers })).status()).toBe(403);
    }
    const response = await request.post(
      `/api/reviews/${fixture.bookingId}/action`,
      {
        headers: { Authorization: `Bearer ${fixture.users.admin.token}` },
        data: { action: "approve" },
      },
    );
    expect(response.ok()).toBe(true);
    await expect.poll(() => controlEvents.length).toBe(1);
    await expect.poll(() => grants(fixture, "count")).toBe("1");
    // The notification was committed but its live payload must not reach the old socket.
    await new Promise((resolve) => setTimeout(resolve, 250));
    expect(received).toEqual([]);
    expect(bookingEvents).toEqual([]);
    grants(fixture, "restore");
    const restored = await request.get("/api/notifications", { headers });
    expect(restored.status()).toBe(200);
    expect(
      (await restored.json()).filter((n: any) => n.type === "booking.approved"),
    ).toHaveLength(1);
  } finally {
    socket?.disconnect();
    control?.disconnect();
    try {
      fixtureCommand("cleanup", JSON.stringify(fixture));
    } finally {
      grants(fixture, "cleanup");
    }
  }
});
