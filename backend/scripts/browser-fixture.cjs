// Disposable fixtures for the browser flow; the caller must run cleanup.
if (!['development', 'test'].includes(process.env.NODE_ENV))
  throw new Error('Verification requires NODE_ENV=development or test');
const { PrismaClient } = require('@prisma/client');
const { JwtService } = require('@nestjs/jwt');
const argon2 = require('argon2');
const { randomUUID, randomBytes } = require('node:crypto');
const { DateTime } = require('luxon');
const fs = require('node:fs');
const { ConfigService } = require('@nestjs/config');
const {
  MinioStorageAdapter,
} = require('../dist/src/documents/storage/minio-storage.adapter');
const storage = new MinioStorageAdapter(new ConfigService());
const p = new PrismaClient();
async function create(review = false, cancellation = false) {
  const runId = randomUUID();
  const password = `T3st!${randomBytes(24).toString('base64url')}`;
  const passwordHash = await argon2.hash(password);
  const jwt = new JwtService({ secret: process.env.JWT_SECRET });
  const objectKey = `dev5-browser/${runId}/results.pdf`;
  // Include a real cross-reference table so PDF.js need not repair the fixture.
  const objects = [
    '<< /Type /Catalog /Pages 2 0 R >>',
    '<< /Type /Pages /Kids [3 0 R] /Count 1 >>',
    '<< /Type /Page /Parent 2 0 R /MediaBox [0 0 200 200] >>',
  ];
  let pdfText = '%PDF-1.4\n';
  const offsets = objects.map((body, index) => {
    const offset = Buffer.byteLength(pdfText);
    pdfText += `${index + 1} 0 obj\n${body}\nendobj\n`;
    return offset;
  });
  const xrefOffset = Buffer.byteLength(pdfText);
  pdfText += `xref\n0 4\n0000000000 65535 f \n`;
  for (const offset of offsets)
    pdfText += `${String(offset).padStart(10, '0')} 00000 n \n`;
  pdfText += `trailer\n<< /Size 4 /Root 1 0 R >>\nstartxref\n${xrefOffset}\n%%EOF\n`;
  const pdf = Buffer.from(pdfText);
  await storage.upload(objectKey, pdf, 'application/pdf');
  try {
    return await p.$transaction(async (tx) => {
      const users = {};
      for (const name of [
        'doctor',
        'patient',
        'receptionist',
        'admin',
        ...(review || cancellation ? ['outsider'] : []),
      ]) {
        const roleName = name === 'outsider' ? 'admin' : name;
        const role = await tx.role.findUniqueOrThrow({
          where: { name: roleName },
        });
        const user = await tx.user.create({
          data: {
            email: `dev5-browser-${runId}-${name}@sehaty.test`,
            fullName: `Dev5 browser ${name}`,
            passwordHash,
            userRoles: { create: { roleId: role.id } },
          },
        });
        users[name] = {
          id: user.id,
          email: user.email,
          password,
          token: jwt.sign(
            { sub: user.id, email: user.email, roles: [roleName] },
            { expiresIn: '15m' },
          ),
        };
      }
      const clinic = await tx.clinic.findUniqueOrThrow({
        where: { id: 'clinic-main' },
      });
      const start = DateTime.now()
        .setZone(clinic.timezone)
        .plus({ days: cancellation ? 1 : 0 })
        .startOf('day')
        .set({ hour: 9 });
      const resource = await tx.resource.create({
        data: {
          clinicId: clinic.id,
          userId: users.doctor.id,
          type: 'DOCTOR',
          avgServiceMin: 20,
          name: `Dev5 browser resource ${runId}`,
        },
      });
      await tx.clinicMember.create({
        data: {
          clinicId: clinic.id,
          userId: users.doctor.id,
          staffRole: 'DOCTOR',
        },
      });
      for (const [name, staffRole] of [
        ['admin', 'ADMIN'],
        ['receptionist', 'RECEPTIONIST'],
      ]) {
        await tx.clinicMember.create({
          data: { clinicId: clinic.id, userId: users[name].id, staffRole },
        });
      }
      await tx.schedule.create({
        data: {
          resourceId: resource.id,
          dayOfWeek: start.weekday,
          startTime: '09:00',
          endTime: '10:00',
        },
      });
      const slot = await tx.slot.create({
        data: {
          resourceId: resource.id,
          startAt: start.toJSDate(),
          endAt: start.plus({ minutes: 20 }).toJSDate(),
          status: 'BOOKED',
        },
      });
      await tx.slot.create({
        data: {
          resourceId: resource.id,
          startAt: start.plus({ minutes: 20 }).toJSDate(),
          endAt: start.plus({ minutes: 40 }).toJSDate(),
          status: 'AVAILABLE',
        },
      });
      const booking = await tx.booking.create({
        data: {
          patientId: users.patient.id,
          resourceId: resource.id,
          slotId: slot.id,
          type: 'consultation',
          reason: 'Recurring headaches\nFollow-up requested',
          status: review ? 'IN_REVIEW' : 'APPROVED',
        },
      });
      const document = await tx.document.create({
        data: {
          bookingId: booking.id,
          fileName: 'Browser results.pdf',
          fileUrl: objectKey,
          mimeType: 'application/pdf',
          docType: 'RESULTS',
          status: 'APPROVED',
        },
      });
      if (review)
        await tx.notification.create({
          data: {
            userId: users.admin.id,
            type: 'booking.submitted',
            payload: { bookingId: booking.id },
          },
        });
      return {
        runId,
        users,
        resourceId: resource.id,
        resourceName: resource.name,
        bookingId: booking.id,
        documentId: document.id,
        reason: booking.reason,
        scheduledAt: slot.startAt.toISOString(),
        clinic: { name: clinic.name, timezone: clinic.timezone },
      };
    });
  } catch (error) {
    await storage.delete(objectKey);
    throw error;
  }
}
async function cleanup() {
  const fixture = JSON.parse(fs.readFileSync(0, 'utf8'));
  const userIds = Object.values(fixture.users).map((user) => user.id);
  if (!/^[0-9a-f-]{36}$/.test(fixture.runId))
    throw new Error('Invalid fixture ID');
  const booking = await p.booking.findFirst({
    where: {
      id: fixture.bookingId,
      resourceId: fixture.resourceId,
      patientId: fixture.users.patient.id,
    },
    select: { documents: { select: { fileUrl: true } } },
  });
  const keys = new Set([
    `dev5-browser/${fixture.runId}/results.pdf`,
    ...(booking?.documents.map(({ fileUrl }) => fileUrl) ?? []),
  ]);
  for (const key of keys) await storage.delete(key);
  await p.$transaction(async (tx) => {
    // All predicates are scoped to this fixture's generated IDs.
    // Domain events may notify existing clinic reviewers too; remove only notices
    // referencing this generated booking, never another user's unrelated alerts.
    await tx.notification.deleteMany({
      where: { payload: { path: ['bookingId'], equals: fixture.bookingId } },
    });
    await tx.analyticsVisit.deleteMany({
      where: { bookingId: fixture.bookingId },
    });
    await tx.queueEntry.deleteMany({ where: { bookingId: fixture.bookingId } });
    await tx.booking.deleteMany({
      where: { id: fixture.bookingId, resourceId: fixture.resourceId },
    });
    await tx.slot.deleteMany({ where: { resourceId: fixture.resourceId } });
    await tx.schedule.deleteMany({ where: { resourceId: fixture.resourceId } });
    await tx.resource.deleteMany({
      where: { id: fixture.resourceId, userId: fixture.users.doctor.id },
    });
    await tx.clinicMember.deleteMany({ where: { userId: { in: userIds } } });
    await tx.user.deleteMany({
      where: {
        id: { in: userIds },
        email: { startsWith: `dev5-browser-${fixture.runId}-` },
      },
    });
  });
  console.log('Browser test fixtures removed');
}
(async () => {
  if (process.argv[2] === 'create')
    process.stdout.write(JSON.stringify(await create()));
  else if (process.argv[2] === 'create-review')
    process.stdout.write(JSON.stringify(await create(true)));
  else if (process.argv[2] === 'create-cancellation')
    process.stdout.write(JSON.stringify(await create(false, true)));
  else if (process.argv[2] === 'cleanup') await cleanup();
  else throw new Error('Expected create or cleanup');
})()
  .catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  })
  .finally(() => p.$disconnect());
