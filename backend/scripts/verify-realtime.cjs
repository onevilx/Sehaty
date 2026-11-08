/* Run after building and applying migrations. All test data is rolled back. */
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { PrismaClient } = require('@prisma/client');
const { Test } = require('@nestjs/testing');
const { EventEmitterModule } = require('@nestjs/event-emitter');
const { JwtService } = require('@nestjs/jwt');
const { io } = require('socket.io-client');
const { AppGateway } = require('../dist/src/gateway/app.gateway');
const { ChatGateway } = require('../dist/src/reception/chat.gateway');
const { ChatService } = require('../dist/src/reception/chat.service');
const { QueueService } = require('../dist/src/reception/queue.service');
const { BookingFsmService } = require('../dist/src/reception/booking-fsm.service');
const { ResourcesService } = require('../dist/src/resources/resources.service');
const { NotificationsService } = require('../dist/src/notifications/notifications.service');
const { PrismaService } = require('../dist/src/prisma/prisma.service');

const prisma = new PrismaClient();
const runId = randomUUID();
const rollback = new Error('ROLL_BACK_REALTIME_TEST_FIXTURES');
const log = console.log.bind(console);
const originalError = console.error;
const delay = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
let passed = 0;
const pass = (label) => { passed++; log(`PASS ${label}`); };

function event(socket, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => {
      socket.off(name, handler);
      reject(new Error(`Timed out waiting for ${name}`));
    }, 3000);
    function handler(value) { clearTimeout(timer); resolve(value); }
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
    providers: [
      AppGateway, ChatGateway, ChatService, QueueService, BookingFsmService,
      ResourcesService, NotificationsService,
      { provide: PrismaService, useValue: scoped },
      { provide: JwtService, useValue: jwt },
    ],
  }).compile();
  const app = module.createNestApplication({ logger: false });
  const sockets = new Set();
  try {
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    const gateway = app.get(AppGateway);
    const chatGateway = app.get(ChatGateway);
    assert.equal(gateway.server, chatGateway.server);
    pass('AppGateway and ChatGateway share one namespace');

    await tx.clinic.upsert({
      where: { id: 'clinic-main' }, update: {},
      create: { id: 'clinic-main', name: 'Realtime verification clinic' },
    });
    async function actor(name, roles) {
      const user = await tx.user.create({ data: {
        email: `${runId}-${name}@sehaty.test`, fullName: `Realtime ${name}`,
      } });
      return {
        id: user.id, roles,
        token: jwt.sign({ sub: user.id, email: user.email, roles }, { expiresIn: '2m' }),
      };
    }
    const a = await actor('patient-a', ['patient']);
    const b = await actor('patient-b', ['patient']);
    const doctor = await actor('doctor', ['doctor']);
    const noMember = await actor('doctor-no-membership', ['doctor']);
    const admin = await actor('admin', ['admin']);
    const receptionist = await actor('receptionist', ['receptionist']);
    const mixedAdmin = await actor('admin-doctor', ['admin', 'doctor']);
    const mixedReceptionist = await actor('receptionist-doctor', ['receptionist', 'doctor']);
    const resource = await tx.resource.create({ data: {
      clinicId: 'clinic-main', type: 'DOCTOR', name: runId,
      userId: doctor.id, avgServiceMin: 15,
    } });
    const missingMembershipResource = await tx.resource.create({ data: {
      clinicId: 'clinic-main', type: 'DOCTOR', name: `${runId}-no-membership`,
      userId: noMember.id, avgServiceMin: 15,
    } });
    await tx.clinicMember.create({ data: {
      clinicId: 'clinic-main', userId: doctor.id, staffRole: 'DOCTOR',
    } });
    const bookingA = await tx.booking.create({ data: {
      patientId: a.id, resourceId: resource.id, type: 'consultation', status: 'APPROVED',
    } });
    const bookingB = await tx.booking.create({ data: {
      patientId: b.id, resourceId: resource.id, type: 'consultation', status: 'APPROVED',
    } });

    function makeSocket(token, extraAuth = {}) {
      const socket = io(url, {
        auth: { ...(token ? { token } : {}), ...extraAuth },
        transports: ['websocket'], reconnection: false, autoConnect: false,
      });
      sockets.add(socket);
      return socket;
    }
    async function connect(socket) {
      const ready = event(socket, 'connect');
      socket.connect(); await ready;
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
      ['missing', undefined], ['invalid', 'invalid-jwt'],
      ['expired', jwt.sign({ sub: a.id, email: 'expired@sehaty.test', roles: ['patient'] }, { expiresIn: -1 })],
    ]) {
      const socket = makeSocket(token);
      let usable = false;
      socket.on('queue-snapshot', () => { usable = true; });
      socket.on('connect', () => socket.emit('join-queue', { resourceId: resource.id }));
      const disconnected = event(socket, 'disconnect');
      socket.connect();
      assert.equal(await disconnected, 'io server disconnect');
      assert.equal(usable, false);
      pass(`${name} handshake JWT cannot establish a usable connection`);
    }

    const sa = await connect(makeSocket(a.token, { userId: b.id }));
    const sb = await connect(makeSocket(b.token));
    const sd = await connect(makeSocket(doctor.token));
    const sn = await connect(makeSocket(noMember.token));
    assert(rooms(sa).has(`user:${a.id}`));
    assert(!rooms(sa).has(`user:${b.id}`));
    pass('personal room and stored identity come from JWT, ignoring supplied userId');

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
    pass('legacy auth/join-room/leave-room events cannot change identity or rooms');

    const receivedA = [];
    sa.on('notification', (value) => receivedA.push(value));
    const notificationB = event(sb, 'notification');
    const saved = await app.get(NotificationsService).create(b.id, 'test.ownership', { runId });
    assert.equal((await notificationB).id, saved.id);
    assert(await tx.notification.findUnique({ where: { id: saved.id } }));
    await delay(75);
    assert.equal(receivedA.length, 0);
    pass('persisted notifications reach only the intended personal room');

    const firstId = sa.id;
    sa.disconnect();
    await connect(sa);
    assert.notEqual(sa.id, firstId);
    assert(rooms(sa).has(`user:${a.id}`));
    assert(!rooms(sa).has(`user:${b.id}`));
    pass('reconnection restores the JWT personal room');

    const ownQueue = await request(sd, 'join-queue', { resourceId: resource.id }, 'queue-snapshot');
    assert.equal(ownQueue.resource.id, resource.id);
    pass('doctor can join the linked resource with DOCTOR clinic membership');
    assert((await request(sd, 'join-queue', { resourceId: missingMembershipResource.id }, 'exception')).message);
    assert(!rooms(sd).has(`resource:${missingMembershipResource.id}`));
    pass('doctor cannot join another resource');
    assert((await request(sn, 'join-queue', { resourceId: missingMembershipResource.id }, 'exception')).message);
    assert(!rooms(sn).has(`resource:${missingMembershipResource.id}`));
    pass('linked doctor without clinic membership is denied');
    assert((await request(sa, 'join-queue', { resourceId: resource.id }, 'exception')).message);
    assert(!rooms(sa).has(`resource:${resource.id}`));
    pass('patient cannot join a staff queue');

    let staff;
    for (const account of [admin, receptionist, mixedAdmin, mixedReceptionist]) {
      const socket = await connect(makeSocket(account.token));
      const snapshot = await request(socket, 'join-queue', { resourceId: resource.id }, 'queue-snapshot');
      assert.equal(snapshot.resource.id, resource.id);
      if (account === receptionist) staff = socket;
      pass(`${account.roles.join('+')} queue access is preserved`);
    }

    await request(sa, 'join-chat', { bookingId: bookingA.id }, 'chat-history');
    await request(sb, 'join-chat', { bookingId: bookingB.id }, 'chat-history');
    await request(staff, 'join-chat', { bookingId: bookingA.id }, 'chat-history');
    assert((await request(sb, 'join-chat', { bookingId: bookingA.id }, 'exception')).message);
    assert(!rooms(sb).has(`booking:${bookingA.id}`));
    pass('booking chat allows its patient and reception, denying other patients');

    const foreignMessages = [];
    sb.on('chat-message', (message) => foreignMessages.push(message));
    const patientMessage = event(sa, 'chat-message');
    const staffMessage = event(staff, 'chat-message');
    sa.emit('send-chat-message', { bookingId: bookingA.id, text: runId });
    const message = await patientMessage;
    assert.equal(message.senderId, a.id);
    assert.equal((await staffMessage).id, message.id);
    assert.equal((await tx.chatMessage.findUnique({ where: { id: message.id } })).text, runId);
    await delay(75);
    assert.equal(foreignMessages.length, 0);
    pass('chat messages persist and broadcast only to authorized booking rooms');
    const beforeMessages = await tx.chatMessage.count();
    assert((await request(sb, 'send-chat-message', { bookingId: bookingA.id, text: 'forbidden' }, 'exception')).message);
    assert.equal(await tx.chatMessage.count(), beforeMessages);
    pass('unauthorized chat send cannot persist a message');

    const typing = event(staff, 'chat-typing');
    sa.emit('typing', { bookingId: bookingA.id, isTyping: true });
    assert.equal((await typing).userId, a.id);
    assert((await request(sb, 'typing', { bookingId: bookingA.id, isTyping: true }, 'exception')).message);
    pass('typing uses verified identity and booking authorization');

    const foreignQueueEvents = [];
    sb.on('queue-updated', (value) => foreignQueueEvents.push(value));
    sb.on('queue-status-updated', (value) => foreignQueueEvents.push(value));
    const queueUpdate = event(sd, 'queue-updated');
    const patientStatus = event(sa, 'queue-status-updated');
    const patientNotification = event(sa, 'notification');
    const queue = app.get(QueueService);
    const enqueued = await queue.enqueueBooking(bookingA.id);
    assert.equal((await queueUpdate).resource.id, resource.id);
    assert.equal((await patientStatus).bookingId, bookingA.id);
    assert.equal((await patientNotification).type, 'patient.checked_in');
    const queueActor = { userId: doctor.id, roles: doctor.roles };
    await queue.callQueueEntry(queueActor, enqueued.queueEntry.id);
    await queue.startQueueEntry(queueActor, enqueued.queueEntry.id);
    await queue.completeQueueEntry(queueActor, enqueued.queueEntry.id);
    assert.equal((await tx.queueEntry.findUnique({ where: { id: enqueued.queueEntry.id } })).status, 'DONE');
    assert.equal((await tx.booking.findUnique({ where: { id: bookingA.id } })).status, 'DONE');
    await delay(100);
    assert.equal(foreignQueueEvents.length, 0);
    pass('queue lifecycle, notifications, and private patient updates remain integrated');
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
  assert.equal(await prisma.user.count({ where: { email: { contains: runId } } }), 0);
  pass('test fixtures and writes were rolled back');
  log(`Realtime verification: ${passed} checks passed`);
})().catch((error) => {
  originalError(error);
  process.exitCode = 1;
}).finally(() => prisma.$disconnect());
