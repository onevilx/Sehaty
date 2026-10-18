import { ConflictException } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { PrismaService } from '../src/prisma/prisma.service';
import { SlotsService } from '../src/slots/slots.service';

const databaseUrl = process.env.DATABASE_URL;

if (!databaseUrl) {
  throw new Error('DATABASE_URL is required for concurrency tests');
}

const databaseName = new URL(databaseUrl).pathname.slice(1);

if (databaseName !== 'sihaty_test') {
  throw new Error(
    `Refusing to run concurrency tests against "${databaseName}"`,
  );
}

describe('Slot hold concurrency', () => {
  const prisma = new PrismaService();
  const slotsService = new SlotsService(prisma);
  let databaseConnected = false;

  const clinicId = randomUUID();
  const resourceId = randomUUID();
  const slotId = randomUUID();

  beforeAll(async () => {
    await prisma.$connect();
    databaseConnected = true;

    await prisma.clinic.create({
      data: {
        id: clinicId,
        name: 'Concurrency Test Clinic',
      },
    });

    await prisma.resource.create({
      data: {
        id: resourceId,
        clinicId,
        type: 'MACHINE',
        name: 'Concurrency Test Machine',
        status: 'ONLINE',
        avgServiceMin: 30,
      },
    });

    const startAt = new Date(Date.now() + 24 * 60 * 60 * 1000);
    const endAt = new Date(startAt.getTime() + 30 * 60 * 1000);

    await prisma.slot.create({
      data: {
        id: slotId,
        resourceId,
        startAt,
        endAt,
        status: 'AVAILABLE',
      },
    });
  });

  afterAll(async () => {
    if (!databaseConnected) {
      return;
    }
    try {
      await prisma.clinic.deleteMany({
        where: {
          id: clinicId,
        },
      });
    } finally {
      await prisma.$disconnect();
    }
  });

  it('allows exactly one simultaneous hold', async () => {
    const results = await Promise.allSettled([
      slotsService.hold(slotId, 'alice-user'),
      slotsService.hold(slotId, 'bob-user'),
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

    const storedSlot = await prisma.slot.findUnique({
      where: {
        id: slotId,
      },
    });

    expect(storedSlot).toMatchObject({
      status: 'HELD',
    });

    expect(['alice-user', 'bob-user']).toContain(storedSlot?.heldByUserId);

    expect(storedSlot?.holdToken).toMatch(/^[0-9a-f]{64}$/);
    expect(storedSlot?.holdExpiresAt).toBeInstanceOf(Date);
  });
});
