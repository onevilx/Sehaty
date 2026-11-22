jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));

import { INestApplication, ValidationPipe } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { Test } from '@nestjs/testing';
import { Prisma } from '@prisma/client';
import request from 'supertest';
import type { RequiredPermission } from '../auth/decorators/permissions.decorator';
import { JwtAuthGuard } from '../auth/guards/jwt-auth.guard';
import { RolesGuard } from '../auth/guards/roles.guard';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PermissionsService } from '../auth/permissions.service';
import { PrismaService } from '../prisma/prisma.service';
import { AvatarStorageService } from '../storage/avatar-storage.service';
import { AdminUsersController } from './admin-users.controller';
import { UsersService } from './users.service';

describe('Admin user profile updates through the real guards and service', () => {
  let app: INestApplication;
  const actorId = '11111111-1111-4111-8111-111111111111';
  const targetId = '22222222-2222-4222-8222-222222222222';
  const path = `/admin/users/${targetId}`;
  const jwtService = { verifyAsync: jest.fn() };
  const prisma = { user: { findUnique: jest.fn(), update: jest.fn() } };
  const grants: RequiredPermission[] = [
    { action: 'read', resource: 'user' },
    { action: 'update', resource: 'user' },
    { action: 'update', resource: 'role' },
  ];

  function storedUser(
    id: string,
    roles: string[],
    permissions: RequiredPermission[],
  ) {
    return {
      id,
      email: `${id}@example.test`,
      fullName: 'Original Name',
      locale: 'en',
      avatarUrl: null,
      passwordHash: 'private-password-hash',
      twofaEnabled: false,
      twofaSecret: 'private-two-factor-secret',
      createdAt: new Date('2026-11-01T10:00:00.000Z'),
      userRoles: roles.map((name) => ({
        role: {
          name,
          rolePermissions: permissions.map((permission) => ({ permission })),
        },
      })),
      accounts: [{ provider: 'google' }],
      clinicMemberships: [
        {
          id: 'membership-1',
          staffRole: 'DOCTOR',
          clinic: { id: 'clinic-main', name: 'Sehaty' },
        },
      ],
    };
  }
  const accounts = new Map<string, ReturnType<typeof storedUser>>();

  beforeEach(async () => {
    jest.resetAllMocks();
    accounts.clear();
    accounts.set(actorId, storedUser(actorId, ['admin'], grants));
    accounts.set(targetId, storedUser(targetId, ['patient'], []));
    jwtService.verifyAsync.mockResolvedValue({
      sub: actorId,
      email: 'admin@example.test',
      roles: ['admin'],
    });
    prisma.user.findUnique.mockImplementation(
      async ({ where }: { where: { id: string } }) =>
        accounts.get(where.id) ?? null,
    );
    prisma.user.update.mockImplementation(
      async ({
        where,
        data,
      }: {
        where: { id: string };
        data: { fullName?: string; locale?: string };
      }) => {
        const current = accounts.get(where.id);
        if (!current)
          throw new Prisma.PrismaClientKnownRequestError('User not found', {
            code: 'P2025',
            clientVersion: '5.22.0',
          });
        const updated = { ...current, ...data };
        accounts.set(where.id, updated);
        return updated;
      },
    );
    const module = await Test.createTestingModule({
      controllers: [AdminUsersController],
      providers: [
        UsersService,
        JwtAuthGuard,
        RolesGuard,
        PermissionsGuard,
        PermissionsService,
        { provide: JwtService, useValue: jwtService },
        { provide: PrismaService, useValue: prisma },
        { provide: AvatarStorageService, useValue: {} },
      ],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    app.useGlobalPipes(
      new ValidationPipe({
        transform: true,
        whitelist: true,
        forbidNonWhitelisted: true,
      }),
    );
    await app.init();
  });

  afterEach(async () => app?.close());

  it('updates the selected account rather than the caller and returns full safe admin details', async () => {
    const response = await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer admin-token')
      .send({ full_name: '  Sara Updated  ', locale: 'fr' })
      .expect(200);
    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: targetId },
        data: { fullName: 'Sara Updated', locale: 'fr' },
      }),
    );
    expect(accounts.get(actorId)?.fullName).toBe('Original Name');
    expect(response.body).toMatchObject({
      id: targetId,
      full_name: 'Sara Updated',
      locale: 'fr',
      roles: ['patient'],
      connected_accounts: ['google'],
      clinic_memberships: [
        {
          id: 'membership-1',
          staff_role: 'DOCTOR',
          clinic: { id: 'clinic-main', name: 'Sehaty' },
        },
      ],
    });
    for (const key of [
      'passwordHash',
      'password_hash',
      'twofaSecret',
      'twofa_secret',
    ]) {
      expect(response.body).not.toHaveProperty(key);
    }
    expect(
      accounts.get(targetId)?.userRoles.map(({ role }) => role.name),
    ).toEqual(['patient']);
  });

  it('requires update user without requiring role-management grants for an ordinary profile edit', async () => {
    accounts.set(
      actorId,
      storedUser(actorId, ['admin'], [{ action: 'update', resource: 'user' }]),
    );
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer admin-token')
      .send({ full_name: 'Sara Updated' })
      .expect(200);
    expect(prisma.user.update).toHaveBeenCalledTimes(1);
    expect(accounts.get(targetId)?.locale).toBe('en');
  });

  it.each(['en', 'fr', 'ar'])(
    'accepts a locale-only update to %s',
    async (locale) => {
      const response = await request(app.getHttpServer())
        .patch(path)
        .set('Authorization', 'Bearer admin-token')
        .send({ locale })
        .expect(200);
      expect(prisma.user.update).toHaveBeenCalledWith(
        expect.objectContaining({
          where: { id: targetId },
          data: { locale },
        }),
      );
      expect(response.body.full_name).toBe('Original Name');
      expect(response.body.locale).toBe(locale);
    },
  );

  it('rejects an empty update before writing to the database', async () => {
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer admin-token')
      .send({})
      .expect(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it.each([
    ['blank name', { full_name: '   ' }],
    ['short name', { full_name: 'S' }],
    ['long name', { full_name: 'S'.repeat(101) }],
    ['null name', { full_name: null }],
    ['numeric name', { full_name: 123 }],
    ['unsupported locale', { locale: 'es' }],
    ['null locale', { locale: null }],
  ])('rejects invalid input: %s', async (_, body) => {
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer admin-token')
      .send(body)
      .expect(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it.each([
    ['email', 'changed@example.test'],
    ['password', 'changed-password'],
    ['password_hash', 'forged-hash'],
    ['passwordHash', 'forged-hash'],
    ['roles', ['admin']],
    ['role_ids', ['33333333-3333-4333-8333-333333333333']],
    ['avatar_url', 'https://example.test/avatar.jpg'],
    ['twofa_enabled', true],
    ['twofa_secret', 'forged-secret'],
    ['fullName', 'Wrong field name'],
    ['user_id', actorId],
  ])(
    'rejects unsupported field %s rather than applying a partial update',
    async (field, value) => {
      await request(app.getHttpServer())
        .patch(path)
        .set('Authorization', 'Bearer admin-token')
        .send({ full_name: 'Sara Updated', [field as string]: value })
        .expect(400);
      expect(prisma.user.update).not.toHaveBeenCalled();
      expect(accounts.get(targetId)?.fullName).toBe('Original Name');
    },
  );

  it('rejects guests before writing to the database', async () => {
    await request(app.getHttpServer())
      .patch(path)
      .send({ locale: 'fr' })
      .expect(401);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('rejects an invalid or expired token before looking up accounts', async () => {
    jwtService.verifyAsync.mockRejectedValue(
      new Error('Invalid or expired JWT'),
    );
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer invalid-token')
      .send({ locale: 'fr' })
      .expect(401);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it.each(['patient', 'doctor', 'receptionist'])(
    'rejects a current %s despite old admin JWT claims and an explicit grant',
    async (role) => {
      accounts.set(actorId, storedUser(actorId, [role], grants));
      await request(app.getHttpServer())
        .patch(path)
        .set('Authorization', 'Bearer old-admin-token')
        .send({ locale: 'fr' })
        .expect(403);
      expect(prisma.user.update).not.toHaveBeenCalled();
    },
  );

  it('rejects a deleted caller despite valid admin JWT claims', async () => {
    accounts.delete(actorId);
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer old-admin-token')
      .send({ locale: 'fr' })
      .expect(401);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('rejects an admin without update user', async () => {
    accounts.set(
      actorId,
      storedUser(
        actorId,
        ['admin'],
        [
          { action: 'read', resource: 'user' },
          { action: 'update', resource: 'role' },
        ],
      ),
    );
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer admin-token')
      .send({ locale: 'fr' })
      .expect(403);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('applies permission removal to the next update using the same access token', async () => {
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer same-token')
      .send({ locale: 'fr' })
      .expect(200);
    prisma.user.update.mockClear();
    accounts.set(actorId, storedUser(actorId, ['admin'], []));
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer same-token')
      .send({ locale: 'ar' })
      .expect(403);
    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(accounts.get(targetId)?.locale).toBe('fr');
  });

  it('returns 404 when the target account does not exist', async () => {
    accounts.delete(targetId);
    await request(app.getHttpServer())
      .patch(path)
      .set('Authorization', 'Bearer admin-token')
      .send({ locale: 'fr' })
      .expect(404);
  });

  it('rejects an invalid target UUID before a database update', async () => {
    await request(app.getHttpServer())
      .patch('/admin/users/not-a-uuid')
      .set('Authorization', 'Bearer admin-token')
      .send({ locale: 'fr' })
      .expect(400);
    expect(prisma.user.update).not.toHaveBeenCalled();
  });
});
