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

  it('compares admin profile updates using the user instead of role assignments', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user-a',
        email: 'user@example.test',
        fullName: 'Before',
      })
      .mockResolvedValueOnce({
        id: 'user-a',
        email: 'user@example.test',
        fullName: 'After',
      });

    const adminRequest = {
      params: { id: 'user-a' },
    } as never;
    const before = await service.fingerprint('/admin/users/:id', adminRequest);

    expect(
      await service.fingerprint('/admin/users/:id', adminRequest),
    ).not.toBe(before);
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
    expect(prisma.userRole.findMany).not.toHaveBeenCalled();
  });

  it('detects deletion of an admin-managed user even when the user has no roles', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user-a',
        email: 'user@example.test',
        fullName: 'User A',
      })
      .mockResolvedValueOnce(null);

    const adminRequest = {
      params: { id: 'user-a' },
    } as never;
    const before = await service.fingerprint('/admin/users/:id', adminRequest);

    expect(
      await service.fingerprint('/admin/users/:id', adminRequest),
    ).not.toBe(before);
  });
});
