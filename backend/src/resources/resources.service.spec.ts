import { Test, TestingModule } from '@nestjs/testing';
import { ResourcesService } from './resources.service';
import { PrismaService } from '../prisma/prisma.service';

describe('ResourcesService', () => {
  let service: ResourcesService;
  const prismaMock = {
    slot: {
      findMany: jest.fn(),
    },
    resource: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        ResourcesService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<ResourcesService>(ResourcesService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
  it('reports an expired held slot as available', async () => {
    const startAt = new Date('2026-09-14T10:00:00.000Z');
    const endAt = new Date('2026-09-14T10:30:00.000Z');
    const expiredAt = new Date(Date.now() - 60_000);

    prismaMock.slot.findMany.mockResolvedValueOnce([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'HELD',
        holdExpiresAt: expiredAt,
      },
    ]);

    const result = await service.getSlots('resource-1', '2026-09-14');

    expect(result).toEqual([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'AVAILABLE',
      },
    ]);

    expect(result[0]).not.toHaveProperty('holdExpiresAt');
  });
  it('keeps an active held slot unavailable', async () => {
    const startAt = new Date('2026-09-14T10:00:00.000Z');
    const endAt = new Date('2026-09-14T10:30:00.000Z');
    const expiresAt = new Date(Date.now() + 60_000);

    prismaMock.slot.findMany.mockResolvedValueOnce([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'HELD',
        holdExpiresAt: expiresAt,
      },
    ]);

    const result = await service.getSlots('resource-1', '2026-09-14');

    expect(result).toEqual([
      {
        id: 'slot-1',
        resourceId: 'resource-1',
        startAt,
        endAt,
        status: 'HELD',
      },
    ]);

    expect(result[0]).not.toHaveProperty('holdExpiresAt');
  });
});
