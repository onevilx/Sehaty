import { NotFoundException } from '@nestjs/common';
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
    $transaction: jest.fn(),
  };

  const avatarStorage = {
    uploadAvatar: jest.fn(),
    deleteAvatarByUrl: jest.fn(),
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

    prisma.$transaction.mockImplementation(
      async (operations: Promise<unknown>[]) => Promise.all(operations),
    );

    service = new UsersService(
      prisma as unknown as PrismaService,
      avatarStorage as unknown as AvatarStorageService,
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
});
