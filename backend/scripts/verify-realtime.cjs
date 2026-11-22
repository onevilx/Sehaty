/* Run after building and applying migrations. All test data is rolled back. */
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
if (!['development', 'test'].includes(process.env.NODE_ENV))
  throw new Error('Verification requires NODE_ENV=development or test');
const { PrismaClient } = require('@prisma/client');
const { Test } = require('@nestjs/testing');
const { EventEmitterModule } = require('@nestjs/event-emitter');
const { ValidationPipe } = require('@nestjs/common');
const { JwtAuthGuard } = require('../dist/src/auth/guards/jwt-auth.guard');
const { RolesGuard } = require('../dist/src/auth/guards/roles.guard');
const { PermissionsService } = require('../dist/src/auth/permissions.service');
const { DoctorService } = require('../dist/src/doctor/doctor.service');
const {
  DoctorController,
  PatientSummaryController,
} = require('../dist/src/doctor/doctor.controller');
const { AnalyticsService } = require('../dist/src/analytics/analytics.service');
const { AdminOverviewService } = require('../dist/src/analytics/admin-overview.service');
const {
  AnalyticsController,
} = require('../dist/src/analytics/analytics.controller');
const { JwtService } = require('@nestjs/jwt');
const { io } = require('socket.io-client');
const { AppGateway } = require('../dist/src/gateway/app.gateway');
const { BookingUpdatesService } = require('../dist/src/gateway/booking-updates.service');
const { BookingRealtimeService } = require('../dist/src/booking/booking-realtime.service');
const { ChatGateway } = require('../dist/src/reception/chat.gateway');
const { ChatService } = require('../dist/src/reception/chat.service');
const { QueueService } = require('../dist/src/reception/queue.service');
const {
  BookingAccessService,
} = require('../dist/src/booking/booking-access.service');
const {
  BookingLifecycleService,
} = require('../dist/src/booking/booking-lifecycle.service');
const { SlotsService } = require('../dist/src/slots/slots.service');
const {
  BookingFsmService,
} = require('../dist/src/reception/booking-fsm.service');
const { ResourcesService } = require('../dist/src/resources/resources.service');
const {
  NotificationsController,
} = require('../dist/src/notifications/notifications.controller');
const {
  NotificationsService,
} = require('../dist/src/notifications/notifications.service');
const { PrismaService } = require('../dist/src/prisma/prisma.service');

const prisma = new PrismaClient();
const runId = randomUUID();
const rollback = new Error('ROLL_BACK_REALTIME_TEST_FIXTURES');
const log = console.log.bind(console);
const originalError = console.error;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let passed = 0;
const pass = (label) => {
  passed++;
  log(`PASS ${label}`);
};

function event(socket, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, handler);
      reject(new Error(`Timed out waiting for ${name}`));
    }, 3000);
    function handler(value) {
      clearTimeout(timer);
      resolve(value);
    }
    socket.once(name, handler);
  });
}

async function verify(tx) {
  // Nested service transactions share this outer rollback-only test transaction.
  const scoped = new Proxy(tx, {
    get(target, key) {
      if (key === '$transaction') return async (operation) => operation(scoped);
      return Reflect.get(target, key);
    },
  });
  const jwt = new JwtService({ secret: randomBytes(32).toString('hex') });
  const module = await Test.createTestingModule({
    imports: [EventEmitterModule.forRoot()],
    controllers: [
      DoctorController,
      PatientSummaryController,
      AnalyticsController,
      NotificationsController,
    ],
    providers: [
      AppGateway,
      BookingUpdatesService,
      BookingRealtimeService,
      ChatGateway,
      ChatService,
      QueueService,
      BookingAccessService,
      BookingLifecycleService,
      SlotsService,
      BookingFsmService,
      ResourcesService,
      NotificationsService,
      DoctorService,
      AnalyticsService,
      AdminOverviewService,
      JwtAuthGuard,
      RolesGuard,
      PermissionsService,
      { provide: PrismaService, useValue: scoped },
      { provide: JwtService, useValue: jwt },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  const sockets = new Set();
  try {
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    async function api(account, path, options = {}) {
      const response = await fetch(url + path, {
        ...options,
        headers: {
          'Content-Type': 'application/json',
          ...(account ? { Authorization: `Bearer ${account.token}` } : {}),
        },
      });
      return { status: response.status, body: await response.json() };
    }
    const gateway = app.get(AppGateway);
    const chatGateway = app.get(ChatGateway);
    assert.equal(gateway.server, chatGateway.server);
    pass('AppGateway and ChatGateway share one namespace');

    await tx.clinic.upsert({
      where: { id: 'clinic-main' },
      update: {},
      create: { id: 'clinic-main', name: 'Realtime verification clinic' },
    });
    async function actor(name, roles) {
      const user = await tx.user.create({
        data: {
          email: `${runId}-${name}@sehaty.test`,
          fullName: `Realtime ${name}`,
        },
      });
      for (const name of roles) {
        const role = await tx.role.upsert({
          where: { name },
          update: {},
          create: { name },
        });
        await tx.userRole.create({
          data: { userId: user.id, roleId: role.id },
        });
      }
      return {
        id: user.id,
        roles,
        token: jwt.sign(
          { sub: user.id, email: user.email, roles },
          { expiresIn: '2m' },
        ),
      };
    }
    const a = await actor('patient-a', ['patient']);
    const b = await actor('patient-b', ['patient']);
    const foreignPatient = await actor('foreign-patient', ['patient']);
    const doctor = await actor('doctor', ['doctor']);
    const noMember = await actor('doctor-no-membership', ['doctor']);
    const admin = await actor('admin', ['admin']);
    const unassignedAdmin = await actor('admin-no-clinic', ['admin']);
    const receptionist = await actor('receptionist', ['receptionist']);
    const mixedAdmin = await actor('admin-doctor', ['admin', 'doctor']);
    const mixedReceptionist = await actor('receptionist-doctor', [
      'receptionist',
      'doctor',
    ]);
    const resource = await tx.resource.create({
      data: {
        clinicId: 'clinic-main',
        type: 'DOCTOR',
        name: runId,
        userId: doctor.id,
        avgServiceMin: 15,
      },
    });
    const missingMembershipResource = await tx.resource.create({
      data: {
        clinicId: 'clinic-main',
        type: 'DOCTOR',
        name: `${runId}-no-membership`,
        userId: noMember.id,
        avgServiceMin: 15,
      },
    });
    await tx.clinicMember.create({
      data: {
        clinicId: 'clinic-main',
        userId: doctor.id,
        staffRole: 'DOCTOR',
      },
    });
    for (const [account, staffRole] of [
      [admin, 'ADMIN'],
      [receptionist, 'RECEPTIONIST'],
      [mixedAdmin, 'ADMIN'],
      [mixedReceptionist, 'RECEPTIONIST'],
    ]) {
      await tx.clinicMember.create({
        data: {
          clinicId: 'clinic-main',
          userId: account.id,
          staffRole,
        },
      });
    }
    const slot = await tx.slot.create({
      data: {
        resourceId: resource.id,
        startAt: new Date(),
        endAt: new Date(Date.now() + 15 * 60000),
        status: 'BOOKED',
      },
    });
    const bookingA = await tx.booking.create({
      data: {
        patientId: a.id,
        resourceId: resource.id,
        slotId: slot.id,
        type: 'consultation',
        status: 'APPROVED',
        reason: 'Recurring headaches\nFollow-up requested',
        createdAt: new Date('2000-01-01T12:00:00Z'),
      },
    });
    const slotB = await tx.slot.create({
      data: {
        resourceId: resource.id,
        startAt: new Date(Date.now() + 15 * 60000),
        endAt: new Date(Date.now() + 30 * 60000),
        status: 'BOOKED',
      },
    });
    const bookingB = await tx.booking.create({
      data: {
        patientId: b.id,
        slotId: slotB.id,
        resourceId: resource.id,
        type: 'consultation',
        status: 'APPROVED',
      },
    });

    const foreignBooking = await tx.booking.create({
      data: {
        patientId: foreignPatient.id,
        resourceId: missingMembershipResource.id,
        type: 'consultation',
        status: 'APPROVED',
      },
    });
    const unapprovedSlot = await tx.slot.create({
      data: {
        resourceId: resource.id,
        startAt: new Date(Date.now() + 30 * 60000),
        endAt: new Date(Date.now() + 45 * 60000),
        status: 'BOOKED',
      },
    });
    const unapproved = await tx.booking.create({
      data: {
        patientId: foreignPatient.id,
        resourceId: resource.id,
        slotId: unapprovedSlot.id,
        type: 'consultation',
        status: 'SUBMITTED',
        reason: 'Unapproved private reason',
      },
    });
    await tx.consultation.create({
      data: {
        bookingId: bookingB.id,
        doctorUserId: noMember.id,
        note: 'Another doctor private note',
        instructions: '',
      },
    });
    assert.equal((await api(undefined, '/doctor/day')).status, 401);
    assert.equal((await api(a, '/doctor/day')).status, 403);
    const board = await api(doctor, '/doctor/day');
    assert.equal(board.status, 200);
    assert.equal(board.body.resource.id, resource.id);
    assert(
      !board.body.bookings.some((booking) => booking.id === foreignBooking.id),
    );
    assert.equal(
      (await api(doctor, '/doctor/day?date=2026-02-30')).status,
      400,
    );
    assert.equal((await api(noMember, '/doctor/day')).status, 404);
    assert(
      !board.body.bookings.some((booking) => booking.id === unapproved.id),
    );
    assert.equal(
      (await api(doctor, `/doctor/consultations/${unapproved.id}`)).status,
      404,
    );
    assert.equal(
      (await api(doctor, `/doctor/patients/${foreignPatient.id}`)).status,
      404,
    );
    pass(
      'unapproved bookings assigned to the same resource stay private from doctors',
    );
    pass(
      'doctor day API enforces role, linkage, membership, clinic date and resource scope',
    );
    const week = await api(doctor, '/doctor/week');
    assert.equal(week.status, 200);
    assert.equal(week.body.days.length, 7);
    assert.equal(week.body.days[0].date, week.body.startDate);
    assert.equal(new Date(`${week.body.startDate}T12:00:00Z`).getUTCDay(), 1);
    assert(
      week.body.days.every(
        (day) =>
          day.resource.id === resource.id &&
          !day.bookings.some((booking) => booking.id === foreignBooking.id),
      ),
    );
    assert.equal((await api(undefined, '/doctor/week')).status, 401);
    assert.equal((await api(a, '/doctor/week')).status, 403);
    assert.equal((await api(noMember, '/doctor/week')).status, 404);
    assert.equal(
      (await api(doctor, '/doctor/week?date=2026-02-30')).status,
      400,
    );
    pass(
      'weekly board returns seven Monday-based clinic days within verified doctor scope',
    );
    assert.equal(
      (await api(doctor, `/doctor/consultations/${foreignBooking.id}`)).status,
      404,
    );
    assert.equal(
      (await api(doctor, `/doctor/patients/${foreignPatient.id}`)).status,
      404,
    );
    const reasonPath = `/doctor/consultations/${bookingA.id}`;
    const reasonView = await api(doctor, reasonPath);
    assert.equal(reasonView.status, 200);
    assert.equal(reasonView.body.booking.reason, bookingA.reason);
    assert.equal(
      (await api(doctor, `/doctor/consultations/${bookingB.id}`)).body.booking
        .reason,
      null,
    );
    assert.equal((await api(undefined, reasonPath)).status, 401);
    assert.equal((await api(b, reasonPath)).status, 403);
    assert.equal((await api(noMember, reasonPath)).status, 404);
    pass(
      'appointment reasons are nullable, read-only and limited to authorized doctor visits',
    );
    const patients = await api(doctor, '/doctor/patients');
    assert.equal(patients.status, 200);
    assert(!patients.body.some((patient) => patient.id === foreignPatient.id));
    const searched = await api(doctor, '/doctor/patients?q=patient-a');
    assert.deepEqual(
      searched.body.map((patient) => patient.id),
      [a.id],
    );
    assert.deepEqual(
      (await api(doctor, '/doctor/patients?q=no-matching-patient-xyz')).body,
      [],
    );
    assert.equal(
      (await api(doctor, '/doctor/patients?q=' + 'x'.repeat(101))).status,
      400,
    );
    pass(
      'patient search remains scoped and handles empty results and invalid searches',
    );
    const privateVisit = await api(
      doctor,
      `/doctor/consultations/${bookingB.id}`,
    );
    assert.equal(privateVisit.body.consultation, null);
    const privateHistory = await api(doctor, `/doctor/patients/${b.id}`);
    assert(
      privateHistory.body.visits.every((visit) => visit.consultation === null),
    );
    pass('patient history and other doctors private notes remain scoped');
    const write = {
      method: 'PUT',
      body: JSON.stringify({
        note: 'Visit note',
        instructions: 'Visit instructions',
      }),
    };
    assert.equal(
      (await api(doctor, `/doctor/consultations/${bookingA.id}`, write)).status,
      409,
    );
    assert.equal(
      (await api(doctor, `/doctor/consultations/${foreignBooking.id}`, write))
        .status,
      404,
    );
    assert.equal(
      (
        await api(doctor, `/doctor/consultations/${bookingA.id}`, {
          method: 'PUT',
          body: JSON.stringify({
            note: '',
            instructions: '',
            doctorUserId: noMember.id,
          }),
        })
      ).status,
      400,
    );
    pass(
      'consultation writes reject inactive visits, foreign bookings and forged doctor identity',
    );
    assert.equal((await api(undefined, '/analytics/summary')).status, 401);
    assert.equal((await api(a, '/analytics/summary')).status, 403);
    assert.equal((await api(doctor, '/analytics/summary')).status, 403);
    assert.equal((await api(admin, '/analytics/summary')).status, 200);
    pass('analytics summary requires an authenticated admin');

    function makeSocket(token, extraAuth = {}) {
      const socket = io(url, {
        auth: { ...(token ? { token } : {}), ...extraAuth },
        transports: ['websocket'],
        reconnection: false,
        autoConnect: false,
      });
      sockets.add(socket);
      return socket;
    }
    async function connect(socket) {
      const ready = event(socket, 'connect');
      socket.connect();
      await ready;
      for (let i = 0; i < 100; i++) {
        const serverSocket = gateway.server.sockets.get(socket.id);
        if (serverSocket?.data.user) return socket;
        await delay(5);
      }
      throw new Error('Socket did not acquire a verified identity');
    }
    async function request(socket, name, payload, response) {
      const pending = event(socket, response);
      socket.emit(name, payload);
      return pending;
    }
    const rooms = (socket) => gateway.server.sockets.get(socket.id).rooms;

    for (const [name, token] of [
      ['missing', undefined],
      ['invalid', 'invalid-jwt'],
      [
        'expired',
        jwt.sign(
          { sub: a.id, email: 'expired@sehaty.test', roles: ['patient'] },
          { expiresIn: -1 },
        ),
      ],
    ]) {
      const socket = makeSocket(token);
      let usable = false;
      socket.on('queue-snapshot', () => {
        usable = true;
      });
      socket.on('connect', () =>
        socket.emit('join-queue', { resourceId: resource.id }),
      );
      const rejected = event(socket, 'connect_error');
      socket.connect();
      assert.equal((await rejected).message, 'Unauthorized');
      assert.equal(socket.connected, false);
      assert.equal(usable, false);
      pass(`${name} handshake JWT cannot establish a usable connection`);
    }

    const sa = await connect(makeSocket(a.token, { userId: b.id }));
    const sb = await connect(makeSocket(b.token));
    const sd = await connect(makeSocket(doctor.token));
    const sn = await connect(makeSocket(noMember.token));
    assert(rooms(sa).has(`user:${a.id}`));
    assert(!rooms(sa).has(`user:${b.id}`));
    pass(
      'personal room and stored identity come from JWT, ignoring supplied userId',
    );

    sa.emit('auth', { userId: b.id });
    for (const room of [`user:${b.id}`, `resource:${resource.id}`]) {
      sa.emit('join-room', room);
      sa.emit('join-room', { room });
    }
    sa.emit('leave-room', `user:${a.id}`);
    await delay(75);
    assert(rooms(sa).has(`user:${a.id}`));
    assert(!rooms(sa).has(`user:${b.id}`));
    assert(!rooms(sa).has(`resource:${resource.id}`));
    pass(
      'legacy auth/join-room/leave-room events cannot change identity or rooms',
    );

    const receivedA = [];
    sa.on('notification', (value) => receivedA.push(value));
    const notificationB = event(sb, 'notification');
    const saved = await app
      .get(NotificationsService)
      .create(b.id, 'test.ownership', { runId });
    assert.equal((await notificationB).id, saved.id);
    assert(await tx.notification.findUnique({ where: { id: saved.id } }));
    await delay(75);
    assert.equal(receivedA.length, 0);
    pass('persisted notifications reach only the intended personal room');

    assert.equal((await api(undefined, '/notifications')).status, 401);
    const ownNotifications = await api(b, '/notifications');
    assert(
      ownNotifications.body.some(
        (notification) => notification.id === saved.id,
      ),
    );
    assert(
      !(await api(a, '/notifications')).body.some(
        (notification) => notification.id === saved.id,
      ),
    );
    assert.equal(
      (await api(a, `/notifications/${saved.id}/read`, { method: 'POST' }))
        .status,
      404,
    );
    assert.equal((await api(b, '/notifications/unread-count')).body.count, 1);
    assert.equal(
      (await api(b, `/notifications/${saved.id}/read`, { method: 'POST' }))
        .status,
      201,
    );
    assert.equal((await api(b, '/notifications/unread-count')).body.count, 0);
    pass(
      'notification REST reads, unread count and mark-read enforce ownership',
    );

    const shortLived = makeSocket(
      jwt.sign(
        { sub: a.id, email: 'expiry@sehaty.test', roles: ['patient'] },
        { expiresIn: 2 },
      ),
    );
    const expires = event(shortLived, 'disconnect');
    await connect(shortLived);
    assert.equal(await expires, 'io server disconnect');
    pass('an established socket is disconnected when its access JWT expires');

    const firstId = sa.id;
    sa.disconnect();
    await connect(sa);
    assert.notEqual(sa.id, firstId);
    assert(rooms(sa).has(`user:${a.id}`));
    assert(!rooms(sa).has(`user:${b.id}`));
    pass('reconnection restores the JWT personal room');

    const ownQueue = await request(
      sd,
      'join-queue',
      { resourceId: resource.id },
      'queue-snapshot',
    );
    assert.equal(ownQueue.resource.id, resource.id);
    pass('doctor can join the linked resource with DOCTOR clinic membership');
    assert(
      (
        await request(
          sd,
          'join-queue',
          { resourceId: missingMembershipResource.id },
          'exception',
        )
      ).message,
    );
    assert(!rooms(sd).has(`resource:${missingMembershipResource.id}`));
    pass('doctor cannot join another resource');
    assert(
      (
        await request(
          sn,
          'join-queue',
          { resourceId: missingMembershipResource.id },
          'exception',
        )
      ).message,
    );
    assert(!rooms(sn).has(`resource:${missingMembershipResource.id}`));
    pass('linked doctor without clinic membership is denied');
    assert(
      (
        await request(
          sa,
          'join-queue',
          { resourceId: resource.id },
          'exception',
        )
      ).message,
    );
    assert(!rooms(sa).has(`resource:${resource.id}`));
    pass('patient cannot join a staff queue');

    let staff;
    let adminSocket;
    for (const account of [
      admin,
      receptionist,
      mixedAdmin,
      mixedReceptionist,
    ]) {
      const socket = await connect(makeSocket(account.token));
      const snapshot = await request(
        socket,
        'join-queue',
        { resourceId: resource.id },
        'queue-snapshot',
      );
      assert.equal(snapshot.resource.id, resource.id);
      if (account === receptionist) staff = socket;
      if (account === admin) adminSocket = socket;
      pass(`${account.roles.join('+')} queue access is preserved`);
    }

    const orphanStaffSocket = await connect(makeSocket(unassignedAdmin.token));
    assert(
      (
        await request(
          orphanStaffSocket,
          'join-queue',
          { resourceId: resource.id },
          'exception',
        )
      ).message,
    );
    assert(!rooms(orphanStaffSocket).has(`resource:${resource.id}`));
    pass(
      'an admin JWT without current clinic membership cannot join a staff queue',
    );

    const submission = event(adminSocket, 'notification');
    await app
      .get(NotificationsService)
      .onBookingSubmitted({ user_id: a.id, booking_id: bookingA.id });
    assert.equal((await submission).type, 'booking.submitted');
    assert.equal(
      await tx.notification.count({
        where: { userId: a.id, type: 'booking.submitted' },
      }),
      0,
    );
    pass('booking submissions notify reception/admin rather than the patient');
    assert.equal(
      await tx.notification.count({
        where: {
          userId: unassignedAdmin.id,
          type: 'booking.submitted',
        },
      }),
      0,
    );
    pass(
      'staff without matching current clinic membership receive no booking submission details',
    );

    await request(sa, 'join-chat', { bookingId: bookingA.id }, 'chat-history');
    await request(sb, 'join-chat', { bookingId: bookingB.id }, 'chat-history');
    await request(
      staff,
      'join-chat',
      { bookingId: bookingA.id },
      'chat-history',
    );
    assert(
      (await request(sb, 'join-chat', { bookingId: bookingA.id }, 'exception'))
        .message,
    );
    assert(!rooms(sb).has(`booking:${bookingA.id}`));
    pass(
      'booking chat allows its patient and reception, denying other patients',
    );

    const foreignMessages = [];
    sb.on('chat-message', (message) => foreignMessages.push(message));
    const patientMessage = event(sa, 'chat-message');
    const staffMessage = event(staff, 'chat-message');
    sa.emit('send-chat-message', { bookingId: bookingA.id, text: runId });
    const message = await patientMessage;
    assert.equal(message.senderId, a.id);
    assert.equal((await staffMessage).id, message.id);
    assert.equal(
      (await tx.chatMessage.findUnique({ where: { id: message.id } })).text,
      runId,
    );
    await delay(75);
    assert.equal(foreignMessages.length, 0);
    pass(
      'chat messages persist and broadcast only to authorized booking rooms',
    );
    const beforeMessages = await tx.chatMessage.count();
    assert(
      (
        await request(
          sb,
          'send-chat-message',
          { bookingId: bookingA.id, text: 'forbidden' },
          'exception',
        )
      ).message,
    );
    assert.equal(await tx.chatMessage.count(), beforeMessages);
    pass('unauthorized chat send cannot persist a message');

    const typing = event(staff, 'chat-typing');
    sa.emit('typing', { bookingId: bookingA.id, isTyping: true });
    assert.equal((await typing).userId, a.id);
    assert(
      (
        await request(
          sb,
          'typing',
          { bookingId: bookingA.id, isTyping: true },
          'exception',
        )
      ).message,
    );
    pass('typing uses verified identity and booking authorization');

    const foreignQueueEvents = [];
    sb.on('queue-updated', (value) => foreignQueueEvents.push(value));
    sb.on('queue-status-updated', (value) => foreignQueueEvents.push(value));
    const queueUpdate = event(sd, 'queue-updated');
    const patientStatus = event(sa, 'queue-status-updated');
    const patientNotification = event(sa, 'notification');
    const queue = app.get(QueueService);
    const enqueued = await queue.enqueueBooking(bookingA.id, {
      userId: receptionist.id,
      roles: receptionist.roles,
    });
    assert.equal((await queueUpdate).resource.id, resource.id);
    assert.equal((await patientStatus).bookingId, bookingA.id);
    assert.equal((await patientNotification).type, 'patient.checked_in');
    const queueActor = { userId: doctor.id, roles: doctor.roles };
    await tx.queueEntry.update({
      where: { id: enqueued.queueEntry.id },
      data: { enqueuedAt: new Date(Date.now() - 10 * 60000) },
    });
    await queue.callQueueEntry(queueActor, enqueued.queueEntry.id);
    await queue.startQueueEntry(queueActor, enqueued.queueEntry.id);
    assert.equal(
      (await api(doctor, `/doctor/consultations/${bookingA.id}`, write)).status,
      200,
    );
    assert.equal(
      (await api(doctor, `/doctor/consultations/${bookingA.id}`, write)).status,
      200,
    );
    assert.equal(
      await tx.consultation.count({ where: { bookingId: bookingA.id } }),
      1,
    );
    assert.equal((await api(a, `/visits/${bookingA.id}`)).status, 404);
    const savedReport = await tx.consultation.findUniqueOrThrow({
      where: { bookingId: bookingA.id },
    });
    const privateValues = {
      clinicalReason: 'PRIVATE reason',
      clinicalHistory: 'PRIVATE history',
      clinicalExamination: 'PRIVATE findings',
      clinicalAssessment: 'PRIVATE assessment',
      clinicalPlan: 'PRIVATE plan',
    };
    const edited = await api(doctor, reasonPath, {
      method: 'PUT',
      body: JSON.stringify({
        note: 'Visit note',
        instructions: 'Public instructions',
        nextSteps: 'Public follow-up',
        sharedReason: 'Reviewed patient reason',
        ...privateValues,
        version: savedReport.version,
      }),
    });
    assert.equal(edited.status, 200);
    const version = edited.body.version;
    assert.equal(
      (
        await api(doctor, reasonPath, {
          method: 'PUT',
          body: JSON.stringify({
            note: 'Stale overwrite',
            instructions: '',
            version: version - 1,
          }),
        })
      ).status,
      409,
    );
    assert.equal(
      (
        await api(doctor, `${reasonPath}/finalize`, {
          method: 'POST',
          body: JSON.stringify({ version: version - 1 }),
        })
      ).status,
      409,
    );
    const originalComplete = queue.completeQueueEntry.bind(queue);
    queue.completeQueueEntry = async () => {
      throw new Error('Injected owner failure before commit');
    };
    const finalizeRequest = {
      method: 'POST',
      body: JSON.stringify({ version }),
    };
    assert.equal(
      (await api(doctor, `${reasonPath}/finalize`, finalizeRequest)).status,
      500,
    );
    assert.equal(
      (
        await tx.consultation.findUniqueOrThrow({
          where: { bookingId: bookingA.id },
        })
      ).state,
      'FINALIZING',
    );
    assert.equal((await api(a, `/visits/${bookingA.id}`)).status, 404);
    assert.equal((await api(doctor, reasonPath, write)).status, 409);
    pass(
      'stale versions fail, owner failure preserves a frozen draft, and unpublished/private content stays unavailable',
    );
    const doctorService = app.get(DoctorService);
    const originalPrisma = doctorService.prisma;
    doctorService.prisma = new Proxy(originalPrisma, {
      get(target, key) {
        if (key !== '$transaction') return Reflect.get(target, key);
        return async (operation) =>
          operation(
            new Proxy(scoped, {
              get(client, field) {
                if (field !== 'consultation') return Reflect.get(client, field);
                return new Proxy(client.consultation, {
                  get(model, method) {
                    if (method === 'updateMany')
                      return async () => {
                        throw new Error('Injected publication failure');
                      };
                    return Reflect.get(model, method);
                  },
                });
              },
            }),
          );
      },
    });
    let completions = 0;
    queue.completeQueueEntry = async (...args) => {
      completions++;
      await originalComplete(...args);
      throw new Error('Injected failure after owner commit');
    };
    assert.equal(
      (await api(doctor, `${reasonPath}/finalize`, finalizeRequest)).status,
      500,
    );
    doctorService.prisma = originalPrisma;
    assert.equal(
      (await tx.booking.findUniqueOrThrow({ where: { id: bookingA.id } }))
        .status,
      'DONE',
    );
    assert.equal((await api(a, `/visits/${bookingA.id}`)).status, 404);
    const finalized = await api(
      doctor,
      `${reasonPath}/finalize`,
      finalizeRequest,
    );
    assert.equal(finalized.status, 201);
    const repeated = await api(
      doctor,
      `${reasonPath}/finalize`,
      finalizeRequest,
    );
    assert.equal(repeated.status, 201);
    assert.deepEqual(repeated.body, finalized.body);
    assert.equal(completions, 1);
    queue.completeQueueEntry = originalComplete;
    assert.equal(
      await tx.notification.count({
        where: {
          userId: a.id,
          type: 'consultation.report.ready',
          payload: { path: ['bookingId'], equals: bookingA.id },
        },
      }),
      1,
    );
    const doctorReport = await api(doctor, `${reasonPath}/report`);
    assert.deepEqual(doctorReport.body, finalized.body);
    for (const key of Object.keys(privateValues))
      assert.equal(Object.hasOwn(doctorReport.body, key), false);
    const historyList = await api(
      doctor,
      '/doctor/consultations?report=finalized',
    );
    assert.equal(historyList.status, 200);
    assert.ok(historyList.body.items.some((item) => item.id === bookingA.id));
    assert.ok(!JSON.stringify(historyList.body).includes('PRIVATE'));
    assert.equal(
      (
        await api(
          doctor,
          `/doctor/consultations?q=${foreignBooking.id}&scope=all`,
        )
      ).body.items.length,
      0,
    );
    assert.equal(
      (await api(doctor, '/doctor/consultations?q=no-match-record')).body.items
        .length,
      0,
    );
    pass(
      'completion/publication failures recover without duplicate owner action or notification; history and doctor reports exclude private fields',
    );
    const shared = await api(a, `/visits/${bookingA.id}`);
    assert.equal(shared.status, 200);
    assert.equal(shared.body.note, 'Visit note');
    assert.deepEqual(shared.body, doctorReport.body);
    assert.equal(shared.body.nextSteps, 'Public follow-up');
    assert.equal(shared.body.sharedReason, 'Reviewed patient reason');
    assert.ok(!JSON.stringify(shared.body).includes('PRIVATE'));
    const clinic = await tx.clinic.findUniqueOrThrow({
      where: { id: resource.clinicId },
    });
    assert.equal(shared.body.scheduledAt, slot.startAt.toISOString());
    assert.equal(shared.body.scheduledLocal.length, 19);
    assert.equal(
      board.body.slots.find((value) => value.id === slot.id).startLocal,
      shared.body.scheduledLocal,
    );
    assert.equal(shared.body.clinic.name, clinic.name);
    assert.equal(shared.body.clinic.timezone, clinic.timezone);
    const detail = await api(doctor, `/doctor/consultations/${bookingA.id}`);
    assert.equal(detail.body.scheduledAt, shared.body.scheduledAt);
    const history = await api(doctor, `/doctor/patients/${a.id}`);
    assert.equal(history.body.visits[0].scheduledAt, shared.body.scheduledAt);
    const patientList = await api(doctor, '/doctor/patients');
    assert.equal(
      patientList.body.find((patient) => patient.id === a.id).lastVisit,
      shared.body.scheduledAt,
    );
    const summaries = await api(a, '/visits');
    assert.equal(
      summaries.body.find((summary) => summary.bookingId === bookingA.id)
        .scheduledAt,
      shared.body.scheduledAt,
    );
    pass(
      'consultation, history and patient summary use scheduled visit time and the real clinic, not booking creation',
    );
    assert.equal((await api(b, `/visits/${bookingA.id}`)).status, 404);
    assert.equal(
      (await api(doctor, `/doctor/consultations/${bookingA.id}`, write)).status,
      409,
    );
    pass(
      'save-before-complete produces an owned, completed patient summary and locks the note',
    );
    let metric;
    for (let i = 0; i < 100; i++) {
      metric = await tx.analyticsVisit.findUnique({
        where: { bookingId: bookingA.id },
      });
      if (metric?.calledAt && metric?.completedAt) break;
      await delay(10);
    }
    assert(metric?.waitMin >= 10 && metric.waitMin < 11);
    const recordedCall = metric.calledAt.getTime();
    const recordedCompletion = metric.completedAt.getTime();
    await app.get(AnalyticsService).recordCall({ booking_id: bookingA.id });
    await app
      .get(AnalyticsService)
      .recordCompletion({ booking_id: bookingA.id });
    const duplicate = await tx.analyticsVisit.findUnique({
      where: { bookingId: bookingA.id },
    });
    assert.equal(duplicate.calledAt.getTime(), recordedCall);
    assert.equal(duplicate.completedAt.getTime(), recordedCompletion);
    const analytics = await api(admin, '/analytics/summary');
    assert.equal(
      analytics.body.doctorLoad.find(
        (entry) => entry.resourceId === resource.id,
      ).patientsSeen,
      1,
    );
    pass(
      'analytics records actual wait/completion events and ignores duplicate measurements',
    );
    assert.equal(
      (
        await tx.queueEntry.findUnique({
          where: { id: enqueued.queueEntry.id },
        })
      ).status,
      'DONE',
    );
    assert.equal(
      (await tx.booking.findUnique({ where: { id: bookingA.id } })).status,
      'DONE',
    );
    await delay(100);
    assert.equal(foreignQueueEvents.length, 0);
    pass(
      'queue lifecycle, notifications, and private patient updates remain integrated',
    );
  } finally {
    for (const socket of sockets) socket.disconnect();
    await app.close();
  }
  throw rollback;
}

(async () => {
  // Expected permission denials should not drown the test report in stack traces.
  console.log = () => {};
  console.error = () => {};
  try {
    await prisma.$transaction(verify, { timeout: 90000 });
  } catch (error) {
    if (error !== rollback) throw error;
  }
  assert.equal(
    await prisma.user.count({ where: { email: { contains: runId } } }),
    0,
  );
  pass('test fixtures and writes were rolled back');
  log(`Realtime verification: ${passed} checks passed`);
})()
  .catch((error) => {
    originalError(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
