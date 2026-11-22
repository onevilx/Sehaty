jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import request from 'supertest';
import { NotificationsController } from './notifications.controller';
import { NotificationsService } from './notifications.service';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';

describe('Current notification permissions and ownership', () => {
  let app: INestApplication;
  let grants: string[];
  const prisma = {
    user: { findUnique: jest.fn() },
    notification: {
      findMany: jest.fn(),
      count: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
    },
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [NotificationsController],
      providers: [
        PermissionsService,
        { provide: PrismaService, useValue: prisma },
        {
          provide: NotificationsService,
          useValue: new NotificationsService(prisma as never, {} as never),
        },
        {
          provide: JwtService,
          useValue: {
            verifyAsync: async () => ({
              sub: 'user-a',
              email: 'a@test',
              roles: ['patient'],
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
    jest.resetAllMocks();
    grants = ['read', 'update'];
    prisma.user.findUnique.mockImplementation(async () => ({
      id: 'user-a',
      email: 'a@test',
      userRoles: [
        {
          role: {
            name: 'patient',
            rolePermissions: grants.map((action) => ({
              permission: { action, resource: 'notification' },
            })),
          },
        },
      ],
    }));
    prisma.notification.findMany.mockResolvedValue([]);
    prisma.notification.count.mockResolvedValue(0);
    prisma.notification.updateMany.mockResolvedValue({ count: 1 });
    prisma.notification.update.mockResolvedValue({
      id: 'own',
      userId: 'user-a',
      isRead: true,
    });
  });
  it.each([
    ['get', '/notifications', 'read', 'findMany'],
    ['get', '/notifications/unread-count', 'read', 'count'],
    ['post', '/notifications/own/read', 'update', 'update'],
    ['post', '/notifications/read-all', 'update', 'updateMany'],
  ] as const)(
    'enforces current grants for %s %s, including an already issued JWT',
    async (method, path, action, operation) => {
      await request(app.getHttpServer())[method](path).expect(401);
      await request(app.getHttpServer())
        [method](path)
        .set('Authorization', 'Bearer same-token')
        .expect(method === 'get' ? 200 : 201);
      prisma.notification[operation].mockClear();
      grants = grants.filter((grant) => grant !== action);
      await request(app.getHttpServer())
        [method](path)
        .set('Authorization', 'Bearer same-token')
        .expect(403);
      expect(prisma.notification[operation]).not.toHaveBeenCalled();
    },
  );
  it('keeps list, count, single-read and all-read scoped to the verified owner', async () => {
    const server = app.getHttpServer();
    for (const path of ['/notifications', '/notifications/unread-count']) {
      await request(server)
        .get(path)
        .set('Authorization', 'Bearer test')
        .set('x-user-id', 'user-b')
        .expect(200);
    }
    await request(server)
      .post('/notifications/own/read')
      .set('Authorization', 'Bearer test')
      .expect(201);
    await request(server)
      .post('/notifications/read-all')
      .set('Authorization', 'Bearer test')
      .expect(201);
    expect(prisma.notification.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: { userId: 'user-a' } }),
    );
    expect(prisma.notification.count).toHaveBeenCalledWith({
      where: { userId: 'user-a', isRead: false },
    });
    expect(prisma.notification.update).toHaveBeenCalledWith({
      where: { id: 'own', userId: 'user-a' },
      data: { isRead: true },
    });
    expect(prisma.notification.updateMany).toHaveBeenCalledWith({
      where: { userId: 'user-a', isRead: false },
      data: { isRead: true },
    });
  });
  it('denies a deleted account even with an unexpired JWT', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await request(app.getHttpServer())
      .get('/notifications')
      .set('Authorization', 'Bearer test')
      .expect(401);
    expect(prisma.notification.findMany).not.toHaveBeenCalled();
  });
});
