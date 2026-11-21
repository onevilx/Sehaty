jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { AnalyticsController } from './analytics.controller';

describe('Analytics filtered export', () => {
  it('uses the same current-user authorization and full filter set as the dashboard', async () => {
    const analytics = jest
      .fn()
      .mockResolvedValue({ totalBookings: 4, resources: [] });
    const controller = new AnalyticsController(
      { getExport: jest.fn() } as never,
      { analytics } as never,
    );
    const query = {
      range: 'custom' as const,
      from: '2026-10-01',
      to: '2026-10-31',
      resourceId: 'doctor-a',
    };
    const res = { setHeader: jest.fn(), json: jest.fn() };
    await controller.getExport(
      { user: { sub: 'current-admin' } } as never,
      query,
      res as never,
    );
    expect(analytics).toHaveBeenCalledWith('current-admin', query);
    expect(res.json).toHaveBeenCalledWith({ totalBookings: 4, resources: [] });
  });
  it('does not send an export when current membership/permission is denied', async () => {
    const denied = new Error('denied');
    const controller = new AnalyticsController(
      {} as never,
      { analytics: jest.fn().mockRejectedValue(denied) } as never,
    );
    const res = { setHeader: jest.fn(), json: jest.fn() };
    await expect(
      controller.getExport(
        { user: { sub: 'removed-admin' } } as never,
        {},
        res as never,
      ),
    ).rejects.toThrow(denied);
    expect(res.json).not.toHaveBeenCalled();
  });
});
