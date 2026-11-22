import { Prisma } from '@prisma/client';
import { NotificationsService } from './notifications.service';

describe('Persisted notification deduplication', () => {
  const rows = new Map<string, any>();
  const gateway = { emitToUser: jest.fn() };
  const prisma = {
    document: { findUnique: jest.fn() },
    notification: {
      create: jest.fn(async ({ data }) => {
        const id = data.id ?? `generated-${rows.size}`;
        if (rows.has(id))
          throw new Prisma.PrismaClientKnownRequestError('duplicate', {
            code: 'P2002',
            clientVersion: '5.22.0',
          });
        const row = { ...data, id, isRead: false };
        rows.set(id, row);
        return row;
      }),
      findUniqueOrThrow: jest.fn(async ({ where }) => rows.get(where.id)),
    },
  };
  const service = new NotificationsService(prisma as never, gateway as never);
  beforeEach(() => {
    rows.clear();
    jest.clearAllMocks();
  });
  it('stores and pushes a concurrent lifecycle retry once, including after the notice was read', async () => {
    await Promise.all(
      Array.from({ length: 5 }, () =>
        service.create('patient-a', 'booking.approved', {
          bookingId: 'booking-a',
        }),
      ),
    );
    expect(rows.size).toBe(1);
    const first = [...rows.values()][0];
    first.isRead = true;
    expect(
      await service.create('patient-a', 'booking.approved', {
        bookingId: 'booking-a',
      }),
    ).toBe(first);
    expect(gateway.emitToUser).toHaveBeenCalledTimes(1);
  });
  it('deduplicates independently for each affected recipient and event', async () => {
    await service.create('patient-a', 'action.completed', {}, 'change-a');
    await service.create('doctor-a', 'action.completed', {}, 'change-a');
    await service.create('doctor-a', 'action.completed', {}, 'change-b');
    await service.create('doctor-a', 'action.completed', {}, 'change-a');
    expect(rows.size).toBe(3);
  });
  it('retains later document correction cycles while suppressing duplicate deliveries within a review version', async () => {
    prisma.document.findUnique.mockResolvedValue({ reviewVersion: 1 });
    await service.create('patient-a', 'document.correction_requested', {
      documentId: 'doc-a',
    });
    await service.create('patient-a', 'document.correction_requested', {
      documentId: 'doc-a',
    });
    prisma.document.findUnique.mockResolvedValue({ reviewVersion: 3 });
    await service.create('patient-a', 'document.correction_requested', {
      documentId: 'doc-a',
    });
    expect(rows.size).toBe(2);
    expect(gateway.emitToUser).toHaveBeenCalledTimes(2);
  });
  it('does not collapse genuinely different messages or unrelated generic actions', async () => {
    await service.create('patient-a', 'chat.message.created', {
      bookingId: 'booking-a',
    });
    await service.create('patient-a', 'chat.message.created', {
      bookingId: 'booking-a',
    });
    expect(rows.size).toBe(2);
  });
});
