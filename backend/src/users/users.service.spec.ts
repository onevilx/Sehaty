import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UsersService } from './users.service';

describe('UsersService profile updates', () => {
  let service: UsersService;

  const prisma = {
    user: {
      update: jest.fn(),
    },
  };

  const storedUser = {
    id: 'user-1',
    email: 'patient@sehaty.test',
    passwordHash: 'must-not-be-returned',
    fullName: 'Sara Benali',
    avatarUrl: null,
    locale: 'en',
    twofaEnabled: false,
    twofaSecret: 'must-not-be-returned',
    createdAt: new Date('2026-11-01T10:00:00.000Z'),
    userRoles: [
      {
        role: {
          name: 'patient',
        },
      },
    ],
  };

  beforeEach(() => {
    jest.clearAllMocks();

    service = new UsersService(
      prisma as unknown as PrismaService,
    );
  });

  it('updates only the full name', async () => {
    prisma.user.update.mockResolvedValue({
      ...storedUser,
      fullName: 'Sara Updated',
    });

    const result = await service.updateMe('user-1', {
      full_name: 'Sara Updated',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: { fullName: 'Sara Updated' },
      }),
    );
    expect(result.full_name).toBe('Sara Updated');
    expect(result.locale).toBe('en');
  });

  it('updates only the locale', async () => {
    prisma.user.update.mockResolvedValue({
      ...storedUser,
      locale: 'fr',
    });

    const result = await service.updateMe('user-1', {
      locale: 'fr',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: { locale: 'fr' },
      }),
    );
    expect(result.full_name).toBe('Sara Benali');
    expect(result.locale).toBe('fr');
  });

  it('updates the full name and locale together', async () => {
    prisma.user.update.mockResolvedValue({
      ...storedUser,
      fullName: 'Sara Updated',
      locale: 'ar',
    });

    const result = await service.updateMe('user-1', {
      full_name: 'Sara Updated',
      locale: 'ar',
    });

    expect(prisma.user.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 'user-1' },
        data: {
          fullName: 'Sara Updated',
          locale: 'ar',
        },
      }),
    );
    expect(result).toMatchObject({
      full_name: 'Sara Updated',
      locale: 'ar',
    });
  });

  it('rejects an empty profile update', async () => {
    await expect(
      service.updateMe('user-1', {}),
    ).rejects.toBeInstanceOf(BadRequestException);

    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('returns not found when the authenticated user does not exist', async () => {
    prisma.user.update.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError(
        'The record does not exist',
        {
          code: 'P2025',
          clientVersion: '5.22.0',
        },
      ),
    );

    await expect(
      service.updateMe('missing-user', {
        locale: 'fr',
      }),
    ).rejects.toBeInstanceOf(NotFoundException);
  });

  it('does not expose password or 2FA secrets in the response', async () => {
    prisma.user.update.mockResolvedValue(storedUser);

    const result = await service.updateMe('user-1', {
      locale: 'en',
    });

    expect(result).not.toHaveProperty('passwordHash');
    expect(result).not.toHaveProperty('password_hash');
    expect(result).not.toHaveProperty('twofaSecret');
    expect(result).not.toHaveProperty('twofa_secret');
  });
});
