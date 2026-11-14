// Disposable Admin Overview data for browser/integration verification.
const { PrismaClient } = require('@prisma/client');
const { JwtService } = require('@nestjs/jwt');
const { DateTime } = require('luxon');
const { randomUUID, randomBytes } = require('node:crypto');
const argon2 = require('argon2');
const fs = require('node:fs');

if (!['development', 'test'].includes(process.env.NODE_ENV))
  throw new Error(
    'Overview fixtures require a development or test environment',
  );
const prisma = new PrismaClient();

async function create() {
  const runId = randomUUID();
  const password = `Overview!${randomBytes(24).toString('base64url')}`;
  const passwordHash = await argon2.hash(password);
  const jwt = new JwtService({ secret: process.env.JWT_SECRET });
  return prisma.$transaction(
    async (tx) => {
      const clinic = await tx.clinic.findUniqueOrThrow({
        where: { id: 'clinic-main' },
      });
      const today = DateTime.now().setZone(clinic.timezone).startOf('day');
      const accounts = {};
      for (const name of ['admin', 'patient']) {
        const role = await tx.role.findUniqueOrThrow({ where: { name } });
        const account = await tx.user.create({
          data: {
            email: `overview-${runId}-${name}@sehaty.test`,
            fullName: `Overview test ${name}`,
            passwordHash,
            userRoles: { create: { roleId: role.id } },
          },
        });
        accounts[name] = {
          id: account.id,
          email: account.email,
          password,
          token: jwt.sign(
            { sub: account.id, email: account.email, roles: [name] },
            { expiresIn: '30m' },
          ),
        };
      }
      await tx.clinicMember.create({
        data: {
          userId: accounts.admin.id,
          clinicId: clinic.id,
          staffRole: 'ADMIN',
        },
      });
      const definitions = [
        ['Dr Demo Youssef', 'DOCTOR', 'ONLINE'],
        ['Demo ECG Machine', 'MACHINE', 'ONLINE'],
        ['Dr Demo Amal', 'DOCTOR', 'PAUSED'],
        ['Dr Demo Abderrahmane', 'DOCTOR', 'OFFLINE'],
        ['Demo Ultrasound', 'MACHINE', 'MAINTENANCE'],
        ['Demo X-ray', 'MACHINE', 'BROKEN'],
      ];
      const resources = [];
      for (const [name, type, status] of definitions)
        resources.push(
          await tx.resource.create({
            data: {
              name: `${name} ${runId.slice(0, 8)}`,
              type,
              status,
              clinicId: clinic.id,
              avgServiceMin: 20,
            },
          }),
        );
      const daily = [18, 24, 20, 26, 22, 25, 36];
      const waits = [4, 7, 10, 13, 21, 29];
      const queuePositions = {};
      for (let dayIndex = 0; dayIndex < daily.length; dayIndex++) {
        const localDay = today.minus({ days: 6 - dayIndex });
        const slotIndexes = {};
        for (let i = 0; i < daily[dayIndex]; i++) {
          const resource = resources[i % resources.length];
          const slotIndex = slotIndexes[resource.id] ?? 0;
          slotIndexes[resource.id] = slotIndex + 1;
          const start = localDay.plus({ hours: 8, minutes: slotIndex * 20 });
          const slot = await tx.slot.create({
            data: {
              resourceId: resource.id,
              startAt: start.toJSDate(),
              endAt: start.plus({ minutes: 20 }).toJSDate(),
              status: 'BOOKED',
            },
          });
          let status =
            i % 11 === 0 ? 'CANCELLED' : i % 13 === 0 ? 'REJECTED' : 'DONE';
          let queueStatus;
          if (dayIndex === 6) {
            status =
              i < 16
                ? 'DONE'
                : i < 24
                  ? 'IN_QUEUE'
                  : i < 28
                    ? 'IN_PROGRESS'
                    : 'APPROVED';
            if (i >= 16 && i < 22) queueStatus = 'WAITING';
            if (i >= 22 && i < 24) queueStatus = 'CALLED';
            if (i >= 24 && i < 28) queueStatus = 'IN_PROGRESS';
          }
          const booking = await tx.booking.create({
            data: {
              patientId: accounts.patient.id,
              resourceId: resource.id,
              slotId: slot.id,
              type: resource.type === 'DOCTOR' ? 'consultation' : 'machine',
              status,
            },
          });
          if (queueStatus) {
            const position = (queuePositions[resource.id] ?? 0) + 1;
            queuePositions[resource.id] = position;
            await tx.queueEntry.create({
              data: {
                resourceId: resource.id,
                bookingId: booking.id,
                position,
                status: queueStatus,
                enqueuedAt: new Date(Date.now() - (waits[i - 16] ?? 5) * 60000),
              },
            });
          }
        }
      }
      for (let index = 0; index < 2; index++) {
        for (
          let slotIndex = 6;
          slotIndex < (index === 0 ? 22 : 18);
          slotIndex++
        ) {
          const start = today.plus({ hours: 8, minutes: slotIndex * 20 });
          await tx.slot.create({
            data: {
              resourceId: resources[index].id,
              startAt: start.toJSDate(),
              endAt: start.plus({ minutes: 20 }).toJSDate(),
              status: 'AVAILABLE',
            },
          });
        }
      }
      return {
        runId,
        accounts,
        resources,
        today: today.toISODate(),
        from: today.minus({ days: 6 }).toISODate(),
        totalBookings: 171,
      };
    },
    { timeout: 30000 },
  );
}

async function cleanup(fixture) {
  const resourceIds = fixture.resources.map((item) => item.id);
  const userIds = Object.values(fixture.accounts).map((item) => item.id);
  await prisma.$transaction(async (tx) => {
    await tx.analyticsVisit.deleteMany({
      where: { resourceId: { in: resourceIds } },
    });
    await tx.queueEntry.deleteMany({
      where: { resourceId: { in: resourceIds } },
    });
    await tx.booking.deleteMany({ where: { resourceId: { in: resourceIds } } });
    await tx.slot.deleteMany({ where: { resourceId: { in: resourceIds } } });
    await tx.resource.deleteMany({ where: { id: { in: resourceIds } } });
    await tx.user.deleteMany({ where: { id: { in: userIds } } });
  });
  return { cleaned: true };
}

(async () => {
  try {
    const result =
      process.argv[2] === 'cleanup'
        ? await cleanup(JSON.parse(fs.readFileSync(0, 'utf8')))
        : await create();
    process.stdout.write(JSON.stringify(result));
  } finally {
    await prisma.$disconnect();
  }
})().catch(() => {
  console.error('Admin Overview fixture failed');
  process.exitCode = 1;
});
