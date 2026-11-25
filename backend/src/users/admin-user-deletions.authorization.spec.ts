jest.mock('@nestjs/jwt', () => ({ JwtService: class JwtService {} }));

import { INestApplication, Logger, ValidationPipe } from '@nestjs/common';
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
import { UsersController } from './users.controller';
import { UsersService } from './users.service';

interface StoredUser {
  id: string;
  email: string;
  fullName: string;
  locale: string;
  avatarUrl: string | null;
  twofaEnabled: boolean;
  createdAt: Date;
  userRoles: Array<{
    role: {
      id: string;
      name: string;
      rolePermissions: Array<{ permission: RequiredPermission }>;
    };
  }>;
  doctorResource: { id: string } | null;
  _count: {
    clinicMemberships: number;
    consultations: number;
    chatMessages: number;
  };
}

describe('Admin account deletion through the real guards and service', () => {
  let app: INestApplication;
  const actorId = '11111111-1111-4111-8111-111111111111';
  const targetId = '22222222-2222-4222-8222-222222222222';
  const path = `/admin/users/${targetId}`;
  const avatarUrl = `https://localhost/sihaty-avatars/${targetId}/avatar.png`;
  const jwtService = { verifyAsync: jest.fn() };
  const avatarStorage = { deleteAvatarByUrl: jest.fn() };
  const prisma = {
    user: { findUnique: jest.fn(), delete: jest.fn() },
    userRole: { count: jest.fn() },
    booking: { findFirst: jest.fn() },
    slot: { findFirst: jest.fn() },
    document: { findFirst: jest.fn() },
    chatSession: { findFirst: jest.fn() },
    friendship: { findMany: jest.fn() },
    $transaction: jest.fn(),
  };
  const deleteGrant: RequiredPermission = {
    action: 'delete',
    resource: 'user',
  };
  const accounts = new Map<string, StoredUser>();
  let events: string[];
  let beforeTransaction: (() => void) | undefined;
  let commitFailure: Error | undefined;

  function account(
    id: string,
    roles: string[],
    permissions: RequiredPermission[],
  ): StoredUser {
    return {
      id,
      email: `${id}@example.test`,
      fullName: 'Test User',
      locale: 'en',
      avatarUrl: id === targetId ? avatarUrl : null,
      twofaEnabled: false,
      createdAt: new Date('2026-11-01T10:00:00.000Z'),
      userRoles: roles.map((name) => ({
        role: {
          id: `role-${name}`,
          name,
          rolePermissions: permissions.map((permission) => ({ permission })),
        },
      })),
      doctorResource: null,
      _count: { clinicMemberships: 0, consultations: 0, chatMessages: 0 },
    };
  }

  function prismaError(code: string) {
    return new Prisma.PrismaClientKnownRequestError(
      'Database constraint or transaction conflict',
      {
        code,
        clientVersion: '5.22.0',
      },
    );
  }

  beforeEach(async () => {
    jest.resetAllMocks();
    accounts.clear();
    prisma.friendship.findMany.mockResolvedValue([]);
    accounts.set(actorId, account(actorId, ['admin'], [deleteGrant]));
    accounts.set(targetId, account(targetId, ['patient'], []));
    events = [];
    beforeTransaction = undefined;
    commitFailure = undefined;
    jwtService.verifyAsync.mockImplementation(async (token: string) => ({
      sub: token === 'target-token' ? targetId : actorId,
      email:
        token === 'target-token' ? 'target@example.test' : 'admin@example.test',
      roles: token === 'target-token' ? ['patient'] : ['admin'],
    }));
    prisma.user.findUnique.mockImplementation(
      async ({ where }: { where: { id: string } }) =>
        accounts.get(where.id) ?? null,
    );
    prisma.user.delete.mockImplementation(
      async ({ where }: { where: { id: string } }) => {
        const target = accounts.get(where.id);
        if (!target) throw prismaError('P2025');
        events.push('user-deleted');
        accounts.delete(where.id);
        return target;
      },
    );
    prisma.userRole.count.mockImplementation(
      async ({ where }: { where: { roleId: string } }) =>
        [...accounts.values()].filter((user) =>
          user.userRoles.some(({ role }) => role.id === where.roleId),
        ).length,
    );
    for (const model of [
      prisma.booking,
      prisma.slot,
      prisma.document,
      prisma.chatSession,
    ]) {
      model.findFirst.mockResolvedValue(null);
    }
    // Model the transaction contract without contacting a real database.
    prisma.$transaction.mockImplementation(
      async (operation: (tx: typeof prisma) => Promise<unknown>) => {
        beforeTransaction?.();
        const snapshot = new Map(accounts);
        events.push('transaction-start');
        try {
          const result = await operation(prisma);
          if (commitFailure) throw commitFailure;
          events.push('transaction-committed');
          return result;
        } catch (error) {
          accounts.clear();
    prisma.friendship.findMany.mockResolvedValue([]);
          for (const [id, user] of snapshot) accounts.set(id, user);
          events.push('transaction-rolled-back');
          throw error;
        }
      },
    );
    avatarStorage.deleteAvatarByUrl.mockImplementation(async () => {
      events.push('avatar-deleted');
    });
    const module = await Test.createTestingModule({
      controllers: [AdminUsersController, UsersController],
      providers: [
        UsersService,
        JwtAuthGuard,
        RolesGuard,
        PermissionsGuard,
        PermissionsService,
        { provide: JwtService, useValue: jwtService },
        { provide: PrismaService, useValue: prisma },
        { provide: AvatarStorageService, useValue: avatarStorage },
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

  afterEach(async () => {
    await app?.close();
    jest.restoreAllMocks();
  });

  it('deletes only the eligible target, returns 204, and cleans up its avatar after commit', async () => {
    const response = await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(204);
    expect(response.text).toBe('');
    expect(prisma.user.delete).toHaveBeenCalledWith({
      where: { id: targetId },
    });
    expect(accounts.has(targetId)).toBe(false);
    expect(accounts.has(actorId)).toBe(true);
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), {
      isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
    });
    expect(prisma.booking.findFirst).toHaveBeenCalledWith({
      where: { patientId: targetId },
      select: { id: true },
    });
    expect(prisma.slot.findFirst).toHaveBeenCalledWith({
      where: { heldByUserId: targetId },
      select: { id: true },
    });
    expect(prisma.document.findFirst).toHaveBeenCalledWith({
      where: { reviewedBy: targetId },
      select: { id: true },
    });
    expect(prisma.chatSession.findFirst).toHaveBeenCalledWith({
      where: { receptionistId: targetId },
      select: { id: true },
    });
    expect(avatarStorage.deleteAvatarByUrl).toHaveBeenCalledWith(avatarUrl);
    expect(events).toEqual([
      'transaction-start',
      'user-deleted',
      'transaction-committed',
      'avatar-deleted',
    ]);
  });

  it('does not request avatar cleanup when the account has no avatar', async () => {
    accounts.get(targetId)!.avatarUrl = null;
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(204);
    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
  });

  it('rejects subsequent access using the deleted account’s previously accepted token', async () => {
    await request(app.getHttpServer())
      .get('/users/me')
      .set('Authorization', 'Bearer target-token')
      .expect(200);
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(204);
    await request(app.getHttpServer())
      .get('/users/me')
      .set('Authorization', 'Bearer target-token')
      .expect(401);
  });

  it('rejects guests before starting a deletion transaction', async () => {
    await request(app.getHttpServer()).delete(path).expect(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.user.delete).not.toHaveBeenCalled();
  });

  it('rejects failed JWT verification before accessing account data', async () => {
    jwtService.verifyAsync.mockRejectedValue(
      new Error('Invalid or expired JWT'),
    );
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer invalid-token')
      .expect(401);
    expect(prisma.user.findUnique).not.toHaveBeenCalled();
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it.each(['patient', 'doctor', 'receptionist'])(
    'rejects a current %s despite admin JWT claims and an explicit delete grant',
    async (role) => {
      accounts.set(actorId, account(actorId, [role], [deleteGrant]));
      await request(app.getHttpServer())
        .delete(path)
        .set('Authorization', 'Bearer old-admin-token')
        .expect(403);
      expect(prisma.$transaction).not.toHaveBeenCalled();
      expect(prisma.user.delete).not.toHaveBeenCalled();
    },
  );

  it('rejects a current admin whose delete user grant was removed', async () => {
    accounts.set(
      actorId,
      account(actorId, ['admin'], [{ action: 'update', resource: 'user' }]),
    );
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(403);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects a deleted caller despite valid admin JWT claims', async () => {
    accounts.delete(actorId);
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(401);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('rejects self-deletion using the verified actor ID even if the body claims a different actor', async () => {
    await request(app.getHttpServer())
      .delete(`/admin/users/${actorId}`)
      .set('Authorization', 'Bearer admin-token')
      .send({ actorUserId: targetId })
      .expect(409);
    expect(prisma.$transaction).not.toHaveBeenCalled();
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(accounts.has(actorId)).toBe(true);
  });

  it('returns 404 for a missing target without cleaning up files', async () => {
    accounts.delete(targetId);
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(404);
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
  });

  it('rejects an invalid target UUID before starting a transaction', async () => {
    await request(app.getHttpServer())
      .delete('/admin/users/not-a-uuid')
      .set('Authorization', 'Bearer admin-token')
      .expect(400);
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('preserves the final admin when the admin count changes between the guards and transaction', async () => {
    accounts.set(targetId, account(targetId, ['admin'], []));
    beforeTransaction = () =>
      accounts.set(actorId, account(actorId, ['patient'], []));
    const response = await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(409);
    expect(response.body.message).toBe(
      'Cannot delete the final application admin',
    );
    expect(accounts.has(targetId)).toBe(true);
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
  });

  it('allows deleting another otherwise eligible admin while preserving an existing admin', async () => {
    accounts.set(targetId, account(targetId, ['admin'], []));
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(204);
    expect(accounts.has(actorId)).toBe(true);
    expect(accounts.has(targetId)).toBe(false);
  });

  it('blocks deletion of an account linked to a doctor resource', async () => {
    accounts.get(targetId)!.doctorResource = { id: 'resource-1' };
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(409);
    expect(prisma.user.delete).not.toHaveBeenCalled();
    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
  });

  it.each(['clinicMemberships', 'consultations', 'chatMessages'] as const)(
    'preserves accounts with %s',
    async (relation) => {
      accounts.get(targetId)!._count[relation] = 1;
      await request(app.getHttpServer())
        .delete(path)
        .set('Authorization', 'Bearer admin-token')
        .expect(409);
      expect(accounts.has(targetId)).toBe(true);
      expect(prisma.user.delete).not.toHaveBeenCalled();
      expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
    },
  );

  it.each(['booking', 'slot', 'document', 'chatSession'] as const)(
    'preserves accounts referenced by %s',
    async (model) => {
      prisma[model].findFirst.mockResolvedValue({ id: 'linked-record' });
      await request(app.getHttpServer())
        .delete(path)
        .set('Authorization', 'Bearer admin-token')
        .expect(409);
      expect(accounts.has(targetId)).toBe(true);
      expect(prisma.user.delete).not.toHaveBeenCalled();
      expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
    },
  );

  it.each([
    ['P2003', 409],
    ['P2025', 404],
  ] as const)(
    'maps a late %s constraint error to HTTP %s and skips avatar cleanup',
    async (code, status) => {
      prisma.user.delete.mockRejectedValue(prismaError(code));
      await request(app.getHttpServer())
        .delete(path)
        .set('Authorization', 'Bearer admin-token')
        .expect(status);
      expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
      expect(events).toContain('transaction-rolled-back');
    },
  );

  it('returns 409 and preserves the avatar when the transaction fails to commit', async () => {
    commitFailure = prismaError('P2034');
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(409);
    expect(prisma.user.delete).toHaveBeenCalledTimes(1);
    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
    expect(events).not.toContain('transaction-committed');
    expect(accounts.has(targetId)).toBe(true);
  });

  it('propagates unexpected transaction failures without deleting the avatar', async () => {
    commitFailure = new Error('Database unavailable');
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(500);
    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
    expect(accounts.has(targetId)).toBe(true);
  });

  it('logs an avatar storage failure without reporting that committed account deletion failed', async () => {
    const warning = jest
      .spyOn(Logger.prototype, 'warn')
      .mockImplementation(() => undefined);
    avatarStorage.deleteAvatarByUrl.mockRejectedValue(
      new Error('Storage unavailable'),
    );
    await request(app.getHttpServer())
      .delete(path)
      .set('Authorization', 'Bearer admin-token')
      .expect(204);
    expect(accounts.has(targetId)).toBe(false);
    expect(warning).toHaveBeenCalledWith(
      expect.stringContaining('Unable to delete avatar object'),
    );
  });
});
