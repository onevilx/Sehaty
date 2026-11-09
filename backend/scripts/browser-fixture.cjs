// Disposable fixtures for the browser flow; the caller must run cleanup.
if (!['development', 'test'].includes(process.env.NODE_ENV)) throw new Error('Verification requires NODE_ENV=development or test');
const { PrismaClient } = require('@prisma/client');
const { JwtService } = require('@nestjs/jwt');
const argon2 = require('argon2');
const { randomUUID, randomBytes } = require('node:crypto');
const { DateTime } = require('luxon');
const fs = require('node:fs');
const p = new PrismaClient();
async function create() {
  const runId = randomUUID();
  const password = `T3st!${randomBytes(24).toString('base64url')}`;
  const passwordHash = await argon2.hash(password);
  const jwt = new JwtService({ secret: process.env.JWT_SECRET });
  return p.$transaction(async (tx) => {
    const users = {};
    for (const name of ['doctor', 'patient', 'receptionist', 'admin']) {
      const role = await tx.role.findUniqueOrThrow({ where: { name } });
      const user = await tx.user.create({ data: {
        email: `dev5-browser-${runId}-${name}@sehaty.test`,
        fullName: `Dev5 browser ${name}`, passwordHash,
        userRoles: { create: { roleId: role.id } },
      } });
      users[name] = { id: user.id, email: user.email, password,
        token: jwt.sign({ sub: user.id, email: user.email, roles: [name] }, { expiresIn: '15m' }) };
    }
    const clinic = await tx.clinic.findUniqueOrThrow({ where: { id: 'clinic-main' } });
    const start = DateTime.now().setZone(clinic.timezone).startOf('day').set({ hour: 9 });
    const resource = await tx.resource.create({ data: {
      clinicId: clinic.id, userId: users.doctor.id, type: 'DOCTOR', avgServiceMin: 20, name: `Dev5 browser resource ${runId}`,
    } });
    await tx.clinicMember.create({ data: { clinicId: clinic.id, userId: users.doctor.id, staffRole: 'DOCTOR' } });
    for (const [name, staffRole] of [['admin', 'ADMIN'], ['receptionist', 'RECEPTIONIST']]) {
      await tx.clinicMember.create({ data: { clinicId: clinic.id, userId: users[name].id, staffRole } });
    }
    await tx.schedule.create({ data: { resourceId: resource.id, dayOfWeek: start.weekday, startTime: '09:00', endTime: '10:00' } });
    const slot = await tx.slot.create({ data: { resourceId: resource.id, startAt: start.toJSDate(), endAt: start.plus({ minutes: 20 }).toJSDate(), status: 'BOOKED' } });
    await tx.slot.create({ data: { resourceId: resource.id, startAt: start.plus({ minutes: 20 }).toJSDate(), endAt: start.plus({ minutes: 40 }).toJSDate(), status: 'AVAILABLE' } });
    const booking = await tx.booking.create({ data: { patientId: users.patient.id, resourceId: resource.id, slotId: slot.id, type: 'consultation', status: 'APPROVED' } });
    return { runId, users, resourceId: resource.id, resourceName: resource.name, bookingId: booking.id };
  });
}
async function cleanup() {
  const fixture = JSON.parse(fs.readFileSync(0, 'utf8'));
  const userIds = Object.values(fixture.users).map((user) => user.id);
  await p.$transaction(async (tx) => {
    // All predicates are scoped to this fixture's generated IDs.
    await tx.analyticsVisit.deleteMany({ where: { bookingId: fixture.bookingId } });
    await tx.queueEntry.deleteMany({ where: { bookingId: fixture.bookingId } });
    await tx.booking.deleteMany({ where: { id: fixture.bookingId, resourceId: fixture.resourceId } });
    await tx.slot.deleteMany({ where: { resourceId: fixture.resourceId } });
    await tx.schedule.deleteMany({ where: { resourceId: fixture.resourceId } });
    await tx.resource.deleteMany({ where: { id: fixture.resourceId, userId: fixture.users.doctor.id } });
    await tx.clinicMember.deleteMany({ where: { userId: { in: userIds } } });
    await tx.user.deleteMany({ where: { id: { in: userIds }, email: { startsWith: `dev5-browser-${fixture.runId}-` } } });
  });
  console.log('Browser test fixtures removed');
}
(async () => {
  if (process.argv[2] === 'create') process.stdout.write(JSON.stringify(await create()));
  else if (process.argv[2] === 'cleanup') await cleanup();
  else throw new Error('Expected create or cleanup');
})().catch((error) => { console.error(error.message); process.exitCode = 1; }).finally(() => p.$disconnect());
