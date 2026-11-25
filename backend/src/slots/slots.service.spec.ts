import { Prisma } from '@prisma/client';
import { DateTime } from 'luxon';
import { Test, TestingModule } from '@nestjs/testing';
import { SlotsService } from './slots.service';
import { PrismaService } from '../prisma/prisma.service';
import {
  ConflictException,
  ForbiddenException,
  UnauthorizedException,
} from '@nestjs/common';

describe('SlotsService', () => {
  let service: SlotsService;

  const prismaMock = {
    $transaction: jest.fn(),
    slot: {
      findUnique: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  const transactionMock = { slot: { updateMany: jest.fn() } };
  const tx = transactionMock as unknown as Prisma.TransactionClient;

  beforeEach(async () => {
    jest.resetAllMocks();
    prismaMock.$transaction.mockImplementation(
      (callback: (tx: typeof prismaMock) => Promise<unknown>) =>
        callback(prismaMock),
    );
    const start = DateTime.utc()
      .plus({ days: 1 })
      .startOf('day')
      .plus({ hours: 10 });
    prismaMock.slot.findUnique.mockResolvedValue({
      startAt: start.toJSDate(),
      endAt: start.plus({ minutes: 30 }).toJSDate(),
      resource: {
        avgServiceMin: 30,
        clinic: { timezone: 'UTC' },
        schedules: [
          { dayOfWeek: start.weekday, startTime: '10:00', endTime: '11:00' },
        ],
      },
    });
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
  it('confirms a valid held slot using the booking transaction', async () => {
    const holdToken = 'c'.repeat(64);

    transactionMock.slot.updateMany.mockResolvedValueOnce({ count: 1 });

    const result = await service.confirmForBooking(
      tx,
      'slot-1',
      'resource-1',
      'user-1',
      holdToken,
    );

    expect(result).toEqual({
      id: 'slot-1',
      status: 'BOOKED',
    });

    expect(prismaMock.slot.updateMany).not.toHaveBeenCalled();
    expect(prismaMock.$transaction).not.toHaveBeenCalled();
    expect(transactionMock.slot.updateMany).toHaveBeenCalledWith({
      where: {
        id: 'slot-1',
        resourceId: 'resource-1',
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

    transactionMock.slot.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.confirmForBooking(
        tx,
        'slot-1',
        'resource-1',
        'bob-user',
        aliceHoldToken,
      ),
    ).rejects.toThrow(ConflictException);
  });
  it('rejects booking with the wrong hold token', async () => {
    const wrongHoldToken = 'e'.repeat(64);

    transactionMock.slot.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.confirmForBooking(
        tx,
        'slot-1',
        'resource-1',
        'alice-user',
        wrongHoldToken,
      ),
    ).rejects.toThrow(ConflictException);
  });
  it('rejects booking an expired hold', async () => {
    const holdToken = 'f'.repeat(64);

    transactionMock.slot.updateMany.mockResolvedValueOnce({ count: 0 });

    await expect(
      service.confirmForBooking(
        tx,
        'slot-1',
        'resource-1',
        'alice-user',
        holdToken,
      ),
    ).rejects.toThrow(ConflictException);
  });
  it('rejects confirmation when the slot belongs to another resource', async () => {
    transactionMock.slot.updateMany.mockImplementation(
      async ({ where }: { where: Prisma.SlotWhereInput }) => ({
        count: where.resourceId === 'other-resource' ? 1 : 0,
      }),
    );

    await expect(
      service.confirmForBooking(
        tx,
        'slot-1',
        'resource-1',
        'user-1',
        'a'.repeat(64),
      ),
    ).rejects.toThrow(ConflictException);
    expect(transactionMock.slot.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          id: 'slot-1',
          resourceId: 'resource-1',
        }),
      }),
    );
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
        bookings: { none: { status: { notIn: ['REJECTED', 'CANCELLED'] } } },
      },
      data: {
        status: 'HELD',
        heldByUserId: 'user-1',
        holdToken: expect.any(String),
        holdExpiresAt: expect.any(Date),
      },
    });
  });
  it('rejects a holder deleted after authentication with 401 instead of 500', async () => {
    prismaMock.$transaction.mockRejectedValueOnce(
      new Prisma.PrismaClientKnownRequestError('Missing hold owner', {
        code: 'P2003',
        clientVersion: '5.22.0',
      }),
    );
    await expect(service.hold('slot-1', 'deleted-user')).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
  });
});
