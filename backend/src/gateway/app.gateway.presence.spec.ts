jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import type { AddressInfo } from 'node:net';
import { once } from 'node:events';
import type { INestApplication } from '@nestjs/common';
import { Logger, UnauthorizedException } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2, EventEmitterModule } from '@nestjs/event-emitter';
import { io, type Socket as ClientSocket } from 'socket.io-client';
import { AppGateway, CirclePresenceAccess } from './app.gateway';
import { ChatGateway } from '../reception/chat.gateway';
import { ChatService } from '../reception/chat.service';
import { QueueService } from '../reception/queue.service';
import { ResourcesService } from '../resources/resources.service';
import { PermissionsService } from '../auth/permissions.service';
import { AUTHORIZATION_CHANGED_EVENT } from '../auth/authorization.events';
import { CLINIC_MEMBER_ACCESS_CHANGED_EVENT } from '../clinics/clinic-member.events';

describe('Circle presence lookup', () => {
  const fetchSockets = jest.fn();
  const inRooms = jest.fn(() => ({ fetchSockets }));
  let gateway: AppGateway;

  function socket(userId?: string, rooms: string[] = [], exp?: number) {
    return {
      data: userId ? { user: { sub: userId, exp } } : {},
      rooms: new Set(rooms),
    };
  }

  beforeEach(() => {
    jest.clearAllMocks();
    gateway = new AppGateway({} as never);
    gateway.server = { in: inRooms } as never;
    fetchSockets.mockResolvedValue([]);
  });

  it('returns no users when none are connected', async () => {
    await expect(gateway.getOnlineUserIds(['alice', 'bob'])).resolves.toEqual(
      [],
    );
    expect(inRooms).toHaveBeenCalledWith(['user:alice', 'user:bob']);
  });

  it('returns each requested identity once across multiple tabs', async () => {
    fetchSockets.mockResolvedValue([
      socket('alice', ['user:alice']),
      socket('alice', ['user:alice']),
      socket('bob', ['user:bob']),
      socket('outsider', ['user:outsider']),
    ]);
    await expect(
      gateway.getOnlineUserIds(['bob', 'alice', 'bob', 'offline']),
    ).resolves.toEqual(['bob', 'alice']);
    expect(inRooms).toHaveBeenCalledWith([
      'user:bob',
      'user:alice',
      'user:offline',
    ]);
  });

  it('does not trust personal-room membership without the verified identity', async () => {
    fetchSockets.mockResolvedValue([
      socket(undefined, ['user:alice']),
      socket('outsider', ['user:alice']),
      socket('alice', ['user:outsider']),
    ]);
    await expect(gateway.getOnlineUserIds(['alice'])).resolves.toEqual([]);
  });

  it('excludes expired identities even before their disconnect timer runs', async () => {
    fetchSockets.mockResolvedValue([
      socket('alice', ['user:alice'], Date.now() / 1000 - 1),
      socket('bob', ['user:bob'], Date.now() / 1000 + 60),
    ]);
    await expect(gateway.getOnlineUserIds(['alice', 'bob'])).resolves.toEqual([
      'bob',
    ]);
  });

  it('does not query the adapter for an empty authorized peer list', async () => {
    await expect(gateway.getOnlineUserIds(['', ''])).resolves.toEqual([]);
    expect(inRooms).not.toHaveBeenCalled();
  });

  it('returns no online users before the gateway is initialized', async () => {
    const uninitialized = new AppGateway({} as never);
    await expect(uninitialized.getOnlineUserIds(['alice'])).resolves.toEqual(
      [],
    );
  });

  it('fails closed when presence cannot be queried', async () => {
    const logger = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    try {
      fetchSockets.mockRejectedValueOnce(new Error('Adapter unavailable'));
      await expect(gateway.getOnlineUserIds(['alice'])).resolves.toEqual([]);
      expect(logger).toHaveBeenCalledWith(
        'Could not resolve authenticated Circle presence',
      );
    } finally {
      logger.mockRestore();
    }
  });
});

// Real Nest + Socket.IO connections exercise both gateways on the same namespace.
// Only token verification and account persistence are substituted for isolation.
describe('Circle presence through the shared authenticated namespace', () => {
  let app: INestApplication;
  let gateway: AppGateway;
  let events: EventEmitter2;
  let url: string;
  let clients: ClientSocket[];
  const users = new Set<string>();
  const accepted = new Set<string>();
  const pair = (a: string, b: string) => [a, b].sort().join(':');

  async function waitForPresence(expected: string[]) {
    const deadline = Date.now() + 2000;
    do {
      const actual = await gateway.getOnlineUserIds(['alice', 'bob']);
      if (JSON.stringify(actual) === JSON.stringify(expected)) return;
      await new Promise((resolve) => setTimeout(resolve, 10));
    } while (Date.now() < deadline);
    expect(await gateway.getOnlineUserIds(['alice', 'bob'])).toEqual(expected);
  }

  function client(token?: string, extraAuth: Record<string, unknown> = {}) {
    const connection = io(url, {
      autoConnect: false,
      reconnection: false,
      transports: ['websocket'],
      auth: { token, ...extraAuth },
      forceNew: true,
    });
    clients.push(connection);
    return connection;
  }

  async function connect(token = 'valid:alice') {
    const connection = client(token);
    const connected = once(connection, 'connect');
    connection.connect();
    await connected;
    return connection;
  }

  beforeAll(async () => {
    const module = await Test.createTestingModule({
      imports: [EventEmitterModule.forRoot()],
      providers: [
        AppGateway,
        ChatGateway,
        {
          provide: CirclePresenceAccess,
          useValue: {
            findAcceptedFriendIds: async (id: string) =>
              [...users].filter((peer) => accepted.has(pair(id, peer))),
            isAcceptedFriend: async (id: string, peer: string) =>
              accepted.has(pair(id, peer)),
          },
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: async (token: string) => {
              const expiring = token === 'expiring:alice';
              if (!token.startsWith('valid:') && !expiring) {
                throw new Error('Invalid token');
              }
              return {
                sub: expiring ? 'alice' : token.slice(6),
                email: 'circle@sehaty.test',
                roles: ['patient'],
                exp: expiring
                  ? Date.now() / 1000 + 0.15
                  : Math.floor(Date.now() / 1000) + 60,
              };
            },
          },
        },
        {
          provide: PermissionsService,
          useValue: {
            assertAll: async (id: string) => {
              if (!users.has(id)) throw new UnauthorizedException();
              return { id, email: 'circle@sehaty.test', roles: ['patient'] };
            },
          },
        },
        { provide: ChatService, useValue: {} },
        { provide: QueueService, useValue: {} },
        { provide: ResourcesService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication({ logger: false });
    await app.listen(0, '127.0.0.1');
    gateway = app.get(AppGateway);
    events = app.get(EventEmitter2);
    url = `http://127.0.0.1:${(app.getHttpServer().address() as AddressInfo).port}`;
  });

  beforeEach(() => {
    clients = [];
    users.clear();
    users.add('alice');
    users.add('bob');
    users.add('pending');
    users.add('outsider');
    accepted.clear();
  });

  afterEach(async () => {
    for (const connection of clients) connection.disconnect();
    await waitForPresence([]);
  });

  afterAll(async () => {
    await app?.close();
  });

  it('counts authenticated connections, keeps a second tab online, and restores presence after reconnect', async () => {
    const first = await connect();
    await waitForPresence(['alice']);
    const second = await connect();
    await waitForPresence(['alice']);
    first.disconnect();
    await waitForPresence(['alice']);
    second.disconnect();
    await waitForPresence([]);
    await connect();
    await waitForPresence(['alice']);
  });

  it('keeps separate identities independent', async () => {
    const alice = await connect();
    await connect('valid:bob');
    await waitForPresence(['alice', 'bob']);
    alice.disconnect();
    await waitForPresence(['bob']);
  });

  it('goes offline when the existing token-expiry timer disconnects the last tab', async () => {
    const connection = await connect('expiring:alice');
    const disconnected = once(connection, 'disconnect');
    await waitForPresence(['alice']);
    await disconnected;
    await waitForPresence([]);
  });

  it.each([undefined, 'invalid', 'expired'])(
    'does not count a rejected handshake (%s)',
    async (token) => {
      const connection = client(token);
      const rejected = once(connection, 'connect_error');
      connection.connect();
      const [error] = await rejected;
      expect(error.message).toBe('Unauthorized');
      expect(connection.connected).toBe(false);
      await waitForPresence([]);
    },
  );

  it('ignores client-selected identity and exposes no presence query event', async () => {
    const connection = client('valid:alice', { userId: 'bob' });
    const connected = once(connection, 'connect');
    connection.connect();
    await connected;
    connection.emit('auth', { userId: 'bob' });
    connection.emit('join-room', 'user:bob');
    await expect(
      connection.timeout(50).emitWithAck('getOnlineUserIds', ['bob']),
    ).rejects.toThrow();
    await waitForPresence(['alice']);
  });

  it.each([
    [AUTHORIZATION_CHANGED_EVENT, { userIds: ['alice'] }],
    [CLINIC_MEMBER_ACCESS_CHANGED_EVENT, { userId: 'alice' }],
  ])(
    'honors existing access-revocation disconnects (%s)',
    async (event, payload) => {
      const connection = await connect();
      const disconnected = once(connection, 'disconnect');
      await events.emitAsync(event as string, payload);
      await disconnected;
      await waitForPresence([]);
    },
  );

  it('does not restore presence when a deleted account reconnects with an old token', async () => {
    const connection = await connect();
    users.delete('alice');
    connection.disconnect();
    await waitForPresence([]);
    const rejected = once(connection, 'connect_error');
    connection.connect();
    const [error] = await rejected;
    expect(error.message).toBe('Unauthorized');
    await waitForPresence([]);
  });

  it('delivers minimal transitions only to accepted friends, across tabs and reconnects', async () => {
    accepted.add(pair('alice', 'bob'));
    const bob = await connect('valid:bob');
    const pending = await connect('valid:pending');
    const outsider = await connect('valid:outsider');
    const bobEvents: unknown[] = [];
    const pendingEvents: unknown[] = [];
    const outsiderEvents: unknown[] = [];
    bob.on('circle.presence', (event) => bobEvents.push(event));
    pending.on('circle.presence', (event) => pendingEvents.push(event));
    outsider.on('circle.presence', (event) => outsiderEvents.push(event));

    const online = once(bob, 'circle.presence');
    const alice = await connect();
    expect(await online).toEqual([{ user_id: 'alice', online: true }]);
    const second = await connect();
    await gateway.notifyPresenceChange('alice');
    alice.disconnect();
    await waitForPresence(['alice', 'bob']);
    await gateway.notifyPresenceChange('alice');
    const offline = once(bob, 'circle.presence');
    second.disconnect();
    expect(await offline).toEqual([{ user_id: 'alice', online: false }]);
    const reconnected = once(bob, 'circle.presence');
    await connect();
    expect(await reconnected).toEqual([{ user_id: 'alice', online: true }]);
    expect(bobEvents).toEqual([
      { user_id: 'alice', online: true },
      { user_id: 'alice', online: false },
      { user_id: 'alice', online: true },
    ]);
    expect(pendingEvents).toEqual([]);
    expect(outsiderEvents).toEqual([]);
  });

  it('stops presence delivery after an accepted friendship is removed', async () => {
    accepted.add(pair('alice', 'bob'));
    const bob = await connect('valid:bob');
    const received: unknown[] = [];
    bob.on('circle.presence', (event) => received.push(event));
    const online = once(bob, 'circle.presence');
    const alice = await connect();
    await online;
    accepted.delete(pair('alice', 'bob'));
    alice.disconnect();
    await waitForPresence(['bob']);
    await gateway.notifyPresenceChange('alice');
    await connect();
    await gateway.notifyPresenceChange('alice');
    await new Promise((resolve) => setTimeout(resolve, 30));
    expect(received).toEqual([{ user_id: 'alice', online: true }]);
  });

  it('sends offline after JWT expiry through the existing shared gateway timer', async () => {
    accepted.add(pair('alice', 'bob'));
    const bob = await connect('valid:bob');
    const online = once(bob, 'circle.presence');
    await connect('expiring:alice');
    expect(await online).toEqual([{ user_id: 'alice', online: true }]);
    expect(await once(bob, 'circle.presence')).toEqual([
      { user_id: 'alice', online: false },
    ]);
  });

  it.each([
    [AUTHORIZATION_CHANGED_EVENT, { userIds: ['alice'] }],
    [CLINIC_MEMBER_ACCESS_CHANGED_EVENT, { userId: 'alice' }],
  ])(
    'sends offline after all tabs are revoked (%s)',
    async (event, payload) => {
      accepted.add(pair('alice', 'bob'));
      const bob = await connect('valid:bob');
      const online = once(bob, 'circle.presence');
      await connect();
      await online;
      await connect();
      const offline = once(bob, 'circle.presence');
      await events.emitAsync(event as string, payload);
      expect(await offline).toEqual([{ user_id: 'alice', online: false }]);
      await waitForPresence(['bob']);
    },
  );
});

describe('Circle presence authorization and delivery failures', () => {
  const permissions = { assertAll: jest.fn() };
  const access = {
    findAcceptedFriendIds: jest.fn(),
    isAcceptedFriend: jest.fn(),
  };
  const send = jest.fn();
  const sockets = new Map<string, any[]>();
  const fetchSockets = jest.fn(async (rooms: string | string[]) => [
    ...new Set([rooms].flat().flatMap((room) => sockets.get(room) ?? [])),
  ]);
  let gateway: AppGateway;
  let logs: jest.SpyInstance;
  const socket = (userId: string, exp = Date.now() / 1000 + 60) => ({
    data: { user: { sub: userId, exp } },
    rooms: new Set([`user:${userId}`]),
    emit: send,
  });

  beforeEach(() => {
    jest.clearAllMocks();
    logs = jest.spyOn(Logger.prototype, 'error').mockImplementation();
    sockets.clear();
    sockets.set('user:alice', [socket('alice')]);
    sockets.set('user:bob', [socket('bob')]);
    permissions.assertAll.mockResolvedValue({ id: 'bob' });
    access.findAcceptedFriendIds.mockResolvedValue(['bob']);
    access.isAcceptedFriend.mockResolvedValue(true);
    gateway = new AppGateway(permissions as never, access);
    gateway.server = {
      in: (rooms: string | string[]) => ({
        fetchSockets: () => fetchSockets(rooms),
      }),
    } as never;
  });
  afterEach(() => logs.mockRestore());

  it('rechecks the relationship after lookup and before delivery', async () => {
    access.isAcceptedFriend.mockResolvedValue(false);
    await gateway.notifyPresenceChange('alice');
    expect(access.findAcceptedFriendIds).toHaveBeenCalledWith('alice');
    expect(access.isAcceptedFriend).toHaveBeenCalledWith('alice', 'bob');
    expect(send).not.toHaveBeenCalled();
  });

  it('deduplicates recipient IDs and never sends to self', async () => {
    access.findAcceptedFriendIds.mockResolvedValue(['bob', 'alice', '', 'bob']);
    await gateway.notifyPresenceChange('alice');
    await gateway.notifyPresenceChange('alice');
    expect(send).toHaveBeenCalledTimes(1);
    expect(send).toHaveBeenCalledWith('circle.presence', {
      user_id: 'alice',
      online: true,
    });
  });

  it('does not leak through an expired or mismatched recipient socket', async () => {
    sockets.set('user:bob', [
      socket('bob', Date.now() / 1000 - 1),
      socket('outsider'),
      { data: {}, rooms: new Set(['user:bob']), emit: send },
    ]);
    await gateway.notifyPresenceChange('alice');
    expect(send).not.toHaveBeenCalled();
  });

  it('fails closed for a deleted recipient and continues for other friends', async () => {
    access.findAcceptedFriendIds.mockResolvedValue(['deleted', 'bob']);
    permissions.assertAll.mockImplementation(async (id) => {
      if (id === 'deleted') throw new UnauthorizedException();
      return { id };
    });
    await gateway.notifyPresenceChange('alice');
    expect(send).toHaveBeenCalledTimes(1);
    expect(access.isAcceptedFriend).not.toHaveBeenCalledWith(
      'alice',
      'deleted',
    );
  });

  it('does not turn an adapter failure into a false offline broadcast', async () => {
    await gateway.notifyPresenceChange('alice');
    send.mockClear();
    fetchSockets.mockRejectedValueOnce(new Error('Adapter down'));
    await expect(
      gateway.notifyPresenceChange('alice'),
    ).resolves.toBeUndefined();
    expect(send).not.toHaveBeenCalled();
    sockets.delete('user:alice');
    await gateway.notifyPresenceChange('alice');
    expect(send).toHaveBeenCalledWith('circle.presence', {
      user_id: 'alice',
      online: false,
    });
  });

  it('does not publish or cache an unauthorized transition on lookup failure', async () => {
    access.findAcceptedFriendIds.mockRejectedValueOnce(new Error('DB down'));
    await gateway.notifyPresenceChange('alice');
    expect(send).not.toHaveBeenCalled();
    await gateway.notifyPresenceChange('alice');
    expect(send).toHaveBeenCalledTimes(1);
  });

  it('serializes a disconnect while an online lookup is still pending', async () => {
    let release!: (ids: string[]) => void;
    let started!: () => void;
    const queryStarted = new Promise<void>((resolve) => {
      started = resolve;
    });
    access.findAcceptedFriendIds.mockImplementationOnce(() => {
      started();
      return new Promise((resolve) => {
        release = resolve;
      });
    });
    const online = gateway.notifyPresenceChange('alice');
    await queryStarted;
    sockets.delete('user:alice');
    const offline = gateway.notifyPresenceChange('alice');
    release(['bob']);
    await Promise.all([online, offline]);
    expect(send.mock.calls.map(([, payload]) => payload.online)).toEqual([
      true,
      false,
    ]);
    expect((gateway as any).presenceUpdates.size).toBe(0);
    expect((gateway as any).publishedOnlineUsers.size).toBe(0);
  });

  it('disables delivery explicitly when the Friendship provider is missing', async () => {
    const warn = jest.spyOn(Logger.prototype, 'warn').mockImplementation();
    try {
      const unconfigured = new AppGateway(permissions as never);
      unconfigured.server = gateway.server;
      await unconfigured.notifyPresenceChange('alice');
      await unconfigured.notifyPresenceChange('alice');
      expect(warn).toHaveBeenCalledTimes(1);
      expect(fetchSockets).not.toHaveBeenCalled();
      expect(send).not.toHaveBeenCalled();
    } finally {
      warn.mockRestore();
    }
  });
});
