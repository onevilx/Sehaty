jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ForbiddenException, NotFoundException } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { QueueService } from './queue.service';
import { ResourcesService } from '../resources/resources.service';
import { PermissionsService } from '../auth/permissions.service';

const queueServiceMock = {
  getQueueSnapshot: jest.fn(),
};

const resourcesServiceMock = {
  findDoctorResourceByUserId: jest.fn(),
};

const permissionsServiceMock = {
  assertAll: jest.fn(),
};

const fetchSocketsMock = jest.fn();
const roomEmitMock = jest.fn();
const serverInMock = jest.fn(() => ({ fetchSockets: fetchSocketsMock }));
const serverToMock = jest.fn(() => ({ emit: roomEmitMock }));
const currentRoles = new Map<string, string[]>();

function makeClient(userId: string, roles: string[]) {
  currentRoles.set(userId, roles);
  return {
    data: {
      user: {
        sub: userId,
        email: 'user@sehaty.test',
        roles,
      },
    },
    join: jest.fn().mockResolvedValue(undefined),
    emit: jest.fn(),
    disconnect: jest.fn(),
  };
}

const snapshot = {
  resource: {
    id: 'resource-1',
    name: 'Test Doctor',
    status: 'ONLINE',
    avgServiceMin: 15,
  },
  entries: [],
};

describe('ChatGateway', () => {
  let gateway: ChatGateway;

  const chatServiceMock = {
    getHistory: jest.fn(),
    sendMessage: jest.fn(),
    assertCanAccessBooking: jest.fn(),
  };

  const jwtServiceMock = {
    verifyAsync: jest.fn(),
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    currentRoles.clear();
    permissionsServiceMock.assertAll.mockImplementation((userId: string) =>
      Promise.resolve({
        id: userId,
        email: `${userId}@sehaty.test`,
        roles: currentRoles.get(userId) ?? [],
      }),
    );
    serverInMock.mockImplementation(() => ({
      fetchSockets: fetchSocketsMock,
    }));
    serverToMock.mockImplementation(() => ({ emit: roomEmitMock }));

    const module = await Test.createTestingModule({
      providers: [
        ChatGateway,
        { provide: ChatService, useValue: chatServiceMock },
        { provide: JwtService, useValue: jwtServiceMock },
        { provide: QueueService, useValue: queueServiceMock },
        { provide: ResourcesService, useValue: resourcesServiceMock },
        { provide: PermissionsService, useValue: permissionsServiceMock },
      ],
    }).compile();

    gateway = module.get(ChatGateway);
    gateway.server = {
      in: serverInMock,
      to: serverToMock,
    } as never;
    fetchSocketsMock.mockResolvedValue([]);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  function handshake(client: unknown) {
    return new Promise<void>((resolve, reject) => {
      gateway.afterInit({
        use: (middleware: Function) =>
          middleware(client, (error?: Error) =>
            error ? reject(error) : resolve(),
          ),
      } as never);
    });
  }

  it('reconnects with current account roles instead of old JWT role claims', async () => {
    const client = makeClient('former-staff', ['patient']);
    const connection = {
      ...client,
      handshake: { auth: { token: 'still-valid' } },
    };
    jwtServiceMock.verifyAsync.mockResolvedValue({
      sub: 'former-staff',
      email: 'old@test',
      roles: ['receptionist'],
    });
    await handshake(connection);
    expect(permissionsServiceMock.assertAll).toHaveBeenCalledWith(
      'former-staff',
      [],
    );
    expect(connection.data.user.roles).toEqual(['patient']);
    expect(connection.join).toHaveBeenCalledWith('user:former-staff');
  });

  it('does not grant a personal room when the account lookup fails on reconnect', async () => {
    const client = makeClient('deleted', []);
    const connection = {
      ...client,
      handshake: { auth: { token: 'still-valid' } },
    };
    jwtServiceMock.verifyAsync.mockResolvedValue({
      sub: 'deleted',
      email: 'old@test',
      roles: ['admin'],
    });
    permissionsServiceMock.assertAll.mockRejectedValue(
      new NotFoundException('Account removed'),
    );
    await expect(handshake(connection)).rejects.toThrow('Unauthorized');
    expect(connection.join).not.toHaveBeenCalled();
  });

  it('does not accept a connection before its current-account lookup finishes', async () => {
    const client = {
      ...makeClient('patient-1', ['patient']),
      handshake: { auth: { token: 'valid' } },
    };
    jwtServiceMock.verifyAsync.mockResolvedValue({
      sub: 'patient-1',
      email: 'a@test',
      roles: ['patient'],
    });
    let finish!: (value: unknown) => void;
    permissionsServiceMock.assertAll.mockImplementation(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    let accepted = false;
    const pending = handshake(client).then(() => {
      accepted = true;
    });
    await Promise.resolve();
    expect(accepted).toBe(false);
    expect(client.join).not.toHaveBeenCalled();
    finish({ id: 'patient-1', email: 'a@test', roles: ['patient'] });
    await pending;
    expect(accepted).toBe(true);
    expect(client.join).toHaveBeenCalledWith('user:patient-1');
  });

  it('allows a doctor to join their linked resource', async () => {
    const client = makeClient('doctor-1', ['doctor']);

    resourcesServiceMock.findDoctorResourceByUserId.mockResolvedValue({
      id: 'resource-1',
    });
    queueServiceMock.getQueueSnapshot.mockResolvedValue(snapshot);

    await gateway.handleJoinQueue(client as never, {
      resourceId: 'resource-1',
    });

    expect(
      resourcesServiceMock.findDoctorResourceByUserId,
    ).toHaveBeenCalledWith('doctor-1');

    expect(queueServiceMock.getQueueSnapshot).toHaveBeenCalledWith(
      { userId: 'doctor-1', roles: ['doctor'] },
      'resource-1',
    );
    expect(client.join).toHaveBeenCalledWith('resource:resource-1');
    expect(client.emit).toHaveBeenCalledWith('queue-snapshot', snapshot);
    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('rejects a doctor requesting another resource', async () => {
    const client = makeClient('doctor-1', ['doctor']);

    resourcesServiceMock.findDoctorResourceByUserId.mockResolvedValue({
      id: 'resource-1',
    });

    await expect(
      gateway.handleJoinQueue(client as never, {
        resourceId: 'resource-2',
      }),
    ).rejects.toThrow(WsException);

    expect(queueServiceMock.getQueueSnapshot).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('denies doctor access when the resource lookup fails', async () => {
    const client = makeClient('doctor-1', ['doctor']);

    resourcesServiceMock.findDoctorResourceByUserId.mockRejectedValue(
      new NotFoundException('No doctor resource is assigned to this account'),
    );

    await expect(
      gateway.handleJoinQueue(client as never, {
        resourceId: 'resource-1',
      }),
    ).rejects.toThrow(WsException);

    expect(queueServiceMock.getQueueSnapshot).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it.each([
    { roles: ['admin'] },
    { roles: ['receptionist'] },
    { roles: ['admin', 'doctor'] },
    { roles: ['receptionist', 'doctor'] },
  ])('preserves staff access for $roles', async ({ roles }) => {
    const client = makeClient('staff-1', roles);
    queueServiceMock.getQueueSnapshot.mockResolvedValue(snapshot);

    await gateway.handleJoinQueue(client as never, {
      resourceId: 'resource-1',
    });

    expect(
      resourcesServiceMock.findDoctorResourceByUserId,
    ).not.toHaveBeenCalled();

    expect(queueServiceMock.getQueueSnapshot).toHaveBeenCalledWith(
      { userId: 'staff-1', roles },
      'resource-1',
    );
    expect(client.join).toHaveBeenCalledWith('resource:resource-1');
    expect(client.emit).toHaveBeenCalledWith('queue-snapshot', snapshot);
  });

  it('does not join a room when the queue service denies access', async () => {
    const client = makeClient('doctor-1', ['doctor']);
    resourcesServiceMock.findDoctorResourceByUserId.mockResolvedValue({
      id: 'resource-1',
    });
    queueServiceMock.getQueueSnapshot.mockRejectedValue(
      new ForbiddenException('You are not assigned to this resource queue'),
    );

    await expect(
      gateway.handleJoinQueue(client as never, { resourceId: 'resource-1' }),
    ).rejects.toThrow(WsException);

    expect(queueServiceMock.getQueueSnapshot).toHaveBeenCalledWith(
      { userId: 'doctor-1', roles: ['doctor'] },
      'resource-1',
    );
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('rejects a patient requesting queue access', async () => {
    const client = makeClient('patient-1', ['patient']);

    await expect(
      gateway.handleJoinQueue(client as never, {
        resourceId: 'resource-1',
      }),
    ).rejects.toThrow(WsException);

    expect(
      resourcesServiceMock.findDoctorResourceByUserId,
    ).not.toHaveBeenCalled();

    expect(queueServiceMock.getQueueSnapshot).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('disconnects an unauthenticated socket', async () => {
    const client = {
      data: {},
      join: jest.fn(),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };

    await gateway.handleJoinQueue(client as never, {
      resourceId: 'resource-1',
    });

    expect(client.disconnect).toHaveBeenCalled();
    expect(
      resourcesServiceMock.findDoctorResourceByUserId,
    ).not.toHaveBeenCalled();
    expect(queueServiceMock.getQueueSnapshot).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('evicts a socket whose current chat permission was removed before broadcasting', async () => {
    const client = makeClient('patient-1', ['patient']);
    const authorizedSocket = {
      data: {
        user: {
          sub: 'patient-1',
          email: 'patient@sehaty.test',
          roles: ['patient'],
        },
      },
      leave: jest.fn(),
    };
    const removedSocket = {
      data: {
        user: {
          sub: 'removed-staff',
          email: 'removed@sehaty.test',
          roles: ['receptionist'],
        },
      },
      leave: jest.fn(),
    };
    const message = {
      id: 'message-1',
      bookingId: 'booking-1',
      sessionId: 'session-1',
      senderId: 'patient-1',
      text: 'Hello',
      kind: 'text',
      sentAt: new Date(),
    };

    chatServiceMock.sendMessage.mockResolvedValue(message);
    fetchSocketsMock.mockResolvedValue([authorizedSocket, removedSocket]);
    currentRoles.set('patient-1', ['patient']);
    currentRoles.set('removed-staff', ['receptionist']);
    permissionsServiceMock.assertAll.mockImplementation((userId: string) =>
      userId === 'removed-staff'
        ? Promise.reject(new ForbiddenException())
        : Promise.resolve({
            id: userId,
            email: `${userId}@sehaty.test`,
            roles: currentRoles.get(userId) ?? [],
          }),
    );
    chatServiceMock.assertCanAccessBooking.mockResolvedValue({
      id: 'booking-1',
    });

    await gateway.handleSendChatMessage(client as never, {
      bookingId: 'booking-1',
      text: 'Hello',
      kind: 'text',
    });

    expect(serverInMock).toHaveBeenCalledWith('booking:booking-1');
    expect(removedSocket.leave).toHaveBeenCalledWith('booking:booking-1');
    expect(authorizedSocket.leave).not.toHaveBeenCalled();
    expect(serverToMock).toHaveBeenCalledWith('booking:booking-1');
    expect(roomEmitMock).toHaveBeenCalledWith('chat-message', message);
  });

  it('disconnects existing sockets when clinic membership access changes', async () => {
    const socket = { disconnect: jest.fn() };
    fetchSocketsMock.mockResolvedValue([socket]);

    await gateway.handleClinicMemberAccessChanged({
      clinicId: 'clinic-1',
      userId: 'staff-1',
    });

    expect(serverInMock).toHaveBeenCalledWith('user:staff-1');
    expect(socket.disconnect).toHaveBeenCalledWith(true);
  });

  it('uses current database roles instead of cached socket roles', async () => {
    const client = makeClient('staff-1', ['receptionist']);
    currentRoles.set('staff-1', ['patient']);

    await expect(
      gateway.handleJoinQueue(client as never, { resourceId: 'resource-1' }),
    ).rejects.toThrow(WsException);

    expect(permissionsServiceMock.assertAll).toHaveBeenCalledWith('staff-1', [
      { action: 'read', resource: 'queue' },
    ]);
    expect(queueServiceMock.getQueueSnapshot).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalledWith('resource:resource-1');
  });

  it('rejects a protected message after chat permission is removed', async () => {
    const client = makeClient('staff-1', ['receptionist']);
    permissionsServiceMock.assertAll.mockRejectedValue(
      new ForbiddenException('Permission removed'),
    );

    await expect(
      gateway.handleSendChatMessage(client as never, {
        bookingId: 'booking-1',
        text: 'This must not be saved',
        kind: 'text',
      }),
    ).rejects.toThrow(WsException);

    expect(permissionsServiceMock.assertAll).toHaveBeenCalledWith('staff-1', [
      { action: 'create', resource: 'chat' },
    ]);
    expect(chatServiceMock.sendMessage).not.toHaveBeenCalled();
    expect(roomEmitMock).not.toHaveBeenCalled();
  });

  it('does not join a restricted chat room after read permission is removed', async () => {
    const client = makeClient('staff-1', ['receptionist']);
    permissionsServiceMock.assertAll.mockRejectedValue(
      new ForbiddenException('Permission removed'),
    );

    await expect(
      gateway.handleJoinChat(client as never, { bookingId: 'booking-1' }),
    ).rejects.toThrow(WsException);

    expect(permissionsServiceMock.assertAll).toHaveBeenCalledWith('staff-1', [
      { action: 'read', resource: 'chat' },
    ]);
    expect(chatServiceMock.getHistory).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalledWith('booking:booking-1');
  });

  it('disconnects already-connected sockets after role permissions change', async () => {
    const firstSocket = { disconnect: jest.fn() };
    const secondSocket = { disconnect: jest.fn() };
    fetchSocketsMock
      .mockResolvedValueOnce([firstSocket])
      .mockResolvedValueOnce([secondSocket]);

    await gateway.handleAuthorizationChanged({
      userIds: ['staff-1', 'staff-2'],
    });

    expect(serverInMock).toHaveBeenCalledWith('user:staff-1');
    expect(serverInMock).toHaveBeenCalledWith('user:staff-2');
    expect(firstSocket.disconnect).toHaveBeenCalledWith(true);
    expect(secondSocket.disconnect).toHaveBeenCalledWith(true);
  });
});
