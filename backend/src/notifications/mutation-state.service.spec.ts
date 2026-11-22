import { MutationStateService } from './mutation-state.service';

describe('Meaningful mutation comparison', () => {
  const prisma = {
    resource: { findUnique: jest.fn() },
    consultation: { findUnique: jest.fn() },
    userRole: { findMany: jest.fn() },
    user: { findUnique: jest.fn() },
  };
  const request = {
    params: { id: 'resource-a', bookingId: 'booking-a' },
  } as never;
  const service = new MutationStateService(prisma as never);
  beforeEach(() => jest.resetAllMocks());
  it('ignores resource updatedAt-only writes but preserves real status changes', async () => {
    prisma.resource.findUnique
      .mockResolvedValueOnce({
        id: 'resource-a',
        status: 'ONLINE',
        updatedAt: new Date(0),
      })
      .mockResolvedValueOnce({
        id: 'resource-a',
        status: 'ONLINE',
        updatedAt: new Date(1),
      })
      .mockResolvedValueOnce({
        id: 'resource-a',
        status: 'RETIRED',
        updatedAt: new Date(2),
      });
    const before = await service.fingerprint('/resources/:id', request);
    expect(await service.fingerprint('/resources/:id', request)).toBe(before);
    expect(await service.fingerprint('/resources/:id', request)).not.toBe(
      before,
    );
  });
  it('does not call an unchanged consultation save a meaningful change just because its optimistic version advanced', async () => {
    prisma.consultation.findUnique
      .mockResolvedValueOnce({ note: 'unchanged', state: 'DRAFT', version: 1 })
      .mockResolvedValueOnce({ note: 'unchanged', state: 'DRAFT', version: 2 })
      .mockResolvedValueOnce({ note: 'edited', state: 'DRAFT', version: 3 });
    const before = await service.fingerprint(
      '/doctor/consultations/:bookingId',
      request,
    );
    expect(
      await service.fingerprint('/doctor/consultations/:bookingId', request),
    ).toBe(before);
    expect(
      await service.fingerprint('/doctor/consultations/:bookingId', request),
    ).not.toBe(before);
  });
  it('compares admin profile edits independently of roles and detects deletion', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ id: 'target', fullName: 'Before', locale: 'en' })
      .mockResolvedValueOnce({ id: 'target', fullName: 'Before', locale: 'en' })
      .mockResolvedValueOnce({ id: 'target', fullName: 'After', locale: 'en' })
      .mockResolvedValueOnce(null);
    const before = await service.fingerprint('/admin/users/:id', request);
    expect(await service.fingerprint('/admin/users/:id', request)).toBe(before);
    const edited = await service.fingerprint('/admin/users/:id', request);
    expect(edited).not.toBe(before);
    expect(await service.fingerprint('/admin/users/:id', request)).not.toBe(
      edited,
    );
    expect(prisma.user.findUnique).toHaveBeenCalledWith({
      where: { id: 'resource-a' },
      select: { id: true, fullName: true, locale: true },
    });
    expect(prisma.userRole.findMany).not.toHaveBeenCalled();
  });
});
