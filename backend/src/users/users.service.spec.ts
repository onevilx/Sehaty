import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { AvatarStorageService } from '../storage/avatar-storage.service';
import { UsersService } from './users.service';

describe('UsersService profile updates', () => {
  let service: UsersService;

  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
  };

  const avatarStorage = {
    uploadAvatar: jest.fn(),
    deleteAvatarByUrl: jest.fn(),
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
      avatarStorage as unknown as AvatarStorageService,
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

  it('uploads an avatar, saves its URL, and removes the previous object', async () => {
    const oldAvatarUrl =
      'http://localhost:9000/sihaty-avatars/user-1/old.jpg';
    const newAvatarUrl =
      'http://localhost:9000/sihaty-avatars/user-1/new.jpg';
    const file = {
      buffer: Buffer.from('image-bytes'),
      mimetype: 'image/jpeg',
    } as Express.Multer.File;

    prisma.user.findUnique
      .mockResolvedValueOnce({ avatarUrl: oldAvatarUrl })
      .mockResolvedValueOnce({
        ...storedUser,
        avatarUrl: newAvatarUrl,
      });
    prisma.user.update.mockResolvedValue({});
    avatarStorage.uploadAvatar.mockResolvedValue({
      objectName: 'user-1/new.jpg',
      url: newAvatarUrl,
    });

    const result = await service.uploadAvatar('user-1', file);

    expect(avatarStorage.uploadAvatar).toHaveBeenCalledWith(
      'user-1',
      file.buffer,
      'image/jpeg',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { avatarUrl: newAvatarUrl },
    });
    expect(avatarStorage.deleteAvatarByUrl).toHaveBeenCalledWith(
      oldAvatarUrl,
    );
    expect(result.avatar_url).toBe(newAvatarUrl);
  });

  it('does not attempt to delete an old object on the first avatar upload', async () => {
    const newAvatarUrl =
      'http://localhost:9000/sihaty-avatars/user-1/new.png';
    const file = {
      buffer: Buffer.from('image-bytes'),
      mimetype: 'image/png',
    } as Express.Multer.File;

    prisma.user.findUnique
      .mockResolvedValueOnce({ avatarUrl: null })
      .mockResolvedValueOnce({
        ...storedUser,
        avatarUrl: newAvatarUrl,
      });
    prisma.user.update.mockResolvedValue({});
    avatarStorage.uploadAvatar.mockResolvedValue({
      objectName: 'user-1/new.png',
      url: newAvatarUrl,
    });

    await service.uploadAvatar('user-1', file);

    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
  });

  it('cleans up a newly uploaded object when the database update fails', async () => {
    const newAvatarUrl =
      'http://localhost:9000/sihaty-avatars/user-1/new.webp';
    const databaseError = new Error('Database unavailable');
    const file = {
      buffer: Buffer.from('image-bytes'),
      mimetype: 'image/webp',
    } as Express.Multer.File;

    prisma.user.findUnique.mockResolvedValue({ avatarUrl: null });
    prisma.user.update.mockRejectedValue(databaseError);
    avatarStorage.uploadAvatar.mockResolvedValue({
      objectName: 'user-1/new.webp',
      url: newAvatarUrl,
    });

    await expect(
      service.uploadAvatar('user-1', file),
    ).rejects.toBe(databaseError);

    expect(avatarStorage.deleteAvatarByUrl).toHaveBeenCalledWith(
      newAvatarUrl,
    );
  });

  it('rejects an avatar upload when the user does not exist', async () => {
    prisma.user.findUnique.mockResolvedValue(null);

    await expect(
      service.uploadAvatar('missing-user', {
        buffer: Buffer.from('image-bytes'),
        mimetype: 'image/jpeg',
      } as Express.Multer.File),
    ).rejects.toBeInstanceOf(NotFoundException);

    expect(avatarStorage.uploadAvatar).not.toHaveBeenCalled();
    expect(prisma.user.update).not.toHaveBeenCalled();
  });

  it('removes an avatar from the database and object storage', async () => {
    const avatarUrl =
      'http://localhost:9000/sihaty-avatars/user-1/avatar.jpg';

    prisma.user.findUnique
      .mockResolvedValueOnce({ avatarUrl })
      .mockResolvedValueOnce({
        ...storedUser,
        avatarUrl: null,
      });
    prisma.user.update.mockResolvedValue({});

    const result = await service.removeAvatar('user-1');

    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { avatarUrl: null },
    });
    expect(avatarStorage.deleteAvatarByUrl).toHaveBeenCalledWith(
      avatarUrl,
    );
    expect(result.avatar_url).toBeNull();
  });

  it('keeps avatar removal idempotent when no avatar is stored', async () => {
    prisma.user.findUnique
      .mockResolvedValueOnce({ avatarUrl: null })
      .mockResolvedValueOnce(storedUser);

    const result = await service.removeAvatar('user-1');

    expect(prisma.user.update).not.toHaveBeenCalled();
    expect(avatarStorage.deleteAvatarByUrl).not.toHaveBeenCalled();
    expect(result.avatar_url).toBeNull();
  });
});
