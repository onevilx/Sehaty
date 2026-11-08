import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { TwoFactorPurpose } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { TwoFactorService } from './two-factor.service';

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

describe('AuthService two-factor flows', () => {
  let service: AuthService;
  let passwordHash: string;

  const prisma = {
    user: {
      findUnique: jest.fn(),
      update: jest.fn(),
    },
    refreshSession: {
      create: jest.fn(),
    },
  };

  const jwtService = {
    signAsync: jest.fn(),
    decode: jest.fn(),
  };

  const twoFactorService = {
    issueCode: jest.fn(),
    verifyCode: jest.fn(),
    verifyLoginCode: jest.fn(),
  };

  const configService = {
    getOrThrow: jest.fn((key: string) => {
      if (key === 'JWT_REFRESH_SECRET') {
        return 'refresh-secret';
      }

      throw new Error(`Unexpected configuration key: ${key}`);
    }),
    get: jest.fn((key: string) => {
      if (key === 'JWT_REFRESH_EXPIRES_IN') {
        return '7d';
      }

      return undefined;
    }),
  };

  function buildUser(twofaEnabled: boolean) {
    return {
      id: 'user-1',
      email: 'patient@sehaty.test',
      passwordHash,
      fullName: 'Test Patient',
      avatarUrl: null,
      locale: 'en',
      twofaEnabled,
      createdAt: new Date('2026-01-01T00:00:00.000Z'),
      userRoles: [
        {
          role: {
            name: 'patient',
          },
        },
      ],
    };
  }

  function mockSuccessfulTokenIssuance(): void {
    jwtService.signAsync
      .mockResolvedValueOnce('access-token')
      .mockResolvedValueOnce('refresh-token');
    jwtService.decode.mockReturnValue({
      exp: Math.floor(Date.now() / 1000) + 60 * 60,
    });
    prisma.refreshSession.create.mockResolvedValue({});
  }

  beforeAll(async () => {
    passwordHash = await argon2.hash('securepass123');
  });

  beforeEach(() => {
    jest.clearAllMocks();

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      configService as unknown as ConfigService,
      twoFactorService as unknown as TwoFactorService,
    );
  });

  it('returns tokens immediately when two-factor authentication is disabled', async () => {
    prisma.user.findUnique.mockResolvedValue(buildUser(false));
    mockSuccessfulTokenIssuance();

    const result = await service.login({
      email: 'patient@sehaty.test',
      password: 'securepass123',
    });

    expect(result.requiresTwoFactor).toBe(false);
    expect(result.publicResponse).toMatchObject({
      access_token: 'access-token',
      user: {
        id: 'user-1',
        twofa_enabled: false,
      },
    });
    expect(twoFactorService.issueCode).not.toHaveBeenCalled();
    expect(prisma.refreshSession.create).toHaveBeenCalledTimes(1);
  });

  it('withholds tokens and emails a login code when two-factor authentication is enabled', async () => {
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    prisma.user.findUnique.mockResolvedValue(buildUser(true));
    twoFactorService.issueCode.mockResolvedValue({
      challengeId: 'challenge-1',
      expiresAt,
    });

    const result = await service.login({
      email: 'patient@sehaty.test',
      password: 'securepass123',
    });

    expect(twoFactorService.issueCode).toHaveBeenCalledWith(
      'user-1',
      'patient@sehaty.test',
      TwoFactorPurpose.LOGIN,
    );
    expect(result).toEqual({
      requiresTwoFactor: true,
      publicResponse: {
        twofa_required: true,
        challenge_id: 'challenge-1',
        expires_at: expiresAt,
      },
    });
    expect(jwtService.signAsync).not.toHaveBeenCalled();
    expect(prisma.refreshSession.create).not.toHaveBeenCalled();
  });

  it('issues tokens only after a valid login code', async () => {
    twoFactorService.verifyLoginCode.mockResolvedValue('user-1');
    prisma.user.findUnique.mockResolvedValue(buildUser(true));
    mockSuccessfulTokenIssuance();

    const result = await service.verifyTwoFactorLogin({
      challenge_id: 'challenge-1',
      code: '123456',
    });

    expect(twoFactorService.verifyLoginCode).toHaveBeenCalledWith(
      'challenge-1',
      '123456',
    );
    expect(result.requiresTwoFactor).toBe(false);
    expect(result.publicResponse).toHaveProperty(
      'access_token',
      'access-token',
    );
    expect(result.refreshToken).toBe('refresh-token');
  });

  it('rejects login verification if two-factor authentication was disabled meanwhile', async () => {
    twoFactorService.verifyLoginCode.mockResolvedValue('user-1');
    prisma.user.findUnique.mockResolvedValue(buildUser(false));

    await expect(
      service.verifyTwoFactorLogin({
        challenge_id: 'challenge-1',
        code: '123456',
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(jwtService.signAsync).not.toHaveBeenCalled();
  });

  it('issues an enable challenge with the correct purpose', async () => {
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    prisma.user.findUnique.mockResolvedValue({
      email: 'patient@sehaty.test',
      twofaEnabled: false,
    });
    twoFactorService.issueCode.mockResolvedValue({
      challengeId: 'enable-challenge',
      expiresAt,
    });

    await expect(
      service.requestTwoFactorEnable('user-1'),
    ).resolves.toMatchObject({
      challenge_id: 'enable-challenge',
      expires_at: expiresAt,
    });

    expect(twoFactorService.issueCode).toHaveBeenCalledWith(
      'user-1',
      'patient@sehaty.test',
      TwoFactorPurpose.ENABLE,
    );
  });

  it('enables two-factor authentication after a valid enable code', async () => {
    prisma.user.findUnique.mockResolvedValue({ twofaEnabled: false });
    twoFactorService.verifyCode.mockResolvedValue(undefined);
    prisma.user.update.mockResolvedValue({});

    await expect(
      service.verifyTwoFactorEnable('user-1', {
        challenge_id: 'enable-challenge',
        code: '123456',
      }),
    ).resolves.toMatchObject({
      twofa_enabled: true,
    });

    expect(twoFactorService.verifyCode).toHaveBeenCalledWith(
      'user-1',
      'enable-challenge',
      TwoFactorPurpose.ENABLE,
      '123456',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: { twofaEnabled: true },
    });
  });

  it('issues a disable challenge with the correct purpose', async () => {
    const expiresAt = new Date(Date.now() + 5 * 60_000);
    prisma.user.findUnique.mockResolvedValue({
      email: 'patient@sehaty.test',
      twofaEnabled: true,
    });
    twoFactorService.issueCode.mockResolvedValue({
      challengeId: 'disable-challenge',
      expiresAt,
    });

    await expect(
      service.requestTwoFactorDisable('user-1'),
    ).resolves.toMatchObject({
      challenge_id: 'disable-challenge',
      expires_at: expiresAt,
    });

    expect(twoFactorService.issueCode).toHaveBeenCalledWith(
      'user-1',
      'patient@sehaty.test',
      TwoFactorPurpose.DISABLE,
    );
  });

  it('disables two-factor authentication after a valid disable code', async () => {
    prisma.user.findUnique.mockResolvedValue({ twofaEnabled: true });
    twoFactorService.verifyCode.mockResolvedValue(undefined);
    prisma.user.update.mockResolvedValue({});

    await expect(
      service.verifyTwoFactorDisable('user-1', {
        challenge_id: 'disable-challenge',
        code: '123456',
      }),
    ).resolves.toMatchObject({
      twofa_enabled: false,
    });

    expect(twoFactorService.verifyCode).toHaveBeenCalledWith(
      'user-1',
      'disable-challenge',
      TwoFactorPurpose.DISABLE,
      '123456',
    );
    expect(prisma.user.update).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      data: {
        twofaEnabled: false,
        twofaSecret: null,
      },
    });
  });
});
