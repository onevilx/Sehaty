jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { ForbiddenException } from '@nestjs/common';
import { WsException } from '@nestjs/websockets';
import { ChatGateway } from './chat.gateway';
import { ChatService } from './chat.service';
import { QueueService } from './queue.service';

const queueServiceMock = {
  getQueueSnapshot: jest.fn(),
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
    jest.clearAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ChatGateway,
        {
          provide: ChatService,
          useValue: chatServiceMock,
        },
        {
          provide: JwtService,
          useValue: jwtServiceMock,
        },
        {
          provide: QueueService,
          useValue: queueServiceMock,
        },
      ],
    }).compile();

    gateway = module.get<ChatGateway>(ChatGateway);
  });

  it('should be defined', () => {
    expect(gateway).toBeDefined();
  });

  it('allows an authorized doctor to join a resource queue room', async () => {
    const snapshot = {
      resource: {
        id: 'resource-1',
        name: 'Test Doctor',
        status: 'ONLINE',
        avgServiceMin: 15,
      },
      entries: [],
    };

    const client = {
      data: {
        user: {
          sub: 'doctor-1',
          email: 'doctor@sehaty.test',
          roles: ['doctor'],
        },
      },
      join: jest.fn().mockResolvedValue(undefined),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };

    queueServiceMock.getQueueSnapshot.mockResolvedValue(snapshot);

    await gateway.handleJoinQueue(client as never, {
      resourceId: 'resource-1',
    });

    expect(queueServiceMock.getQueueSnapshot).toHaveBeenCalledWith(
      {
        userId: 'doctor-1',
        roles: ['doctor'],
      },
      'resource-1',
    );

    expect(client.join).toHaveBeenCalledWith('resource:resource-1');

    expect(client.emit).toHaveBeenCalledWith('queue-snapshot', snapshot);

    expect(client.disconnect).not.toHaveBeenCalled();
  });

  it('allows an authorized receptionist to join a resource queue room', async () => {
    const snapshot = {
      resource: {
        id: 'resource-1',
        name: 'Test Doctor',
        status: 'ONLINE',
        avgServiceMin: 15,
      },
      entries: [],
    };

    const client = {
      data: {
        user: {
          sub: 'receptionist-1',
          email: 'receptionist@sehaty.test',
          roles: ['receptionist'],
        },
      },
      join: jest.fn().mockResolvedValue(undefined),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };

    queueServiceMock.getQueueSnapshot.mockResolvedValue(snapshot);

    await gateway.handleJoinQueue(client as never, {
      resourceId: 'resource-1',
    });

    expect(queueServiceMock.getQueueSnapshot).toHaveBeenCalledWith(
      {
        userId: 'receptionist-1',
        roles: ['receptionist'],
      },
      'resource-1',
    );

    expect(client.join).toHaveBeenCalledWith('resource:resource-1');

    expect(client.emit).toHaveBeenCalledWith('queue-snapshot', snapshot);
  });

  it('does not join a doctor to an unassigned resource queue', async () => {
    const client = {
      data: {
        user: {
          sub: 'doctor-2',
          email: 'other-doctor@sehaty.test',
          roles: ['doctor'],
        },
      },
      join: jest.fn().mockResolvedValue(undefined),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };

    queueServiceMock.getQueueSnapshot.mockRejectedValue(
      new ForbiddenException('You are not assigned to this resource queue'),
    );

    await expect(
      gateway.handleJoinQueue(client as never, {
        resourceId: 'resource-1',
      }),
    ).rejects.toThrow(WsException);

    expect(queueServiceMock.getQueueSnapshot).toHaveBeenCalledWith(
      {
        userId: 'doctor-2',
        roles: ['doctor'],
      },
      'resource-1',
    );
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('rejects a patient trying to join a resource queue room', async () => {
    const client = {
      data: {
        user: {
          sub: 'patient-1',
          email: 'patient@sehaty.test',
          roles: ['patient'],
        },
      },
      join: jest.fn().mockResolvedValue(undefined),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };

    await expect(
      gateway.handleJoinQueue(client as never, {
        resourceId: 'resource-1',
      }),
    ).rejects.toThrow(WsException);

    expect(queueServiceMock.getQueueSnapshot).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });

  it('disconnects an unauthenticated socket before joining a queue', async () => {
    const client = {
      data: {},
      join: jest.fn().mockResolvedValue(undefined),
      emit: jest.fn(),
      disconnect: jest.fn(),
    };

    await gateway.handleJoinQueue(client as never, {
      resourceId: 'resource-1',
    });

    expect(client.disconnect).toHaveBeenCalled();
    expect(queueServiceMock.getQueueSnapshot).not.toHaveBeenCalled();
    expect(client.join).not.toHaveBeenCalled();
    expect(client.emit).not.toHaveBeenCalled();
  });
});
