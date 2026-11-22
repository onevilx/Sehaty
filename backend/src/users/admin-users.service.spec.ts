import { ConflictException, NotFoundException } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { AvatarStorageService } from '../storage/avatar-storage.service';
import { UsersService } from './users.service';

describe('UsersService admin user management', () => {
  let service: UsersService;

  const prisma = {
    user: {
      findMany: jest.fn(),
      count: jest.fn(),
      findUnique: jest.fn(),
    },
    role: {
      findMany: jest.fn(),
    },
    userRole: {
      count: jest.fn(),
      deleteMany: jest.fn(),
      createMany: jest.fn(),
    },
    refreshSession: {
      deleteMany: jest.fn(),
    },
    $transaction: jest.fn(),
  };

  const avatarStorage = {
    uploadAvatar: jest.fn(),
    deleteAvatarByUrl: jest.fn(),
  };

  const events = {
    emitAsync: jest.fn().mockResolvedValue(undefined),
  };

  const createdAt = new Date('2026-11-01T10:00:00.000Z');

  const storedUser = {
    id: 'user-1',
    email: 'sara@example.com',
    fullName: 'Sara Benali',
    avatarUrl: null,
    locale: 'en',
    twofaEnabled: false,
    createdAt,
    userRoles: [{ role: { name: 'patient' } }],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    prisma.$transaction.mockImplementation(async (input: unknown) => {
      if (typeof input === 'function') {
        const transaction = input as (
          client: typeof prisma,
        ) => Promise<unknown>;
        return transaction(prisma);
      }

      return Promise.all(input as Promise<unknown>[]);
    });

    service = new UsersService(
      prisma as unknown as PrismaService,
      avatarStorage as unknown as AvatarStorageService,
      events as never,
    );
  });

  it('lists users with pagination and maps roles safely', async () => {
    prisma.user.findMany.mockResolvedValue([storedUser]);
    prisma.user.count.mockResolvedValue(21);

    const result = await service.listUsers({
      page: 2,
      pageSize: 10,
    });

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {},
        skip: 10,
        take: 10,
      }),
    );
    expect(prisma.user.count).toHaveBeenCalledWith({ where: {} });
    expect(result).toEqual({
      items: [
        {
          id: 'user-1',
          email: 'sara@example.com',
          full_name: 'Sara Benali',
          avatar_url: null,
          locale: 'en',
          twofa_enabled: false,
          roles: ['patient'],
          created_at: createdAt,
        },
      ],
      total: 21,
      page: 2,
      pageSize: 10,
    });
  });

  it('searches names and emails case-insensitively after trimming', async () => {
    prisma.user.findMany.mockResolvedValue([]);
    prisma.user.count.mockResolvedValue(0);

    await service.listUsers({
      q: '  sara  ',
      page: 1,
      pageSize: 20,
    });

    const expectedWhere = {
      OR: [
        {
          fullName: {
            contains: 'sara',
            mode: 'insensitive',
          },
        },
        {
          email: {
            contains: 'sara',
            mode: 'insensitive',
          },
        },
      ],
    };

    expect(prisma.user.findMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expectedWhere }),
    );
    expect(prisma.user.count).toHaveBeenCalledWith({
      where: expectedWhere,
    });
  });

  it('returns one user with connected accounts and clinic memberships', async () => {
    prisma.user.findUnique.mockResolvedValue({
      ...storedUser,
      accounts: [{ provider: 'google' }, { provider: '42' }],
      clinicMemberships: [
        {
          id: 'membership-1',
          staffRole: 'DOCTOR',
          clinic: {
            id: 'clinic-main',
            name: 'Sehaty',
          },
        },
      ],
    });

    const result = await service.findUserById('user-1');

    expect(prisma.user.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ where: { id: 'user-1' } }),
    );
    expect(result).toMatchObject({
      id: 'user-1',
      roles: ['patient'],
      connected_accounts: ['google', '42'],
      clinic_memberships: [
        {
          id: 'membership-1',
          staff_role: 'DOCTOR',
          clinic: {
            id: 'clinic-main',
            name: 'Sehaty',
          },
        },
      ],
    });
  });

  it('returns not found when the requested user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(service.findUserById('missing-user')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('replaces user roles and revokes refresh sessions transactionally', async () => {
    const patientRoleId = '08ee104e-b76e-4f25-bb26-a1b534df8117';
    const adminRoleId = '1c50206b-a056-427c-a2a1-04ad1ee4a43c';

    prisma.user.findUnique
      .mockResolvedValueOnce({
        id: 'user-1',
        userRoles: [
          {
            role: {
              id: patientRoleId,
              name: 'patient',
            },
          },
        ],
      })
      .mockResolvedValueOnce({
        ...storedUser,
        userRoles: [{ role: { name: 'patient' } }, { role: { name: 'admin' } }],
        accounts: [],
        clinicMemberships: [],
      });
    prisma.role.findMany.mockResolvedValue([
      { id: patientRoleId, name: 'patient' },
      { id: adminRoleId, name: 'admin' },
    ]);
    prisma.userRole.deleteMany.mockResolvedValue({ count: 1 });
    prisma.userRole.createMany.mockResolvedValue({ count: 2 });
    prisma.refreshSession.deleteMany.mockResolvedValue({ count: 1 });

    const result = await service.updateUserRoles('user-1', {
      role_ids: [patientRoleId, adminRoleId],
    });

    expect(prisma.userRole.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(prisma.userRole.createMany).toHaveBeenCalledWith({
      data: [
        { userId: 'user-1', roleId: patientRoleId },
        { userId: 'user-1', roleId: adminRoleId },
      ],
    });
    expect(prisma.refreshSession.deleteMany).toHaveBeenCalledWith({
      where: { userId: 'user-1' },
    });
    expect(events.emitAsync).toHaveBeenCalledWith(
      'auth.authorization.changed',
      { userIds: ['user-1'] },
    );
    expect(result.roles).toEqual(['patient', 'admin']);
  });

  it('does not allow removal of the final application admin', async () => {
    const adminRoleId = '1c50206b-a056-427c-a2a1-04ad1ee4a43c';
    const doctorRoleId = '2a1d0dcc-cfe8-49e1-8050-3343ae5fc2c8';

    prisma.user.findUnique.mockResolvedValue({
      id: 'user-1',
      userRoles: [
        {
          role: {
            id: adminRoleId,
            name: 'admin',
          },
        },
      ],
    });
    prisma.role.findMany.mockResolvedValue([
      { id: doctorRoleId, name: 'doctor' },
    ]);
    prisma.userRole.count.mockResolvedValue(1);

    await expect(
      service.updateUserRoles('user-1', {
        role_ids: [doctorRoleId],
      }),
    ).rejects.toBeInstanceOf(ConflictException);

    expect(prisma.userRole.deleteMany).not.toHaveBeenCalled();
  });
});
