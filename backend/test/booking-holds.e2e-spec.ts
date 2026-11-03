import { INestApplication, ValidationPipe } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { randomUUID } from 'node:crypto';
import { DateTime } from 'luxon';
import request from 'supertest';
import { BookingModule } from '../src/booking/booking.module';
import { BookingHoldsService } from '../src/booking/booking-holds.service';
import { PrismaService } from '../src/prisma/prisma.service';
import { SlotsService } from '../src/slots/slots.service';
import { STORAGE_ADAPTER } from '../src/documents/documents.constants';
import { DocumentsService } from '../src/documents/documents.service';
import { BookingSubmissionService } from '../src/booking/booking-submission.service';
import { RequirementsService } from '../src/documents/requirements.service';

jest.mock('../src/documents/file-validation', () => ({
  detectDocumentType: jest
    .fn()
    .mockResolvedValue({ ext: 'pdf', mime: 'application/pdf' }),
}));

if (
  !process.env.DATABASE_URL ||
  new URL(process.env.DATABASE_URL).pathname !== '/sihaty_test'
) {
  throw new Error(
    'Booking hold tests require the dedicated sihaty_test database',
  );
}

describe('M3/M4 booking integration (real PostgreSQL)', () => {
  let app: INestApplication;
  let db: PrismaService;
  let slots: SlotsService;
  let holds: BookingHoldsService;
  let submit: BookingSubmissionService;
  let documents: DocumentsService;
  let events: EventEmitter2;
  const storage = {
    upload: jest.fn(),
    getSignedUrl: jest.fn(),
    delete: jest.fn(),
  };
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
        EventEmitterModule.forRoot(),
        BookingModule,
      ],
    })
      .overrideProvider(STORAGE_ADAPTER)
      .useValue(storage)
      .compile();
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
    submit = app.get(BookingSubmissionService);
    documents = app.get(DocumentsService);
    events = app.get(EventEmitter2);
    storage.upload.mockResolvedValue('test-key');
    storage.getSignedUrl.mockResolvedValue('http://test.invalid/signed');
    storage.delete.mockResolvedValue(undefined);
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

  it('M5 staff listing enforces clinic scope, statuses, pagination and role/membership guards', async () => {
    await db.user.create({
      data: {
        id: patientId,
        email: `${patientId}@worklist.test`,
        fullName: 'Worklist Patient',
      },
    });
    const actor = await db.user.create({
      data: { email: `${randomUUID()}@staff.test`, fullName: 'Test Reception' },
    });
    const otherClinic = await db.clinic.create({
      data: {
        name: 'Other clinic',
        resources: {
          create: { type: 'DOCTOR', name: 'Other resource', avgServiceMin: 30 },
        },
      },
      include: { resources: true },
    });
    const outsider = otherClinic.resources[0];
    const outsideSlot = await db.slot.create({
      data: {
        resourceId: outsider.id,
        startAt: tomorrow.toJSDate(),
        endAt: tomorrow.plus({ minutes: 30 }).toJSDate(),
      },
    });
    const foreign = await db.booking.create({
      data: {
        patientId,
        resourceId: outsider.id,
        slotId: outsideSlot.id,
        type: 'consultation',
        status: 'APPROVED',
      },
    });
    const jwt = app.get(JwtService);
    const receptionToken = jwt.sign({
      sub: actor.id,
      email: actor.email,
      roles: ['receptionist'],
    });
    const get = (url: string, auth = receptionToken) =>
      request(app.getHttpServer()).get(url).auth(auth, { type: 'bearer' });
    try {
      await request(app.getHttpServer()).get('/booking').expect(401);
      await get('/booking', token).expect(403);
      await get('/booking', staffToken).expect(403);
      await get('/booking').expect(403);
      await db.clinicMember.create({
        data: { userId: actor.id, clinicId, staffRole: 'RECEPTIONIST' },
      });
      const ids: string[] = [];
      for (const status of ['APPROVED', 'APPROVED', 'SUBMITTED', 'IN_REVIEW']) {
        const slot = await held();
        const b = await db.booking.create({
          data: {
            patientId,
            resourceId,
            slotId: slot.slotId,
            status,
            type: 'consultation',
            createdAt: new Date(Date.UTC(2026, 0, 1) + ids.length * 1000),
          },
        });
        bookingIds.add(b.id);
        ids.push(b.id);
      }
      const incomplete = await draft();
      const response = await get(
        '/booking?status=APPROVED&page=1&pageSize=1',
      ).expect(200);
      expect(response.body).toMatchObject({ total: 2, page: 1, pageSize: 1 });
      expect(ids).toContain(response.body.items[0].id);
      expect(response.body.items[0]).toMatchObject({
        id: ids[0],
        patientName: 'Worklist Patient',
        resourceName: 'M3 test resource',
      });
      expect(response.body.items[0].slotStartAt).toEqual(expect.any(String));
      expect(response.body.items[0]).not.toHaveProperty('passwordHash');
      expect(response.body.items[0]).not.toHaveProperty('email');
      expect(response.body.items[0]).not.toHaveProperty('documents');
      expect(response.body.items[0]).not.toHaveProperty('hold');
      const page2 = await get(
        '/booking?status=APPROVED&page=2&pageSize=1',
      ).expect(200);
      expect(page2.body.items[0].id).not.toBe(response.body.items[0].id);
      expect(page2.body.items[0].id).toBe(ids[1]);
      const review = await get('/booking?status=SUBMITTED,IN_REVIEW').expect(
        200,
      );
      expect(review.body.total).toBe(2);
      expect(review.body.items.map((b: { id: string }) => b.id)).toEqual([
        ids[2],
        ids[3],
      ]);
      const all = await get('/booking').expect(200);
      expect(all.body.items.map((b: { id: string }) => b.id)).not.toContain(
        foreign.id,
      );
      expect(all.body.items.map((b: { id: string }) => b.id)).not.toContain(
        incomplete.id,
      );
      for (const query of [
        'status=PENDING',
        'status=NO_SHOW',
        'status=DRAFT',
        'status=APPROVED,NO_SHOW',
        'status=SUBMITTED,',
        'status=',
        'page=0',
        'pageSize=101',
        'page=abc',
        'patientId=other',
      ]) {
        await get(`/booking?${query}`).expect(400);
      }
      await get(`/booking/${incomplete.id}`).expect(403);
    } finally {
      await db.booking.delete({ where: { id: foreign.id } });
      await db.clinic.delete({ where: { id: otherClinic.id } });
      await db.user.delete({ where: { id: actor.id } });
      await db.user.delete({ where: { id: patientId } });
    }
  });

  async function ready() {
    const dto = await held();
    const body = await start(dto);
    const document = await db.document.create({
      data: {
        bookingId: body.booking.id,
        docType: 'ID',
        fileUrl: `test/${randomUUID()}.pdf`,
        fileName: 'dummy.pdf',
        mimeType: 'application/pdf',
        status: 'UPLOADED',
      },
    });
    return { dto, booking: body.booking, document };
  }

  it('M4 submits through HTTP, commits both states before event and replays without a second event', async () => {
    const { dto, booking } = await ready();
    const observed: string[] = [];
    const listener = async (data: { booking_id: string; user_id: string }) => {
      if (data.booking_id !== booking.id) return;
      expect(data.user_id).toBe(patientId);
      expect(
        await db.booking.findUnique({ where: { id: booking.id } }),
      ).toMatchObject({ status: 'SUBMITTED', slotId: dto.slotId });
      expect(
        await db.slot.findUnique({ where: { id: dto.slotId } }),
      ).toMatchObject({ status: 'BOOKED', holdToken: null });
      observed.push(data.booking_id);
    };
    events.on('booking.submitted', listener);
    try {
      const response = await request(app.getHttpServer())
        .post(`/booking/${booking.id}/submit`)
        .auth(token, { type: 'bearer' })
        .send(dto)
        .expect(200);
      expect(response.body).toMatchObject({
        id: booking.id,
        status: 'SUBMITTED',
        slotId: dto.slotId,
      });
      await request(app.getHttpServer())
        .post(`/booking/${booking.id}/submit`)
        .auth(token, { type: 'bearer' })
        .send(dto)
        .expect(200);
      expect(observed).toEqual([booking.id]);
    } finally {
      events.off('booking.submitted', listener);
    }
  });

  it('M4 rejects missing/rejected/deleting documents without changing Booking or Slot', async () => {
    const { dto, booking, document } = await ready();
    for (const data of [
      { status: 'REJECTED', deleting: false },
      { status: 'UPLOADED', deleting: true },
    ]) {
      await db.document.update({ where: { id: document.id }, data });
      await expect(
        submit.submit(booking.id, patientId, dto),
      ).rejects.toMatchObject({ status: 400 });
      expect(
        await db.booking.findUnique({ where: { id: booking.id } }),
      ).toMatchObject({ status: 'DRAFT', slotId: null });
      expect(
        await db.slot.findUnique({ where: { id: dto.slotId } }),
      ).toMatchObject({ status: 'HELD' });
    }
    await db.document.delete({ where: { id: document.id } });
    await expect(
      submit.submit(booking.id, patientId, dto),
    ).rejects.toMatchObject({ status: 400 });
  });

  it('M4 checks identity, role, DTO and draft association', async () => {
    const { dto, booking } = await ready();
    const path = `/booking/${booking.id}/submit`;
    await request(app.getHttpServer()).post(path).send(dto).expect(401);
    await request(app.getHttpServer())
      .post(path)
      .auth(staffToken, { type: 'bearer' })
      .send(dto)
      .expect(403);
    await request(app.getHttpServer())
      .post(path)
      .auth(otherToken, { type: 'bearer' })
      .send(dto)
      .expect(404);
    await request(app.getHttpServer())
      .post(path)
      .auth(token, { type: 'bearer' })
      .send({ ...dto, status: 'SUBMITTED' })
      .expect(400);
    await expect(
      submit.submit(booking.id, patientId, {
        ...dto,
        holdToken: '0'.repeat(64),
      }),
    ).rejects.toMatchObject({ status: 409 });
    const otherDraft = await draft();
    await expect(
      submit.submit(otherDraft.id, patientId, dto),
    ).rejects.toMatchObject({ status: 409 });
  });

  it('M4 requires a referral as well as ID for machine bookings', async () => {
    const machine = await db.resource.create({
      data: {
        clinicId,
        type: 'MACHINE',
        name: 'M4 machine',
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
    const dto = await held(patientId, machine.id);
    const { booking } = await start(dto);
    const metadata = {
      bookingId: booking.id,
      fileUrl: 'machine-test',
      fileName: 'dummy.pdf',
      mimeType: 'application/pdf',
    };
    await db.document.create({ data: { ...metadata, docType: 'ID' } });
    await expect(
      submit.submit(booking.id, patientId, dto),
    ).rejects.toMatchObject({
      status: 400,
      response: { missing: ['REFERRAL'] },
    });
    await db.document.create({ data: { ...metadata, docType: 'REFERRAL' } });
    expect(await submit.submit(booking.id, patientId, dto)).toMatchObject({
      status: 'SUBMITTED',
      type: 'machine',
    });
  });

  it('M4 rechecks current token, owner, expiration, future time and HELD state through Dev2', async () => {
    for (const data of [
      { holdToken: '0'.repeat(64) },
      { heldByUserId: otherPatientId },
      { holdExpiresAt: new Date(Date.now() - 1000) },
      { startAt: new Date(Date.now() - 1000) },
      { status: 'AVAILABLE' as const },
    ]) {
      const { dto, booking } = await ready();
      await db.slot.update({ where: { id: dto.slotId }, data });
      await expect(
        submit.submit(booking.id, patientId, dto),
      ).rejects.toMatchObject({ status: 409 });
      expect(
        await db.booking.findUnique({ where: { id: booking.id } }),
      ).toMatchObject({ status: 'DRAFT', slotId: null });
    }
  });

  it('M4 rejects a resource that goes offline after binding', async () => {
    const { dto, booking } = await ready();
    await db.resource.update({
      where: { id: resourceId },
      data: { status: 'OFFLINE' },
    });
    try {
      await expect(
        submit.submit(booking.id, patientId, dto),
      ).rejects.toMatchObject({ status: 409 });
    } finally {
      await db.resource.update({
        where: { id: resourceId },
        data: { status: 'ONLINE' },
      });
    }
  });

  it('M4 retains draft/documents when hold expires and permits submission with a replacement', async () => {
    const { dto, booking, document } = await ready();
    const past = new Date(Date.now() - 1000);
    await db.slot.update({
      where: { id: dto.slotId },
      data: { holdExpiresAt: past },
    });
    await db.bookingHold.update({
      where: { bookingId: booking.id },
      data: { expiresAt: past },
    });
    await expect(
      submit.submit(booking.id, patientId, dto),
    ).rejects.toMatchObject({ status: 409 });
    expect(
      await db.document.findUnique({ where: { id: document.id } }),
    ).not.toBeNull();
    const next = await slots.hold(dto.slotId, patientId);
    const replacement = { slotId: dto.slotId, holdToken: next.holdToken };
    await holds.attach(patientId, replacement, booking.id);
    expect(
      await submit.submit(booking.id, patientId, replacement),
    ).toMatchObject({ id: booking.id, status: 'SUBMITTED' });
  });

  it('M4 rolls back real Slot confirmation if a later Booking write fails; emits nothing', async () => {
    const { dto, booking } = await ready();
    const originalTransaction = db.$transaction.bind(db);
    const injected = new Error('M4 Booking write failure');
    const failingDb = {
      $transaction: (callback: (tx: unknown) => Promise<unknown>) =>
        originalTransaction(async (tx) =>
          callback(
            new Proxy(tx, {
              get(target, property) {
                if (property === 'booking')
                  return new Proxy(target.booking, {
                    get(delegate, method) {
                      if (method === 'updateMany')
                        return () => Promise.reject(injected);
                      return Reflect.get(delegate, method);
                    },
                  });
                return Reflect.get(target, property);
              },
            }),
          ),
        ),
    };
    const emitter = { emitAsync: jest.fn() };
    const failing = new BookingSubmissionService(
      failingDb as unknown as PrismaService,
      slots,
      new RequirementsService(),
      emitter as unknown as EventEmitter2,
    );
    await expect(failing.submit(booking.id, patientId, dto)).rejects.toBe(
      injected,
    );
    expect(
      await db.slot.findUnique({ where: { id: dto.slotId } }),
    ).toMatchObject({ status: 'HELD', holdToken: dto.holdToken });
    expect(
      await db.booking.findUnique({ where: { id: booking.id } }),
    ).toMatchObject({ status: 'DRAFT', slotId: null });
    expect(emitter.emitAsync).not.toHaveBeenCalled();
    expect(await submit.submit(booking.id, patientId, dto)).toMatchObject({
      status: 'SUBMITTED',
    });
  });

  it('M4 serializes duplicate submissions and emits one transition event', async () => {
    const { dto, booking } = await ready();
    let count = 0;
    const listener = (data: { booking_id: string }) => {
      if (data.booking_id === booking.id) count++;
    };
    events.on('booking.submitted', listener);
    try {
      const results = await Promise.all([
        submit.submit(booking.id, patientId, dto),
        submit.submit(booking.id, patientId, dto),
      ]);
      expect(
        results.every((b) => b.id === booking.id && b.status === 'SUBMITTED'),
      ).toBe(true);
      expect(count).toBe(1);
    } finally {
      events.off('booking.submitted', listener);
    }
  });

  it('M4 rejects conflicting replay but returns current downstream state for the original request', async () => {
    const { dto, booking } = await ready();
    await submit.submit(booking.id, patientId, dto);
    await expect(
      submit.submit(booking.id, patientId, { ...dto, slotId: randomUUID() }),
    ).rejects.toMatchObject({ status: 409 });
    await db.booking.update({
      where: { id: booking.id },
      data: { status: 'APPROVED' },
    });
    expect(await submit.submit(booking.id, patientId, dto)).toMatchObject({
      status: 'APPROVED',
    });
  });

  it('M4 does not undo a committed Booking if notification delivery fails', async () => {
    const { dto, booking } = await ready();
    const listener = () => {
      throw new Error('notification unavailable');
    };
    events.on('booking.submitted', listener);
    try {
      expect(await submit.submit(booking.id, patientId, dto)).toMatchObject({
        status: 'SUBMITTED',
      });
    } finally {
      events.off('booking.submitted', listener);
    }
    expect(
      await db.slot.findUnique({ where: { id: dto.slotId } }),
    ).toMatchObject({ status: 'BOOKED' });
  });

  it('M4 rejects a required document deletion while it is in flight, then permits reupload', async () => {
    const { dto, booking, document } = await ready();
    let finish!: () => void;
    let started!: () => void;
    const deleting = new Promise<void>((resolve) => {
      started = resolve;
    });
    storage.delete.mockImplementationOnce(() => {
      started();
      return new Promise<void>((resolve) => {
        finish = resolve;
      });
    });
    const operation = documents.delete(booking.id, patientId, document.id);
    await deleting;
    try {
      expect(
        await db.document.findUnique({ where: { id: document.id } }),
      ).toMatchObject({ deleting: true });
      await expect(
        submit.submit(booking.id, patientId, dto),
      ).rejects.toMatchObject({ status: 400 });
    } finally {
      finish();
      await operation;
    }
    expect(
      await db.document.findUnique({ where: { id: document.id } }),
    ).toBeNull();
    await db.document.create({
      data: {
        bookingId: booking.id,
        docType: 'ID',
        fileUrl: 'replacement',
        fileName: 'replacement.pdf',
        mimeType: 'application/pdf',
      },
    });
    expect(await submit.submit(booking.id, patientId, dto)).toMatchObject({
      status: 'SUBMITTED',
    });
  });

  it('M4 keeps uncertain deletions ineligible, supports retry and denies new deletes after submission', async () => {
    const { dto, booking, document } = await ready();
    storage.delete.mockRejectedValueOnce(new Error('storage unavailable'));
    await expect(
      documents.delete(booking.id, patientId, document.id),
    ).rejects.toThrow('storage unavailable');
    expect(
      await db.document.findUnique({ where: { id: document.id } }),
    ).toMatchObject({ deleting: true });
    await expect(
      submit.submit(booking.id, patientId, dto),
    ).rejects.toMatchObject({ status: 400 });
    await documents.delete(booking.id, patientId, document.id);
    const replacement = await db.document.create({
      data: {
        bookingId: booking.id,
        docType: 'ID',
        fileUrl: 'replacement',
        fileName: 'id.pdf',
        mimeType: 'application/pdf',
      },
    });
    await submit.submit(booking.id, patientId, dto);
    const before = storage.delete.mock.calls.length;
    await expect(
      documents.delete(booking.id, patientId, replacement.id),
    ).rejects.toMatchObject({ status: 403 });
    expect(storage.delete.mock.calls.length).toBe(before);
  });

  it('M4 cleans up an upload if submission wins before its metadata commit', async () => {
    const { dto, booking } = await ready();
    let finish!: () => void;
    let started!: () => void;
    const uploading = new Promise<void>((resolve) => {
      started = resolve;
    });
    storage.upload.mockImplementationOnce(() => {
      started();
      return new Promise<string>((resolve) => {
        finish = () => resolve('ignored-key');
      });
    });
    const operation = documents.upload(
      booking.id,
      patientId,
      {
        buffer: Buffer.from('dummy'),
        originalname: 'extra.pdf',
        mimetype: 'application/pdf',
      } as Express.Multer.File,
      { docType: 'ID' },
    );
    await uploading;
    const rejection = expect(operation).rejects.toMatchObject({ status: 403 });
    await submit.submit(booking.id, patientId, dto);
    finish();
    await rejection;
    expect(storage.delete).toHaveBeenCalled();
    expect(await db.document.count({ where: { bookingId: booking.id } })).toBe(
      1,
    );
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
