import { expect, test } from "@playwright/test";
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
function ids(fixture: any, cleanup = false) {
  const value = execFileSync(
    "docker",
    [
      "compose",
      "exec",
      "-T",
      "backend",
      "node",
      "-",
      fixture.users.receptionist.id,
      fixture.users.admin.id,
      `dev5-staff-check-${fixture.runId}`,
      cleanup ? "cleanup" : "prepare",
    ],
    {
      cwd: root,
      encoding: "utf8",
      input: `
    const { PrismaClient } = require('@prisma/client'); const db = new PrismaClient();
    (async () => {
      if (process.argv[5] === 'cleanup') { await db.role.deleteMany({ where: { name: process.argv[4] } }); return; }
      const permissions = await db.permission.findMany({ where: { OR: [{ action: 'update', resource: 'user' }, { action: 'update', resource: 'role' }] }, select: { id: true } });
      if (permissions.length !== 2) throw new Error('Expected configured admin mutation permissions');
      const role = await db.role.create({ data: { name: process.argv[4], rolePermissions: { create: permissions.map(({ id }) => ({ permissionId: id })) } } });
      await db.userRole.create({ data: { userId: process.argv[3], roleId: role.id } });
      console.log(JSON.stringify({
        patientRole: (await db.role.findUniqueOrThrow({ where: { name: 'patient' } })).id,
        receptionRole: (await db.role.findUniqueOrThrow({ where: { name: 'receptionist' } })).id,
        membership: (await db.clinicMember.findFirstOrThrow({ where: { userId: process.argv[2] } })).id,
      }));
    })().finally(() => db.$disconnect()).catch(error => { console.error(error); process.exitCode = 1; });
  `,
    },
  );
  return cleanup ? undefined : JSON.parse(value);
}

function next(socket: Socket, name: string) {
  return new Promise<any>((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, done);
      reject(new Error(`Missing socket event: ${name}`));
    }, 5000);
    const done = (value: unknown) => {
      clearTimeout(timer);
      resolve(value);
    };
    socket.once(name, done);
  });
}
async function connect(token: string) {
  const socket = io("https://localhost", {
    autoConnect: false,
    auth: { token },
    rejectUnauthorized: false,
    forceNew: true,
    transports: ["websocket"],
  });
  const ready = next(socket, "connect");
  socket.connect();
  await ready;
  return socket;
}

for (const loss of ["role", "membership"] as const) {
  test(`an evicted ${loss} cannot recover private room or booking access with the old JWT`, async ({
    request,
  }) => {
    const fixture = JSON.parse(fixtureCommand("create-review"));
    const sockets: Socket[] = [];
    try {
      const references = ids(fixture);
      const staff = await connect(fixture.users.receptionist.token);
      const control = await connect(fixture.users.admin.token);
      sockets.push(staff, control);
      const snapshot = next(staff, "queue-snapshot");
      staff.emit("join-queue", { resourceId: fixture.resourceId });
      expect((await snapshot).resource.id).toBe(fixture.resourceId);
      const headers = { Authorization: `Bearer ${fixture.users.admin.token}` };
      const revoked = next(staff, "disconnect");
      if (loss === "role") {
        expect(
          (
            await request.patch(
              `/api/admin/users/${fixture.users.receptionist.id}/roles`,
              { headers, data: { role_ids: [references.patientRole] } },
            )
          ).status(),
        ).toBe(200);
      } else {
        expect(
          (
            await request.delete(
              `/api/clinic/members/${references.membership}`,
              { headers },
            )
          ).ok(),
        ).toBe(true);
        // Keep a staff application role without membership to test both conditions independently.
        expect(
          (
            await request.patch(
              `/api/admin/users/${fixture.users.receptionist.id}/roles`,
              { headers, data: { role_ids: [references.receptionRole] } },
            )
          ).status(),
        ).toBe(200);
      }
      expect(await revoked).toBe("io server disconnect");
      if (loss === "role") {
        const targetHeaders = {
          Authorization: `Bearer ${fixture.users.receptionist.token}`,
        };
        const affectedNotices = async () => {
          const response = await request.get("/api/notifications", {
            headers: targetHeaders,
          });
          expect(response.ok()).toBe(true);
          return (await response.json()).filter(
            (notice: any) =>
              notice.type === "action.completed" &&
              notice.payload.entity === "userRoles",
          );
        };
        const notices = await affectedNotices();
        expect(notices).toHaveLength(1);
        expect(notices[0].payload).toEqual({
          entity: "userRoles",
          action: "updated",
        });
        expect(
          (
            await request.patch(
              `/api/admin/users/${fixture.users.receptionist.id}/roles`,
              {
                headers,
                data: { role_ids: [references.patientRole] },
              },
            )
          ).status(),
        ).toBe(200);
        expect(await affectedNotices()).toEqual(notices);
      }
      const reconnected = next(staff, "connect");
      staff.connect();
      await reconnected;
      const rejected = next(staff, "exception");
      let snapshots = 0;
      staff.on("queue-snapshot", () => snapshots++);
      staff.emit("join-queue", { resourceId: fixture.resourceId });
      await rejected;
      expect(snapshots).toBe(0);
      expect(
        (
          await request.get(`/api/booking/${fixture.bookingId}/staff`, {
            headers: {
              Authorization: `Bearer ${fixture.users.receptionist.token}`,
            },
          })
        ).ok(),
      ).toBe(false);
      const leaked: unknown[] = [];
      staff.on("booking.updated", (value) => leaked.push(value));
      staff.on("booking-updated", (value) => leaked.push(value));
      const update = next(control, "booking.updated");
      expect(
        (
          await request.post(`/api/reviews/${fixture.bookingId}/action`, {
            headers,
            data: { action: "approve" },
          })
        ).ok(),
      ).toBe(true);
      expect(await update).toEqual({
        bookingId: fixture.bookingId,
        resourceId: fixture.resourceId,
        status: "APPROVED",
      });
      await new Promise((resolve) => setTimeout(resolve, 200));
      expect(leaked).toEqual([]);
    } finally {
      sockets.forEach((socket) => socket.disconnect());
      try {
        fixtureCommand("cleanup", JSON.stringify(fixture));
      } finally {
        ids(fixture, true);
      }
    }
  });
}

test("concurrent first chat messages share one open session and arrive once", async () => {
  const fixture = JSON.parse(fixtureCommand("create"));
  const sockets: Socket[] = [];
  try {
    const patient = await connect(fixture.users.patient.token);
    const reception = await connect(fixture.users.receptionist.token);
    sockets.push(patient, reception);
    for (const socket of sockets) {
      const history = next(socket, "chat-history");
      socket.emit("join-chat", { bookingId: fixture.bookingId });
      expect((await history).messages).toEqual([]);
    }
    const received: { id: string }[] = [];
    patient.on("chat-message", (message) => received.push(message));
    const messages = await Promise.all(
      sockets.map((socket, index) =>
        socket.timeout(5000).emitWithAck("send-chat-message", {
          bookingId: fixture.bookingId,
          text: `Disposable concurrent message ${index}`,
          kind: "text",
        }),
      ),
    );
    expect(new Set(messages.map((message) => message.id)).size).toBe(2);
    expect(new Set(messages.map((message) => message.sessionId)).size).toBe(1);
    await expect.poll(() => received.length).toBe(2);
    const counts = JSON.parse(
      execFileSync(
        "docker",
        ["compose", "exec", "-T", "backend", "node", "-", fixture.bookingId],
        {
          cwd: root,
          encoding: "utf8",
          input: `
      const { PrismaClient } = require('@prisma/client'); const db = new PrismaClient();
      (async () => console.log(JSON.stringify({
        sessions: await db.chatSession.count({ where: { bookingId: process.argv[2], status: 'OPEN' } }),
        messages: await db.chatMessage.count({ where: { session: { bookingId: process.argv[2] } } }),
      })))().finally(() => db.$disconnect());
    `,
        },
      ),
    );
    expect(counts).toEqual({ sessions: 1, messages: 2 });
  } finally {
    sockets.forEach((socket) => socket.disconnect());
    fixtureCommand("cleanup", JSON.stringify(fixture));
  }
});
