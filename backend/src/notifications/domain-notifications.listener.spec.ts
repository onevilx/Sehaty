import { DomainNotificationsListener } from './domain-notifications.listener';

describe('Role-change event recipients', () => {
  const prisma = {
    user: { findUnique: jest.fn() },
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
  it('skips unchanged changes, malformed events and the actor already acknowledged by HTTP', async () => {
    await listener.roles({ ...event, changed: false });
    await listener.roles({ ...event, event_id: '' });
    await listener.roles({ ...event, user_id: 'admin-a' });
    expect(notifications.create).not.toHaveBeenCalled();
  });
});
