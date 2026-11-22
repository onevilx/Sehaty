import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AppGateway } from './app.gateway';

describe('Dev5 live delivery checks current permissions', () => {
  const permissions = { assertAll: jest.fn() };
  const emit = jest.fn();
  const to = jest.fn(() => ({ emit }));
  let gateway: AppGateway;
  beforeEach(() => {
    jest.resetAllMocks();
    to.mockReturnValue({ emit });
    gateway = new AppGateway(permissions as never);
    gateway.server = { to } as never;
  });
  it.each([
    ['notification', 'notification'],
    ['booking.updated', 'booking'],
    ['analytics.updated', 'analytics'],
    ['queue-status-updated', 'queue'],
  ])(
    'checks read-%s on every emission, including existing connections',
    async (event, resource) => {
      await gateway.emitToUser('user-a', event, { id: 'minimal' });
      expect(permissions.assertAll).toHaveBeenCalledWith('user-a', [
        { action: 'read', resource },
      ]);
      expect(to).toHaveBeenCalledWith('user:user-a');
      expect(emit).toHaveBeenCalledWith(event, { id: 'minimal' });
      emit.mockClear();
      to.mockClear();
      permissions.assertAll.mockRejectedValueOnce(new ForbiddenException());
      await gateway.emitToUser('user-a', event, { id: 'private' });
      expect(to).not.toHaveBeenCalled();
      expect(emit).not.toHaveBeenCalled();
    },
  );
  it('does not deliver to deleted accounts', async () => {
    permissions.assertAll.mockRejectedValue(new UnauthorizedException());
    await gateway.emitToUser('deleted', 'notification', { reason: 'private' });
    expect(emit).not.toHaveBeenCalled();
  });
  it('fails closed on lookup failure without rejecting a committed action', async () => {
    permissions.assertAll.mockRejectedValue(new Error('Database unavailable'));
    await expect(
      gateway.emitToUser('user-a', 'notification', {}),
    ).resolves.toBeUndefined();
    expect(emit).not.toHaveBeenCalled();
  });
});
