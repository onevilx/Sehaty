import { BadRequestException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { RolesService } from './roles.service';

describe('RolesService', () => {
  let service: RolesService;

  const transaction = {
    rolePermission: {
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
  };

  const prisma = {
    role: {
      findMany: jest.fn(),
      findUnique: jest.fn(),
    },
    permission: {
      findMany: jest.fn(),
    },
    userRole: {
      findMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const readProfile = {
    id: '11111111-1111-4111-8111-111111111111',
    action: 'read',
    resource: 'profile',
  };

  const updateProfile = {
    id: '22222222-2222-4222-8222-222222222222',
    action: 'update',
    resource: 'profile',
  };

  beforeEach(() => {
    jest.clearAllMocks();
    prisma.userRole.findMany.mockResolvedValue([]);

    prisma.$transaction.mockImplementation(
      async (
        input:
          | Promise<unknown>[]
          | ((client: typeof transaction) => Promise<unknown>),
      ) => {
        if (Array.isArray(input)) {
          return Promise.all(input);
        }

        return input(transaction);
      },
    );

    service = new RolesService(prisma as unknown as PrismaService);
  });

  it('lists every role with its assigned permissions and the catalog', async () => {
    prisma.role.findMany.mockResolvedValue([
      {
        id: 'role-patient',
        name: 'patient',
        rolePermissions: [
          { permission: updateProfile },
          { permission: readProfile },
        ],
      },
    ]);
    prisma.permission.findMany.mockResolvedValue([readProfile, updateProfile]);

    const result = await service.listRoles();

    expect(result).toEqual({
      roles: [
        {
          id: 'role-patient',
          name: 'patient',
          permissions: [readProfile, updateProfile],
          permission_ids: [readProfile.id, updateProfile.id],
        },
      ],
      permissions: [readProfile, updateProfile],
    });
  });

  it('rejects an unknown role before changing permissions', async () => {
    prisma.role.findUnique.mockResolvedValue(null);

    await expect(
      service.updateRolePermissions('missing-role', {
        permission_ids: [readProfile.id],
      }),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(prisma.permission.findMany).not.toHaveBeenCalled();
    expect(transaction.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('rejects unknown permissions without changing the role', async () => {
    prisma.role.findUnique.mockResolvedValue({ id: 'role-patient' });
    prisma.permission.findMany.mockResolvedValue([readProfile]);

    await expect(
      service.updateRolePermissions('role-patient', {
        permission_ids: [readProfile.id, updateProfile.id],
      }),
    ).rejects.toThrow(`Unknown permission IDs: ${updateProfile.id}`);

    await expect(
      service.updateRolePermissions('role-patient', {
        permission_ids: [readProfile.id, updateProfile.id],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(transaction.rolePermission.deleteMany).not.toHaveBeenCalled();
  });

  it('replaces a role permission set in one transaction', async () => {
    prisma.role.findUnique
      .mockResolvedValueOnce({ id: 'role-patient' })
      .mockResolvedValueOnce({
        id: 'role-patient',
        name: 'patient',
        rolePermissions: [
          { permission: readProfile },
          { permission: updateProfile },
        ],
      });
    prisma.permission.findMany.mockResolvedValue([readProfile, updateProfile]);

    const result = await service.updateRolePermissions('role-patient', {
      permission_ids: [readProfile.id, updateProfile.id],
    });

    expect(transaction.rolePermission.deleteMany).toHaveBeenCalledWith({
      where: {
        roleId: 'role-patient',
      },
    });
    expect(transaction.rolePermission.createMany).toHaveBeenCalledWith({
      data: [
        {
          roleId: 'role-patient',
          permissionId: readProfile.id,
        },
        {
          roleId: 'role-patient',
          permissionId: updateProfile.id,
        },
      ],
    });
    expect(result.permission_ids).toEqual([readProfile.id, updateProfile.id]);
  });

  it('notifies affected sockets only after role permissions commit', async () => {
    const events = { emitAsync: jest.fn().mockResolvedValue(undefined) };
    service = new RolesService(
      prisma as unknown as PrismaService,
      events as never,
    );
    prisma.role.findUnique
      .mockResolvedValueOnce({ id: 'role-patient' })
      .mockResolvedValueOnce({
        id: 'role-patient',
        name: 'patient',
        rolePermissions: [{ permission: readProfile }],
      });
    prisma.permission.findMany.mockResolvedValue([readProfile]);
    prisma.userRole.findMany.mockResolvedValue([
      { userId: 'patient-1' },
      { userId: 'patient-2' },
    ]);

    await service.updateRolePermissions('role-patient', {
      permission_ids: [readProfile.id],
    });

    expect(events.emitAsync).toHaveBeenCalledWith(
      'auth.authorization.changed',
      { userIds: ['patient-1', 'patient-2'] },
    );
    expect(prisma.userRole.findMany).toHaveBeenCalledWith({
      where: { roleId: 'role-patient' },
      select: { userId: true },
    });
  });
});
