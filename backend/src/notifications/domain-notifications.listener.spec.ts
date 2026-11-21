import { DomainNotificationsListener } from './domain-notifications.listener';

describe('Owner change event recipients', () => {
  const prisma = {
    user: { findUnique: jest.fn(), findMany: jest.fn() },
    resource: { findUnique: jest.fn() },
  };
  const notifications = { create: jest.fn() };
  const event = {
    event_id: 'commit-a',
    actor_id: 'admin-a',
    user_id: 'doctor-a',
    changed: true,
  };
  let listener: DomainNotificationsListener;
  beforeEach(() => {
    jest.resetAllMocks();
    listener = new DomainNotificationsListener(
      prisma as never,
      notifications as never,
    );
    prisma.user.findUnique.mockResolvedValue({ id: 'doctor-a' });
  });
  it('sends role changes to the affected account, with a stable retry key and no role or private payload', async () => {
    await listener.roles(event);
    expect(notifications.create).toHaveBeenCalledWith(
      'doctor-a',
      'action.completed',
      { entity: 'userRoles', action: 'updated' },
      'userRoles:commit-a',
    );
  });
  it('still tells a removed member about their membership change', async () => {
    await listener.membership({
      ...event,
      clinic_id: 'clinic-a',
      action: 'deleted',
    });
    expect(notifications.create).toHaveBeenCalledWith(
      'doctor-a',
      'action.completed',
      { entity: 'membership', action: 'deleted' },
      'membership:commit-a',
    );
  });
  it('skips unchanged changes, malformed events and the actor already acknowledged by HTTP', async () => {
    await listener.roles({ ...event, changed: false });
    await listener.roles({ ...event, event_id: '' });
    await listener.roles({ ...event, user_id: 'admin-a' });
    expect(notifications.create).not.toHaveBeenCalled();
  });
  it('routes schedule changes only through current clinic staff and the linked doctor', async () => {
    prisma.resource.findUnique.mockResolvedValue({
      clinicId: 'clinic-a',
      userId: 'doctor-a',
      type: 'DOCTOR',
    });
    prisma.user.findMany.mockResolvedValue([
      { id: 'doctor-a' },
      { id: 'reception-a' },
      { id: 'doctor-a' },
    ]);
    await listener.schedule({
      event_id: 'schedule-edit',
      actor_id: 'admin-a',
      resource_id: 'resource-a',
      action: 'updated',
      changed: true,
    });
    expect(notifications.create).toHaveBeenCalledTimes(2);
    expect(prisma.user.findMany.mock.calls[0][0].where).toMatchObject({
      id: { not: 'admin-a' },
      OR: expect.arrayContaining([
        {
          id: { in: ['doctor-a'] },
          userRoles: { some: { role: { name: 'doctor' } } },
          clinicMemberships: {
            some: { clinicId: 'clinic-a', staffRole: 'DOCTOR' },
          },
        },
      ]),
    });
  });
  it('includes a previously linked doctor when the owner reports a reassignment', async () => {
    prisma.resource.findUnique.mockResolvedValue({
      clinicId: 'clinic-a',
      userId: 'doctor-new',
      type: 'DOCTOR',
    });
    prisma.user.findMany.mockResolvedValue([
      { id: 'doctor-new' },
      { id: 'doctor-old' },
    ]);
    await listener.resource({
      event_id: 'reassign-a',
      actor_id: 'admin-a',
      resource_id: 'resource-a',
      previous_doctor_user_id: 'doctor-old',
      changed: true,
      action: 'updated',
    });
    expect(prisma.user.findMany.mock.calls[0][0].where.OR[2]).toMatchObject({
      id: { in: ['doctor-new', 'doctor-old'] },
      clinicMemberships: {
        some: { clinicId: 'clinic-a', staffRole: 'DOCTOR' },
      },
    });
    expect(notifications.create).toHaveBeenCalledTimes(2);
  });
});
