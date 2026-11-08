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

const queueServiceMock = {
  getQueueSnapshot: jest.fn(),
};

const resourcesServiceMock = {
  findDoctorResourceByUserId: jest.fn(),
};

function makeClient(userId: string, roles: string[]) {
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

    const module = await Test.createTestingModule({
      providers: [
        ChatGateway,
        { provide: ChatService, useValue: chatServiceMock },
        { provide: JwtService, useValue: jwtServiceMock },
        { provide: QueueService, useValue: queueServiceMock },
        { provide: ResourcesService, useValue: resourcesServiceMock },
      ],
    }).compile();

    gateway = module.get(ChatGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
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
});
