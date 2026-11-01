import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import request from 'supertest';
import { BookingModule } from '../src/booking/booking.module';
import { BookingHoldsService } from '../src/booking/booking-holds.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { SlotsService } from '../src/slots/slots.service';

if (
  !process.env.DATABASE_URL ||
  new URL(process.env.DATABASE_URL).pathname !== '/sihaty_test'
) {
  throw new Error(
    'Booking hold tests require the dedicated sihaty_test database',
  );
}

describe('M3 booking hold integration (real PostgreSQL)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let slots: SlotsService;
  let holds: BookingHoldsService;
  const patientId = randomUUID();
  const otherPatientId = randomUUID();
  const clinicId = randomUUID();
  const resourceId = randomUUID();
  const bookingIds = new Set<string>();
  const tomorrow = DateTime.utc().plus({ days: 1 }).startOf('day');
  let slotNumber = 0;
  let token: string;
  let otherToken: string;
  let staffToken: string;

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [
        ConfigModule.forRoot({
          isGlobal: true,
          ignoreEnvFile: true,
          load: [() => ({ JWT_SECRET: 'm3-isolated-test-secret' })],
        }),
        BookingModule,
      ],
    }).compile();
    app = module.createNestApplication();
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
    db = app.get(PrismaService);
    slots = app.get(SlotsService);
    holds = app.get(BookingHoldsService);
    const jwt = app.get(JwtService);
    const sign = (sub: string, roles = ['patient']) =>
      jwt.sign({ sub, email: `${sub}@m3.test`, roles });
    token = sign(patientId);
    otherToken = sign(otherPatientId);
    staffToken = sign(randomUUID(), ['admin']);
    await db.clinic.create({
      data: { id: clinicId, name: 'M3 isolated test clinic', timezone: 'UTC' },
    });
    await db.resource.create({
      data: {
        id: resourceId,
        clinicId,
        type: 'DOCTOR',
        name: 'M3 test resource',
        avgServiceMin: 30,
        schedules: {
          create: {
            dayOfWeek: tomorrow.weekday,
            startTime: '00:00',
            endTime: '23:30',
          },
        },
      },
    });
  });

  afterAll(async () => {
    if (db) {
      const created = await db.booking.findMany({
        where: { patientId: { in: [patientId, otherPatientId] } },
        select: { id: true },
      });
      created.forEach((b) => bookingIds.add(b.id));
      await db.booking.deleteMany({ where: { id: { in: [...bookingIds] } } });
      await db.clinic.deleteMany({ where: { id: clinicId } });
    }
    if (app) await app.close();
  });

  async function held(
    user: string = patientId,
    selectedResourceId: string = resourceId,
  ) {
    const startAt = tomorrow
      .plus({ hours: 1, minutes: slotNumber++ * 30 })
      .toJSDate();
    const slot = await db.slot.create({
      data: {
        resourceId: selectedResourceId,
        startAt,
        endAt: new Date(startAt.getTime() + 1800000),
      },
    });
    // Real Dev2 schedule-validated hold, not a fabricated token.
    const hold = await slots.hold(slot.id, user);
    return { slotId: slot.id, holdToken: hold.holdToken };
  }

  async function draft() {
    const b = await db.booking.create({
      data: { patientId, resourceId, type: 'consultation' },
    });
    bookingIds.add(b.id);
    return b;
  }

  async function start(dto: { slotId: string; holdToken: string }) {
    const response = await request(app.getHttpServer())
      .post('/booking/from-hold')
      .auth(token, { type: 'bearer' })
      .send(dto)
      .expect(201);
    bookingIds.add(response.body.booking.id);
    return response.body;
  }

  it('creates an owned draft after real Dev2 hold; derives type; stores only a token hash', async () => {
    const dto = await held();
    const body = await start(dto);
    expect(body.booking).toMatchObject({
      patientId,
      resourceId,
      type: 'consultation',
      status: 'DRAFT',
      slotId: null,
    });
    expect(body.hold).toMatchObject({ slotId: dto.slotId, status: 'ACTIVE' });
    expect(JSON.stringify(body)).not.toContain(dto.holdToken);
    expect(JSON.stringify(body)).not.toContain('tokenHash');
    const binding = await db.bookingHold.findUniqueOrThrow({
      where: { bookingId: body.booking.id },
    });
    expect(binding.tokenHash).toMatch(/^[a-f0-9]{64}$/);
    expect(binding.tokenHash).not.toBe(dto.holdToken);
    await request(app.getHttpServer())
      .get(`/booking/${body.booking.id}/hold`)
      .auth(token, { type: 'bearer' })
      .expect(200)
      .expect((r) => expect(r.body.status).toBe('ACTIVE'));
  });

  it('replays creation for the same hold without creating another draft', async () => {
    const dto = await held();
    const first = await start(dto);
    const again = await start(dto);
    expect(again.booking.id).toBe(first.booking.id);
    expect(await db.bookingHold.count({ where: { slotId: dto.slotId } })).toBe(
      1,
    );
  });

  it('derives machine booking type from the held resource without trusting a client type', async () => {
    const machine = await db.resource.create({
      data: {
        clinicId,
        type: 'MACHINE',
        name: 'M3 test machine',
        avgServiceMin: 30,
        schedules: {
          create: {
            dayOfWeek: tomorrow.weekday,
            startTime: '00:00',
            endTime: '23:30',
          },
        },
      },
    });
    const body = await start(await held(patientId, machine.id));
    expect(body.booking).toMatchObject({
      resourceId: machine.id,
      type: 'machine',
      slotId: null,
    });
  });

  it('denies missing authentication, non-patient roles and malformed/extra fields', async () => {
    const dto = await held();
    await request(app.getHttpServer())
      .post('/booking/from-hold')
      .send(dto)
      .expect(401);
    await request(app.getHttpServer())
      .post('/booking/from-hold')
      .auth(staffToken, { type: 'bearer' })
      .send(dto)
      .expect(403);
    for (const body of [
      { ...dto, holdToken: 'bad' },
      { ...dto, patientId },
      { ...dto, slotId: '' },
    ]) {
      await request(app.getHttpServer())
        .post('/booking/from-hold')
        .auth(token, { type: 'bearer' })
        .send(body)
        .expect(400);
    }
  });

  it('denies a different owner or wrong token without creating a draft', async () => {
    const dto = await held(otherPatientId);
    const before = await db.booking.count({ where: { patientId } });
    await request(app.getHttpServer())
      .post('/booking/from-hold')
      .auth(token, { type: 'bearer' })
      .send(dto)
      .expect(409);
    await request(app.getHttpServer())
      .post('/booking/from-hold')
      .auth(otherToken, { type: 'bearer' })
      .send({ ...dto, holdToken: '0'.repeat(64) })
      .expect(409);
    expect(await db.booking.count({ where: { patientId } })).toBe(before);
  });

  it('conceals another patient draft and its hold state', async () => {
    const body = await start(await held());
    await request(app.getHttpServer())
      .get(`/booking/${body.booking.id}/hold`)
      .auth(otherToken, { type: 'bearer' })
      .expect(404);
    await request(app.getHttpServer())
      .post(`/booking/${body.booking.id}/hold`)
      .auth(otherToken, { type: 'bearer' })
      .send(await held(otherPatientId))
      .expect(404);
  });

  it('does not let a second draft take an already associated live hold', async () => {
    const dto = await held();
    await start(dto);
    const other = await draft();
    await expect(holds.attach(patientId, dto, other.id)).rejects.toMatchObject({
      status: 409,
    });
  });

  it('reports NONE for an unbound owned legacy draft', async () => {
    const b = await draft();
    expect(await holds.getForPatient(b.id, patientId)).toMatchObject({
      bookingId: b.id,
      status: 'NONE',
    });
  });

  it('retains document metadata and the same draft through expiry and reacquisition', async () => {
    const dto = await held();
    const body = await start(dto);
    const document = await db.document.create({
      data: {
        bookingId: body.booking.id,
        docType: 'ID',
        fileUrl: 'test-metadata-only',
        fileName: 'dummy.pdf',
        mimeType: 'application/pdf',
      },
    });
    const past = new Date(Date.now() - 1000);
    await db.slot.update({
      where: { id: dto.slotId },
      data: { holdExpiresAt: past },
    });
    await db.bookingHold.update({
      where: { bookingId: body.booking.id },
      data: { expiresAt: past },
    });
    expect(await holds.getForPatient(body.booking.id, patientId)).toMatchObject(
      { status: 'EXPIRED' },
    );
    await expect(
      holds.attach(patientId, dto, body.booking.id),
    ).rejects.toMatchObject({ status: 409 });
    const next = await slots.hold(dto.slotId, patientId);
    const resumed = await holds.attach(
      patientId,
      { slotId: dto.slotId, holdToken: next.holdToken },
      body.booking.id,
    );
    expect(resumed.booking.id).toBe(body.booking.id);
    expect(resumed.booking.slotId).toBeNull();
    expect(
      await db.document.findUnique({ where: { id: document.id } }),
    ).not.toBeNull();
  });

  it('requires release before replacing an active hold, then permits reselection', async () => {
    const first = await held();
    const body = await start(first);
    const next = await held();
    await expect(
      holds.attach(patientId, next, body.booking.id),
    ).rejects.toMatchObject({ status: 409 });
    await slots.release(first.slotId, patientId, first.holdToken);
    expect(await holds.getForPatient(body.booking.id, patientId)).toMatchObject(
      { status: 'INACTIVE' },
    );
    const changed = await holds.attach(patientId, next, body.booking.id);
    expect(changed.hold.slotId).toBe(next.slotId);
    expect(changed.booking.id).toBe(body.booking.id);
  });

  it('rejects non-draft, wrong-resource and wrong-type bindings', async () => {
    const dto = await held();
    for (const data of [
      { status: 'SUBMITTED' },
      { resourceId: 'different-resource' },
      { type: 'machine' },
    ]) {
      const b = await draft();
      await db.booking.update({ where: { id: b.id }, data });
      await expect(holds.attach(patientId, dto, b.id)).rejects.toMatchObject({
        status: 409,
      });
    }
  });

  it('invalidates a released/replaced token even before the old deadline', async () => {
    const dto = await held();
    const body = await start(dto);
    await slots.release(dto.slotId, patientId, dto.holdToken);
    const next = await slots.hold(dto.slotId, otherPatientId);
    expect(await holds.getForPatient(body.booking.id, patientId)).toMatchObject(
      { status: 'INACTIVE' },
    );
    const other = await holds.attach(otherPatientId, {
      slotId: dto.slotId,
      holdToken: next.holdToken,
    });
    bookingIds.add(other.booking.id);
    expect(
      await db.booking.findUnique({ where: { id: body.booking.id } }),
    ).not.toBeNull();
    expect(await holds.getForPatient(body.booking.id, patientId)).toMatchObject(
      { status: 'NONE' },
    );
  });

  it('rejects offline resources and past slots', async () => {
    const dto = await held();
    await db.resource.update({
      where: { id: resourceId },
      data: { status: 'OFFLINE' },
    });
    try {
      await expect(holds.attach(patientId, dto)).rejects.toMatchObject({
        status: 409,
      });
    } finally {
      await db.resource.update({
        where: { id: resourceId },
        data: { status: 'ONLINE' },
      });
    }
    await db.slot.update({
      where: { id: dto.slotId },
      data: { startAt: new Date(Date.now() - 1000) },
    });
    await expect(holds.attach(patientId, dto)).rejects.toMatchObject({
      status: 409,
    });
  });

  it('allows at most one binding/draft under simultaneous creation; retry recovers the same draft', async () => {
    const dto = await held();
    const results = await Promise.allSettled([
      holds.attach(patientId, dto),
      holds.attach(patientId, dto),
    ]);
    expect(results.some((r) => r.status === 'fulfilled')).toBe(true);
    for (const result of results) {
      if (result.status === 'rejected') expect(result.reason.status).toBe(409);
    }
    const recovered = await holds.attach(patientId, dto);
    bookingIds.add(recovered.booking.id);
    expect(await db.bookingHold.count({ where: { slotId: dto.slotId } })).toBe(
      1,
    );
    expect(
      await db.booking.count({
        where: { patientId, hold: { slotId: dto.slotId } },
      }),
    ).toBe(1);
  });

  it('keeps legacy create/list/detail behavior working after M3 wiring', async () => {
    const body = { resourceId, type: 'consultation' };
    const created = await request(app.getHttpServer())
      .post('/booking')
      .auth(token, { type: 'bearer' })
      .send(body)
      .expect(201);
    bookingIds.add(created.body.id);
    expect(created.body).toMatchObject({ status: 'DRAFT', slotId: null });
    await request(app.getHttpServer())
      .get(`/booking/${created.body.id}`)
      .auth(token, { type: 'bearer' })
      .expect(200);
    await request(app.getHttpServer())
      .get(`/booking/${created.body.id}`)
      .auth(otherToken, { type: 'bearer' })
      .expect(404);
  });

  it('rolls back draft creation if binding persistence fails', async () => {
    const dto = await held();
    const before = await db.booking.count({ where: { patientId } });
    // Force an error after the real INSERT of Booking, within the real tx.
    const injected = new Error('M3 binding write failure');
    const originalTransaction = db.$transaction.bind(db);
    const failingDb = {
      $transaction: (
        callback: (tx: unknown) => Promise<unknown>,
        options: object,
      ) =>
        originalTransaction(async (tx) => {
          const wrapped = new Proxy(tx, {
            get(target, property) {
              if (property === 'bookingHold') {
                return new Proxy(target.bookingHold, {
                  get(delegate, method) {
                    if (method === 'upsert')
                      return () => Promise.reject(injected);
                    return Reflect.get(delegate, method);
                  },
                });
              }
              return Reflect.get(target, property);
            },
          });
          return callback(wrapped);
        }, options),
    };
    const failingHolds = new BookingHoldsService(
      failingDb as unknown as PrismaService,
    );
    await expect(failingHolds.attach(patientId, dto)).rejects.toBe(injected);
    expect(await db.booking.count({ where: { patientId } })).toBe(before);
    expect(
      await db.bookingHold.findUnique({ where: { slotId: dto.slotId } }),
    ).toBeNull();
    expect(
      await db.slot.findUnique({ where: { id: dto.slotId } }),
    ).toMatchObject({ status: 'HELD' });
  });
});
