import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
import type { PrismaService } from '../prisma/prisma.service';
import type { RequiredPermission } from './decorators/permissions.decorator';
import { PermissionsService } from './permissions.service';

describe('PermissionsService', () => {
  const prisma = { user: { findUnique: jest.fn() } };
  let service: PermissionsService;
  const readUser: RequiredPermission = { action: 'read', resource: 'user' };
  const updateUser: RequiredPermission = { action: 'update', resource: 'user' };
  const updateRole: RequiredPermission = { action: 'update', resource: 'role' };
  const account = (
    ...roles: Array<{ name: string; grants: RequiredPermission[] }>
  ) => ({
    id: 'user-1',
    email: 'user@example.test',
    userRoles: roles.map(({ name, grants }) => ({
      role: {
        name,
        rolePermissions: grants.map((permission) => ({ permission })),
      },
    })),
  });

  beforeEach(() => {
    jest.resetAllMocks();
    service = new PermissionsService(prisma as unknown as PrismaService);
  });

  it('rejects a deleted account', async () => {
    prisma.user.findUnique.mockResolvedValue(null);
    await expect(service.assertAll('user-1', [readUser])).rejects.toThrow(
      UnauthorizedException,
    );
  });

  it('allows a current explicit grant and returns current roles', async () => {
    prisma.user.findUnique.mockResolvedValue(
      account({ name: 'admin', grants: [readUser] }),
    );
    await expect(service.assertAll('user-1', [readUser])).resolves.toEqual({
      id: 'user-1',
      email: 'user@example.test',
      roles: ['admin'],
    });
    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'user-1' } }),
    );
  });

  it('does not grant admins an implicit permission bypass', async () => {
    prisma.user.findUnique.mockResolvedValue(
      account({ name: 'admin', grants: [] }),
    );
    await expect(service.assertAll('user-1', [readUser])).rejects.toThrow(
      ForbiddenException,
    );
  });

  it.each([
    [{ action: 'update', resource: 'user' }],
    [{ action: 'read', resource: 'role' }],
  ] as RequiredPermission[][])(
    'does not confuse different action/resource pairs: %j',
    async (...grants) => {
      prisma.user.findUnique.mockResolvedValue(
        account({ name: 'admin', grants }),
      );
      await expect(service.assertAll('user-1', [readUser])).rejects.toThrow(
        ForbiddenException,
      );
    },
  );

  it('requires every declared permission', async () => {
    prisma.user.findUnique.mockResolvedValue(
      account({ name: 'admin', grants: [updateUser] }),
    );
    await expect(
      service.assertAll('user-1', [updateUser, updateRole]),
    ).rejects.toThrow(ForbiddenException);
  });

  it('combines explicit grants across current roles', async () => {
    prisma.user.findUnique.mockResolvedValue(
      account(
        { name: 'admin', grants: [updateUser] },
        { name: 'patient', grants: [updateRole] },
      ),
    );
    await expect(
      service.assertAll('user-1', [updateUser, updateRole]),
    ).resolves.toMatchObject({
      roles: ['admin', 'patient'],
    });
  });

  it('rejects a permission removed between calls on the same service instance', async () => {
    prisma.user.findUnique.mockResolvedValue(
      account({ name: 'admin', grants: [readUser] }),
    );
    await expect(
      service.assertAll('user-1', [readUser]),
    ).resolves.toBeDefined();
    prisma.user.findUnique.mockResolvedValue(
      account({ name: 'admin', grants: [] }),
    );
    await expect(service.assertAll('user-1', [readUser])).rejects.toThrow(
      ForbiddenException,
    );
    expect(prisma.user.findUnique).toHaveBeenCalledTimes(2);
  });

  it('retains access if a second current role still grants the permission', async () => {
    prisma.user.findUnique.mockResolvedValue(
      account(
        { name: 'admin', grants: [] },
        { name: 'patient', grants: [readUser] },
      ),
    );
    await expect(
      service.assertAll('user-1', [readUser]),
    ).resolves.toBeDefined();
  });

  it('rejects accounts without assigned roles', async () => {
    prisma.user.findUnique.mockResolvedValue(account());
    await expect(service.assertAll('user-1', [readUser])).rejects.toThrow(
      ForbiddenException,
    );
  });

  it('propagates database failures', async () => {
    const failure = new Error('Database unavailable');
    prisma.user.findUnique.mockRejectedValue(failure);
    await expect(service.assertAll('user-1', [readUser])).rejects.toBe(failure);
  });
});
