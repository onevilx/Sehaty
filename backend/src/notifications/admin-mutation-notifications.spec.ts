jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));
import {
  ConflictException,
  INestApplication,
  ValidationPipe,
} from '@nestjs/common';
import { APP_INTERCEPTOR } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import { JwtService } from '@nestjs/jwt';
import { EventEmitter2 } from '@nestjs/event-emitter';
import request from 'supertest';
import { AdminUsersController } from '../users/admin-users.controller';
import { UsersService } from '../users/users.service';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { MutationNotificationsInterceptor } from './mutation-notifications.interceptor';
import { MutationStateService } from './mutation-state.service';
import { NotificationsService } from './notifications.service';

const targetId = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
describe('Admin user mutations produce only committed, meaningful confirmations', () => {
  let app: INestApplication;
  let target: { id: string; fullName: string; locale: string } | null;
  let granted: boolean;
  let deletionFails: boolean;
  const notifications = { create: jest.fn() };
  const events = { emit: jest.fn() };
  const users = {
    updateUserByAdmin: jest.fn(async (_id, dto) => {
      target = {
        ...target!,
        fullName: dto.full_name ?? target!.fullName,
        locale: dto.locale ?? target!.locale,
      };
      return target;
    }),
    deleteUserByAdmin: jest.fn(async () => {
      if (deletionFails) throw new ConflictException('Linked workflow records');
      target = null;
    }),
  };
  const prisma = {
    user: {
      findUnique: jest.fn(async ({ where }) =>
        where.id === targetId
          ? target
          : {
              id: 'admin',
              email: 'admin@test',
              userRoles: [
                {
                  role: {
                    name: 'admin',
                    rolePermissions: granted
                      ? ['update', 'delete'].map((action) => ({
                          permission: { action, resource: 'user' },
                        }))
                      : [],
                  },
                },
              ],
            },
      ),
    },
  };
  beforeAll(async () => {
    const module = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        PermissionsService,
        MutationStateService,
        { provide: PrismaService, useValue: prisma },
        { provide: UsersService, useValue: users },
        { provide: NotificationsService, useValue: notifications },
        { provide: EventEmitter2, useValue: events },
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
        {
          provide: APP_INTERCEPTOR,
          useClass: MutationNotificationsInterceptor,
        },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    await app.init();
  });
  afterAll(() => app.close());
  beforeEach(() => {
    jest.clearAllMocks();
    target = { id: targetId, fullName: 'Private Name', locale: 'en' };
    granted = true;
    deletionFails = false;
  });
  it('notifies the actor once for a real edit, without the edited profile values', async () => {
    await request(app.getHttpServer())
      .patch(`/admin/users/${targetId}`)
      .set('Authorization', 'Bearer token')
      .send({ full_name: 'Changed private name', locale: 'ar' })
      .expect(200);
    expect(notifications.create).toHaveBeenCalledTimes(1);
    expect(notifications.create).toHaveBeenCalledWith(
      'admin',
      'action.completed',
      { entity: 'profile', action: 'updated' },
    );
  });
  it('suppresses successful unchanged profile edits', async () => {
    await request(app.getHttpServer())
      .patch(`/admin/users/${targetId}`)
      .set('Authorization', 'Bearer token')
      .send({ full_name: 'Private Name', locale: 'en' })
      .expect(200);
    expect(notifications.create).not.toHaveBeenCalled();
  });
  it('confirms a successful empty-body 204 deletion to the actor', async () => {
    await request(app.getHttpServer())
      .delete(`/admin/users/${targetId}`)
      .set('Authorization', 'Bearer token')
      .expect(204);
    expect(notifications.create).toHaveBeenCalledWith(
      'admin',
      'action.completed',
      { entity: 'account', action: 'deleted' },
    );
  });
  it('does not notify a failed deletion or invalidate successful-mutation listeners', async () => {
    deletionFails = true;
    await request(app.getHttpServer())
      .delete(`/admin/users/${targetId}`)
      .set('Authorization', 'Bearer token')
      .expect(409);
    expect(notifications.create).not.toHaveBeenCalled();
    expect(events.emit).not.toHaveBeenCalled();
  });
  it.each(['patch', 'delete'] as const)(
    'does not run or announce %s when permission was revoked',
    async (method) => {
      granted = false;
      await request(app.getHttpServer())
        [method](`/admin/users/${targetId}`)
        .set('Authorization', 'Bearer old-token')
        .send({ full_name: 'Changed' })
        .expect(403);
      expect(users.updateUserByAdmin).not.toHaveBeenCalled();
      expect(users.deleteUserByAdmin).not.toHaveBeenCalled();
      expect(notifications.create).not.toHaveBeenCalled();
      expect(events.emit).not.toHaveBeenCalled();
    },
  );
});
