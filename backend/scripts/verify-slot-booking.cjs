// Run only inside an isolated backend container with a disposable database.
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Test } = require('@nestjs/testing');
const { ValidationPipe } = require('@nestjs/common');
const { JwtService } = require('@nestjs/jwt');
const { DateTime } = require('luxon');
const { AppModule } = require('../dist/src/app.module');
const { PrismaService } = require('../dist/src/prisma/prisma.service');
const {
  AvatarStorageService,
} = require('../dist/src/storage/avatar-storage.service');

if (
  process.env.NODE_ENV !== 'test' ||
  !process.env.SLOTS_TEST_DATABASE_URL ||
  process.env.DATABASE_URL !== process.env.SLOTS_TEST_DATABASE_URL
) {
  throw new Error(
    'Point DATABASE_URL and SLOTS_TEST_DATABASE_URL at a disposable database with NODE_ENV=test',
  );
}

async function verify() {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AvatarStorageService)
    .useValue({})
    .compile();
  const app = module.createNestApplication({ logger: false });
  const prisma = app.get(PrismaService),
    jwt = app.get(JwtService);
  const runId = randomUUID(),
    users = [];
  let resourceId;
  const functionName = 'slot_verify_' + runId.replaceAll('-', '');
  const dropFault = async () => {
    await prisma.$executeRawUnsafe(
      `DROP TRIGGER IF EXISTS "${functionName}" ON bookings`,
    );
    await prisma.$executeRawUnsafe(
      `DROP FUNCTION IF EXISTS "${functionName}"()`,
    );
  };
  try {
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    const base = await app.getUrl(); // Internal container HTTP; external audit traffic uses nginx HTTPS.
    const tokenFor = (user, roles) =>
      jwt.sign({ sub: user.id, email: user.email, roles });
    async function api(token, method, path, body) {
      const multipart = body instanceof FormData;
      const response = await fetch(base + path, {
        method,
        headers: {
          Authorization: 'Bearer ' + token,
          ...(!multipart && body !== undefined
            ? { 'Content-Type': 'application/json' }
            : {}),
        },
        ...(body !== undefined
          ? { body: multipart ? body : JSON.stringify(body) }
          : {}),
      });
      return {
        status: response.status,
        body: await response.json().catch(() => null),
      };
    }
    const clinic = await prisma.clinic.findUniqueOrThrow({
      where: { id: 'clinic-main' },
    });
    const admin = await prisma.user.findFirstOrThrow({
      where: {
        userRoles: { some: { role: { name: 'admin' } } },
        clinicMemberships: {
          some: { clinicId: clinic.id, staffRole: 'ADMIN' },
        },
      },
    });
    const adminToken = tokenFor(admin, ['admin']);
    const patientRole = await prisma.role.findUniqueOrThrow({
      where: { name: 'patient' },
    });
    for (const label of ['a', 'b']) {
      const user = await prisma.user.create({
        data: {
          email: `slot-${runId}-${label}@verification.test`,
          fullName: 'Slot verification ' + label,
          userRoles: { create: { roleId: patientRole.id } },
        },
      });
      users.push({ ...user, token: tokenFor(user, ['patient']) });
    }
    const [a, b] = users;
    const resource = await prisma.resource.create({
      data: {
        clinicId: clinic.id,
        name: 'Slot verification ' + runId,
        type: 'MACHINE',
        avgServiceMin: 20,
      },
    });
    resourceId = resource.id;
    const day = DateTime.now()
      .setZone(clinic.timezone)
      .plus({ days: 7 })
      .startOf('day');
    await prisma.schedule.create({
      data: {
        resourceId,
        dayOfWeek: day.weekday,
        startTime: '09:00',
        endTime: '10:00',
      },
    });
    assert.equal(
      (
        await api(
          adminToken,
          'POST',
          `/resources/${resourceId}/slots/generate`,
          { weekStart: day.startOf('week').toISODate() },
        )
      ).status,
      201,
    );
    const slots = await prisma.slot.findMany({
      where: { resourceId },
      orderBy: { startAt: 'asc' },
    });
    assert.equal(slots.length, 3);
    const slotId = slots[0].id;
    const races = await Promise.all(
      [a, b].map((user) => api(user.token, 'POST', `/slots/${slotId}/hold`)),
    );
    assert.deepEqual(races.map((x) => x.status).sort(), [201, 409]);
    const winnerIndex = races.findIndex((x) => x.status === 201);
    const owner = users[winnerIndex],
      other = users[1 - winnerIndex],
      held = races[winnerIndex].body;
    const beforeLegacy = await prisma.notification.count({
      where: { userId: owner.id },
    });
    assert.equal(
      (
        await api(owner.token, 'POST', `/slots/${slotId}/book`, {
          holdToken: held.holdToken,
        })
      ).status,
      404,
    );
    assert.equal(
      (await prisma.slot.findUniqueOrThrow({ where: { id: slotId } })).status,
      'HELD',
    );
    assert.equal(await prisma.booking.count({ where: { slotId } }), 0);
    assert.equal(
      await prisma.notification.count({ where: { userId: owner.id } }),
      beforeLegacy,
    );
    console.log(
      'PASS competing holds have one winner; retired slot-only endpoint returns404 without mutation or success notice',
    );
    assert.equal(
      (
        await api(other.token, 'POST', `/slots/${slotId}/release`, {
          holdToken: held.holdToken,
        })
      ).status,
      403,
    );
    const attach = await api(owner.token, 'POST', '/booking/from-hold', {
      slotId,
      holdToken: held.holdToken,
    });
    assert.equal(attach.status, 201);
    const bookingId = attach.body.booking.id;
    assert.equal(
      (
        await api(other.token, 'POST', `/booking/${bookingId}/submit`, {
          slotId,
          holdToken: held.holdToken,
        })
      ).status,
      404,
    );
    assert.equal(
      (
        await api(owner.token, 'POST', `/booking/${bookingId}/submit`, {
          slotId,
          holdToken: held.holdToken,
        })
      ).status,
      400,
    );
    assert.equal(
      (await prisma.slot.findUniqueOrThrow({ where: { id: slotId } })).status,
      'HELD',
    );
    console.log(
      'PASS ownership and document requirements block submission without consuming the hold',
    );
    const image = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=',
      'base64',
    );
    for (const docType of ['ID', 'REFERRAL']) {
      const form = new FormData();
      form.set('docType', docType);
      form.set(
        'file',
        new Blob([image], { type: 'image/png' }),
        'verification.png',
      );
      assert.equal(
        (
          await api(
            owner.token,
            'POST',
            `/booking/${bookingId}/documents`,
            form,
          )
        ).status,
        201,
      );
    }
    assert.match(bookingId, /^[0-9a-f-]{36}$/);
    await prisma.$executeRawUnsafe(
      `CREATE FUNCTION "${functionName}"() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN IF NEW.id = '${bookingId}' AND NEW.status = 'SUBMITTED' THEN RAISE EXCEPTION 'forced verification rollback'; END IF; RETURN NEW; END; $$`,
    );
    await prisma.$executeRawUnsafe(
      `CREATE TRIGGER "${functionName}" BEFORE UPDATE ON bookings FOR EACH ROW EXECUTE FUNCTION "${functionName}"()`,
    );
    try {
      const notices = await prisma.notification.count({
        where: { userId: owner.id },
      });
      assert.equal(
        (
          await api(owner.token, 'POST', `/booking/${bookingId}/submit`, {
            slotId,
            holdToken: held.holdToken,
          })
        ).status,
        500,
      );
      const slot = await prisma.slot.findUniqueOrThrow({
        where: { id: slotId },
      });
      const booking = await prisma.booking.findUniqueOrThrow({
        where: { id: bookingId },
      });
      assert.equal(slot.status, 'HELD');
      assert.equal(slot.holdToken, held.holdToken);
      assert.equal(booking.status, 'DRAFT');
      assert.equal(booking.slotId, null);
      assert.equal(
        await prisma.notification.count({ where: { userId: owner.id } }),
        notices,
      );
      console.log(
        'PASS injected booking-write failure rolls back slot confirmation and emits no success notice',
      );
    } finally {
      await dropFault();
    }
    const submits = await Promise.all(
      [1, 2].map(() =>
        api(owner.token, 'POST', `/booking/${bookingId}/submit`, {
          slotId,
          holdToken: held.holdToken,
        }),
      ),
    );
    assert(submits.some((x) => x.status === 200));
    assert(submits.every((x) => [200, 409].includes(x.status)));
    const confirmed = await prisma.booking.findUniqueOrThrow({
      where: { id: bookingId },
    });
    assert.equal(confirmed.status, 'SUBMITTED');
    assert.equal(confirmed.slotId, slotId);
    assert.equal(
      (await prisma.slot.findUniqueOrThrow({ where: { id: slotId } })).status,
      'BOOKED',
    );
    assert.equal(
      await prisma.booking.count({
        where: { slotId, status: { notIn: ['CANCELLED', 'REJECTED'] } },
      }),
      1,
    );
    assert.equal(
      await prisma.slot.count({
        where: { resourceId, status: 'BOOKED', bookings: { none: {} } },
      }),
      0,
    );
    console.log(
      'PASS concurrent supported submissions persist one valid booking and zero orphan BOOKED slots',
    );
    assert.equal(
      (
        await api(owner.token, 'POST', `/booking/${bookingId}/cancel`, {
          expectedStatus: 'SUBMITTED',
        })
      ).status,
      200,
    );
    assert.equal(
      (await prisma.slot.findUniqueOrThrow({ where: { id: slotId } })).status,
      'AVAILABLE',
    );
    console.log(
      'PASS cancellation restores the slot through the existing booking lifecycle',
    );
    const expirySlotId = slots[1].id;
    assert.equal(
      (await api(a.token, 'POST', `/slots/${expirySlotId}/hold`)).status,
      201,
    );
    await prisma.slot.update({
      where: { id: expirySlotId },
      data: { holdExpiresAt: new Date(Date.now() - 1000) },
    });
    const recovered = await api(b.token, 'POST', `/slots/${expirySlotId}/hold`);
    assert.equal(recovered.status, 201);
    assert.equal(
      (
        await api(b.token, 'POST', `/slots/${expirySlotId}/release`, {
          holdToken: recovered.body.holdToken,
        })
      ).status,
      201,
    );
    console.log('PASS expired hold recovery and release remain functional');
  } finally {
    await dropFault();
    if (resourceId) {
      const bookings = await prisma.booking.findMany({
        where: { resourceId },
        include: { documents: { select: { fileUrl: true } } },
      });
      const storage = app.get('STORAGE_ADAPTER');
      for (const booking of bookings)
        for (const doc of booking.documents) await storage.delete(doc.fileUrl);
      for (const booking of bookings)
        await prisma.notification.deleteMany({
          where: { payload: { path: ['bookingId'], equals: booking.id } },
        });
      await prisma.analyticsVisit.deleteMany({ where: { resourceId } });
      await prisma.booking.deleteMany({ where: { resourceId } });
      await prisma.slot.deleteMany({ where: { resourceId } });
      await prisma.schedule.deleteMany({ where: { resourceId } });
      await prisma.resource.delete({ where: { id: resourceId } });
    }
    await prisma.user.deleteMany({
      where: { id: { in: users.map((x) => x.id) } },
    });
    await app.close();
  }
  console.log('PASS scoped disposable verification fixtures removed');
}
verify().catch((error) => {
  console.error(error.message);
  process.exitCode = 1;
});
