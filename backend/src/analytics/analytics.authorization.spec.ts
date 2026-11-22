jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { AnalyticsController } from './analytics.controller';
import { AnalyticsService } from './analytics.service';
import { AdminOverviewService } from './admin-overview.service';
import { PrismaService } from '../prisma/prisma.service';

describe('All private analytics endpoints use current clinic access', () => {
  let app: INestApplication;
  const prisma = {
    user: { findUnique: jest.fn() },
    resource: { findMany: jest.fn().mockResolvedValue([]) },
    booking: { findMany: jest.fn().mockResolvedValue([]) },
  };
  const summary = jest.fn().mockResolvedValue({ bookingsToday: 7 });
  const account = () => ({
    userRoles: [
      {
        role: {
          name: 'admin',
          rolePermissions: [
            { permission: { action: 'read', resource: 'analytics' } },
          ],
        },
      },
    ],
    clinicMemberships: [
      {
        clinicId: 'clinic-main',
        staffRole: 'ADMIN',
        clinic: { id: 'clinic-main', timezone: 'Africa/Casablanca' },
      },
    ],
  });
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AnalyticsController],
      providers: [
        AdminOverviewService,
        { provide: PrismaService, useValue: prisma },
        { provide: AnalyticsService, useValue: { getSummary: summary } },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: async () => ({
              sub: 'admin',
              email: 'admin@test',
              roles: ['admin'],
            }),
          },
        },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.user.findUnique.mockResolvedValue(account());
  });
  it.each(['summary', 'overview'])(
    'rejects an unauthenticated /%s request',
    async (endpoint) => {
      await request(app.getHttpServer())
        .get(`/analytics/${endpoint}`)
        .expect(401);
    },
  );
  it.each(['membership', 'role', 'permission'])(
    'rejects a stale admin token after losing current %s',
    async (missing) => {
      const user = account();
      if (missing === 'membership') user.clinicMemberships = [];
      if (missing === 'role') user.userRoles = [];
      if (missing === 'permission') user.userRoles[0].role.rolePermissions = [];
      prisma.user.findUnique.mockResolvedValue(user);
      for (const endpoint of ['summary', 'overview']) {
        await request(app.getHttpServer())
          .get(`/analytics/${endpoint}`)
          .set('Authorization', 'Bearer test-token')
          .expect(403);
      }
      expect(summary).not.toHaveBeenCalled();
      expect(prisma.resource.findMany).not.toHaveBeenCalled();
    },
  );
  it('keeps both endpoints available to a current clinic administrator', async () => {
    const response = await request(app.getHttpServer())
      .get('/analytics/summary')
      .set('Authorization', 'Bearer test-token')
      .expect(200);
    expect(response.body).toEqual({ bookingsToday: 7 });
    await request(app.getHttpServer())
      .get('/analytics/overview')
      .set('Authorization', 'Bearer test-token')
      .expect(200);
  });
});
