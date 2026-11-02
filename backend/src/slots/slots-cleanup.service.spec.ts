import { Test, TestingModule } from '@nestjs/testing';
import { PrismaService } from '../prisma/prisma.service';
import { SlotsCleanupService } from './slots-cleanup.service';

jest.mock('@nestjs/schedule', () => ({
  Cron: () => () => undefined,
  CronExpression: {
    EVERY_MINUTE: '* * * * *',
  },
}));

describe('SlotsCleanupService', () => {
  let service: SlotsCleanupService;

  const prismaMock = {
    slot: {
      updateMany: jest.fn(),
    },
  };

  beforeEach(async () => {
    jest.resetAllMocks();

    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SlotsCleanupService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<SlotsCleanupService>(SlotsCleanupService);
  });

  it('recovers expired held slots', async () => {
    prismaMock.slot.updateMany.mockResolvedValueOnce({ count: 2 });

    await service.recoverExpiredHolds();

    expect(prismaMock.slot.updateMany).toHaveBeenCalledWith({
      where: {
        status: 'HELD',
        holdExpiresAt: {
          lte: expect.any(Date),
        },
      },
      data: {
        status: 'AVAILABLE',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });
  });
});
