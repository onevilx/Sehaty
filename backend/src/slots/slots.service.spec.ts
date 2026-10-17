import { Test, TestingModule } from '@nestjs/testing';
import { SlotsService } from './slots.service';
import { PrismaService } from '../prisma/prisma.service';
import { ConflictException, ForbiddenException } from '@nestjs/common';

describe('SlotsService', () => {
  let service: SlotsService;

  const prismaMock = {
    slot: {
      updateMany: jest.fn(),
    },
  };
  beforeEach(async () => {
    jest.resetAllMocks();
    const module: TestingModule = await Test.createTestingModule({
      providers: [
        SlotsService,
        {
          provide: PrismaService,
          useValue: prismaMock,
        },
      ],
    }).compile();

    service = module.get<SlotsService>(SlotsService);
  });

  it('should be defined', () => {
    expect(service).toBeDefined();
  });
  it('holds an available slot', async () => {
    prismaMock.slot.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    const result = await service.hold('slot-1', 'user-1');

    expect(result).toMatchObject({
      id: 'slot-1',
      status: 'HELD',
    });

    expect(result.holdToken).toMatch(/^[0-9a-f]{64}$/);
    expect(result.holdExpiresAt).toBeInstanceOf(Date);
  });
  it('rejects a slot that is not available', async () => {
    prismaMock.slot.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 0 });

    await expect(service.hold('slot-1', 'user-1')).rejects.toThrow(
      ConflictException,
    );
  });
  it('releases a slot for the matching owner and token', async () => {
    const holdToken = 'a'.repeat(64);

    prismaMock.slot.updateMany.mockResolvedValueOnce({ count: 1 });

    const result = await service.release('slot-1', 'user-1', holdToken);

    expect(result).toEqual({
      id: 'slot-1',
      status: 'AVAILABLE',
    });

    expect(prismaMock.slot.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'slot-1',
        status: 'HELD',
        heldByUserId: 'user-1',
        holdToken,
      },
      data: {
        status: 'AVAILABLE',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });
  });
  it('rejects an unauthorized release', async () => {
    const holdToken = 'b'.repeat(64);

    prismaMock.slot.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.release('slot-1', 'wrong-user', holdToken),
    ).rejects.toThrow(ForbiddenException);
  });
  it('books a valid held slot', async () => {
    const holdToken = 'c'.repeat(64);

    prismaMock.slot.updateMany.mockResolvedValueOnce({ count: 1 });

    const result = await service.book('slot-1', 'user-1', holdToken);

    expect(result).toEqual({
      id: 'slot-1',
      status: 'BOOKED',
    });

    expect(prismaMock.slot.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'slot-1',
        status: 'HELD',
        heldByUserId: 'user-1',
        holdToken,
        holdExpiresAt: {
          gt: expect.any(Date),
        },
        startAt: {
          gt: expect.any(Date),
        },
        resource: {
          status: 'ONLINE',
        },
      },
      data: {
        status: 'BOOKED',
        heldByUserId: null,
        holdToken: null,
        holdExpiresAt: null,
      },
    });
  });
  it("rejects booking another user's held slot", async () => {
    const aliceHoldToken = 'd'.repeat(64);

    prismaMock.slot.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.book('slot-1', 'bob-user', aliceHoldToken),
    ).rejects.toThrow(ConflictException);
  });
  it('rejects booking with the wrong hold token', async () => {
    const wrongHoldToken = 'e'.repeat(64);

    prismaMock.slot.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.book('slot-1', 'alice-user', wrongHoldToken),
    ).rejects.toThrow(ConflictException);
  });
  it('rejects booking an expired hold', async () => {
    const holdToken = 'f'.repeat(64);

    prismaMock.slot.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.book('slot-1', 'alice-user', holdToken),
    ).rejects.toThrow(ConflictException);
  });
  it('allows exactly one of two simultaneous hold attempts', async () => {
    prismaMock.slot.updateMany
      .mockResolvedValueOnce({ count: 0 }) // Alice recovery
      .mockResolvedValueOnce({ count: 0 }) // Bob recovery
      .mockResolvedValueOnce({ count: 1 }) // Alice wins hold
      .mockResolvedValueOnce({ count: 0 }); // Bob loses hold

    const results = await Promise.allSettled([
      service.hold('slot-1', 'alice-user'),
      service.hold('slot-1', 'bob-user'),
    ]);

    const successful = results.filter(
      (result) => result.status === 'fulfilled',
    );

    const rejected = results.filter((result) => result.status === 'rejected');

    expect(successful).toHaveLength(1);
    expect(rejected).toHaveLength(1);

    expect(rejected[0]).toMatchObject({
      reason: expect.any(ConflictException),
    });
  });
  it('only attempts to hold a future slot on an online resource', async () => {
    prismaMock.slot.updateMany
      .mockResolvedValueOnce({ count: 0 })
      .mockResolvedValueOnce({ count: 1 });

    await service.hold('slot-1', 'user-1');

    expect(prismaMock.slot.updateMany).toHaveBeenNthCalledWith(2, {
      where: {
        id: 'slot-1',
        status: 'AVAILABLE',
        startAt: {
          gt: expect.any(Date),
        },
        resource: {
          status: 'ONLINE',
        },
      },
      data: {
        status: 'HELD',
        heldByUserId: 'user-1',
        holdToken: expect.any(String),
        holdExpiresAt: expect.any(Date),
      },
    });
  });
});
