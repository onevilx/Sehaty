jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { Test, TestingModule } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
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
  };

  const jwtServiceMock = {
    verifyAsync: jest.fn(),
  };

  beforeEach(async () => {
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
});
