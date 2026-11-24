// Run after building and applying migrations to a disposable database.
require('reflect-metadata');
const assert = require('node:assert/strict');
const { randomUUID, randomBytes } = require('node:crypto');
const { ValidationPipe } = require('@nestjs/common');
const { Test } = require('@nestjs/testing');
const { JwtService } = require('@nestjs/jwt');
const { io } = require('socket.io-client');
const { AppModule } = require('../dist/src/app.module');
const { EventEmitter2 } = require('@nestjs/event-emitter');
const { PrismaService } = require('../dist/src/prisma/prisma.service');
const { AppGateway } = require('../dist/src/gateway/app.gateway');
const { AvatarStorageService } = require('../dist/src/storage/avatar-storage.service');

if (
  process.env.NODE_ENV !== 'test' ||
  !process.env.CIRCLE_TEST_DATABASE_URL ||
  process.env.DATABASE_URL !== process.env.CIRCLE_TEST_DATABASE_URL
) {
  throw new Error(
    'Set NODE_ENV=test and point both database variables at your disposable database',
  );
}
// Only Circle/account persistence and sockets are exercised; do not initialize
// the regular MinIO avatar bucket or send mail during this isolated verification.
process.env.JWT_SECRET = randomBytes(32).toString('hex');

function nextEvent(socket, name) {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(
      () => reject(new Error('Missing socket event: ' + name)),
      5000,
    );
    socket.once(name, (payload) => {
      clearTimeout(timer);
      resolve(payload);
    });
  });
}

async function verify() {
  const module = await Test.createTestingModule({ imports: [AppModule] })
    .overrideProvider(AvatarStorageService)
    .useValue({})
    .compile();
  const app = module.createNestApplication({ logger: ['error'] });
  const sockets = [];
  const userIds = [];
  let roleId;
  const prisma = app.get(PrismaService);
  try {
    app.enableCors({ origin: true, credentials: true });
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.listen(0, '127.0.0.1');
    const url = await app.getUrl();
    const jwt = app.get(JwtService);
    const gateway = app.get(AppGateway);
    const pause = (ms) => new Promise((resolve) => setTimeout(resolve, ms));
    async function presence(user, online) {
      for (let i = 0; i < 100; i++) {
        if ((await gateway.getOnlineUserIds([user.id])).includes(user.id) === online) {
          await gateway.notifyPresenceChange(user.id);
          return;
        }
        await pause(10);
      }
      assert.fail('Authenticated socket presence did not converge');
    }

    async function account(name, role) {
      const user = await prisma.user.create({
        data: {
          email: randomUUID() + '@circle.test',
          fullName: name,
          ...(role ? { userRoles: { create: { roleId: role } } } : {}),
        },
      });
      userIds.push(user.id);
      return {
        id: user.id,
        createdAt: user.createdAt.toISOString(),
        token: jwt.sign({
          sub: user.id,
          email: user.email,
          roles: role ? ['admin'] : [],
        }),
      };
    }

    const adminRole = await prisma.role.upsert({
      where: { name: 'admin' },
      create: { name: 'admin' },
      update: {},
    });
    roleId = adminRole.id;
    const permission = await prisma.permission.upsert({
      where: { action_resource: { action: 'delete', resource: 'user' } },
      create: { action: 'delete', resource: 'user' },
      update: {},
    });
    await prisma.rolePermission.upsert({
      where: { roleId_permissionId: { roleId, permissionId: permission.id } },
      create: { roleId, permissionId: permission.id },
      update: {},
    });
    const [a, b, stranger, admin] = await Promise.all([
      account('Circle A'),
      account('Circle B'),
      account('Unrelated'),
      account('Circle Admin', roleId),
    ]);
    const base = '/users/me/circle';
    const profile = (user) => '/users/' + user.id + '/profile';
    const send = (from, to) =>
      api(from, 'POST', base, { target_user_id: to.id });
    const accept = (who, id) =>
      api(who, 'PATCH', base + '/' + id, { action: 'accept' });
    const remove = (who, id) => api(who, 'DELETE', base + '/' + id);
    async function api(user, method, path, body) {
      const response = await fetch(url + path, {
        method,
        headers: {
          'Content-Type': 'application/json',
          ...(user ? { Authorization: 'Bearer ' + user.token } : {}),
        },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const raw = await response.text();
      return { status: response.status, body: raw ? JSON.parse(raw) : null };
    }
    async function connect(user) {
      const socket = io(url, {
        auth: { token: user.token },
        autoConnect: false,
        reconnection: false,
        transports: ['websocket'],
      });
      sockets.push(socket);
      const ready = nextEvent(socket, 'connect');
      socket.connect();
      await ready;
      return socket;
    }

    const [aSocket, bSocket, outsiderSocket] = await Promise.all(
      [a, b, stranger].map(connect),
    );
    let platformMutations = 0;
    app.get(EventEmitter2).on('platform.mutation', () => {
      platformMutations++;
    });
    const events = [[], [], []];
    const presenceEvents = [[], [], []];
    [aSocket, bSocket, outsiderSocket].forEach((socket, i) =>
      socket.on('circle.changed', (payload) => events[i].push(payload)),
    );
    [aSocket, bSocket, outsiderSocket].forEach((socket, i) =>
      socket.on('circle.presence', (payload) => presenceEvents[i].push(payload)),
    );
    async function changed(operation, status) {
      const deliveries = Promise.all(
        [aSocket, bSocket].map((s) => nextEvent(s, 'circle.changed')),
      );
      const result = await operation();
      assert.equal(result.status, status, JSON.stringify(result.body));
      assert.deepEqual(await deliveries, [{}, {}]);
      return result.body;
    }

    assert.equal((await api(null, 'GET', base)).status, 401);
    assert.equal((await send(a, a)).status, 400);
    assert.equal((await send(a, { id: randomUUID() })).status, 404);
    assert.equal(
      (
        await api(a, 'POST', base, {
          target_user_id: b.id,
          requester_id: stranger.id,
        })
      ).status,
      400,
    );
    assert.equal((await api(a, 'GET', profile(b))).status, 404);
    assert.deepEqual((await api(a, 'GET', profile(a))).body, {
      id: a.id,
      full_name: 'Circle A',
      avatar_url: null,
      member_since: a.createdAt,
    });
    await assert.rejects(
      prisma.friendship.create({
        data: { requesterId: a.id, addresseeId: a.id },
      }),
      /friendships_not_self/,
    );
    console.log('PASS JWT, DTO, self guard and PostgreSQL self constraint');

    const pending = await changed(() => send(a, b), 201);
    assert.deepEqual(pending.user, {
      id: b.id,
      full_name: 'Circle B',
      avatar_url: null,
    });
    assert.deepEqual(await send(a, b), { status: 200, body: pending });
    assert.equal((await send(b, a)).status, 409);
    assert.equal((await accept(a, pending.id)).status, 404);
    assert.equal((await accept(stranger, pending.id)).status, 404);
    assert.equal((await remove(stranger, pending.id)).status, 404);
    assert.equal((await api(a, 'GET', profile(b))).status, 404);
    assert.deepEqual((await api(a, 'GET', base)).body, {
      friends: [],
      incoming: [],
      outgoing: [pending],
    });
    const incoming = (await api(b, 'GET', base)).body.incoming;
    assert.equal(incoming[0].user.id, a.id);
    assert.equal('online' in incoming[0], false);
    aSocket.disconnect();
    await presence(a, false);
    const pendingReconnect = nextEvent(aSocket, 'connect');
    aSocket.connect();
    await pendingReconnect;
    await presence(a, true);
    await pause(30);
    assert.deepEqual(presenceEvents, [[], [], []], 'Pending/unrelated users must receive no presence');
    const accepted = await changed(() => accept(b, pending.id), 200);
    assert.equal(accepted.status, 'ACCEPTED');
    assert.equal((await accept(b, pending.id)).status, 409);
    assert.equal((await send(a, b)).status, 409);
    const persisted = await prisma.friendship.findUniqueOrThrow({
      where: { id: pending.id },
    });
    const snapshot = (await api(a, 'GET', base)).body;
    assert.deepEqual(
      snapshot.friends.map((friend) => friend.user.id),
      [b.id],
    );
    assert.equal(snapshot.friends[0].online, true);
    assert.equal((await api(b, 'GET', base)).body.friends[0].user.id, a.id);
    const safe = (await api(a, 'GET', profile(b))).body;
    assert.deepEqual(safe, {
      id: b.id,
      full_name: 'Circle B',
      avatar_url: null,
      member_since: b.createdAt,
      connected_since: persisted.updatedAt.toISOString(),
      online: true,
    });
    assert.equal((await api(stranger, 'GET', profile(b))).status, 404);
    console.log(
      'PASS request, replay, acceptance, symmetric read, safe dates and private events',
    );

    const secondTab = await connect(a);
    await presence(a, true);
    aSocket.disconnect();
    await presence(a, true);
    await pause(30);
    assert.deepEqual(presenceEvents, [[], [], []], 'Extra tabs must not duplicate online transitions');
    const offline = nextEvent(bSocket, 'circle.presence');
    secondTab.disconnect();
    assert.deepEqual(await offline, { user_id: a.id, online: false });
    assert.equal((await api(b, 'GET', base)).body.friends[0].online, false);
    const restored = nextEvent(bSocket, 'circle.presence');
    const reconnected = nextEvent(aSocket, 'connect');
    aSocket.connect();
    await reconnected;
    assert.deepEqual(await restored, { user_id: a.id, online: true });
    assert.equal((await api(b, 'GET', base)).body.friends[0].online, true);
    assert.deepEqual(presenceEvents[2], [], 'Unrelated user must receive no accepted-friend presence');
    console.log('PASS accepted-friend live presence, multiple tabs, last disconnect, reconnect and REST snapshots');

    await changed(() => remove(a, pending.id), 204);
    assert.equal((await api(a, 'GET', profile(b))).status, 404);
    assert.equal((await remove(a, pending.id)).status, 404);
    const beforeRemoved = presenceEvents[1].length;
    aSocket.disconnect();
    await presence(a, false);
    const removedReconnect = nextEvent(aSocket, 'connect');
    aSocket.connect();
    await removedReconnect;
    await presence(a, true);
    await pause(30);
    assert.equal(presenceEvents[1].length, beforeRemoved, 'Removed friends must receive no further presence');
    console.log('PASS removed friend loses profile and live-presence access');
    const decline = await changed(() => send(a, b), 201);
    await changed(() => remove(b, decline.id), 204);
    const cancel = await changed(() => send(a, b), 201);
    await changed(() => remove(a, cancel.id), 204);
    assert.deepEqual(events, [Array(7).fill({}), Array(7).fill({}), []]);

    const raceDelivery = Promise.all(
      [aSocket, bSocket].map((s) => nextEvent(s, 'circle.changed')),
    );
    const race = await Promise.all([send(a, b), send(b, a)]);
    assert.deepEqual(race.map((result) => result.status).sort(), [201, 409]);
    await raceDelivery;
    assert.equal(
      await prisma.friendship.count({
        where: {
          OR: [
            { requesterId: a.id, addresseeId: b.id },
            { requesterId: b.id, addresseeId: a.id },
          ],
        },
      }),
      1,
    );
    const winner = race[0].status === 201 ? b : a;
    const raceId = race.find((result) => result.status === 201).body.id;
    await changed(() => accept(winner, raceId), 200);
    const third = await send(stranger, b);
    assert.equal(third.status, 201);
    assert.equal(
      platformMutations,
      0,
      'Circle writes must not invalidate global analytics',
    );
    console.log(
      'PASS decline, cancel, remove, no duplicate broadcasts and inverse request race',
    );

    const deletedSocket = nextEvent(bSocket, 'disconnect');
    const peerEvents = Promise.all(
      [aSocket, outsiderSocket].map((s) => nextEvent(s, 'circle.changed')),
    );
    const deleted = await api(admin, 'DELETE', '/admin/users/' + b.id);
    assert.equal(deleted.status, 204, JSON.stringify(deleted.body));
    await deletedSocket;
    assert.deepEqual(await peerEvents, [{}, {}]);
    assert.equal(await prisma.user.findUnique({ where: { id: b.id } }), null);
    assert.equal(
      await prisma.friendship.count({
        where: { OR: [{ requesterId: b.id }, { addresseeId: b.id }] },
      }),
      0,
    );
    assert.equal((await api(b, 'GET', base)).status, 401);
    assert.equal((await api(a, 'GET', '/users/me')).body.full_name, 'Circle A');
    assert.equal(
      (await api(a, 'PATCH', '/users/me', { full_name: 'Updated Circle A' }))
        .status,
      200,
    );
    console.log(
      'PASS account delete cascades pending/accepted rows, invalidates peers and revokes socket',
    );
    console.log('PASS existing own-profile read/update');
    if (process.env.CIRCLE_BROWSER === '1') {
      await require('./verify-circle-browser.cjs')({ app, prisma, jwt, url });
    }
  } finally {
    sockets.forEach((socket) => socket.disconnect());
    await prisma.user.deleteMany({ where: { id: { in: userIds } } });
    await app.close();
  }
}

verify().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
