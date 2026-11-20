import { ConfigService } from '@nestjs/config';
import { UnauthorizedException } from '@nestjs/common';
import { TwoFactorPurpose } from '@prisma/client';
import type { JwtService } from '@nestjs/jwt';
import { PrismaService } from '../prisma/prisma.service';
import { AuthService } from './auth.service';
import { OAuthProvider } from './oauth/oauth-provider.enum';
import type { OAuthProfile } from './oauth/oauth-profile.interface';
import { TwoFactorService } from './two-factor.service';

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

describe('AuthService OAuth login', () => {
  const profile: OAuthProfile = {
    provider: OAuthProvider.GOOGLE,
    providerAccountId: 'google-user-1',
    email: 'PATIENT@EXAMPLE.COM',
    fullName: 'OAuth Patient',
    avatarUrl: 'https://example.com/avatar.jpg',
  };

  const user = {
    id: 'user-1',
    email: 'patient@example.com',
    fullName: 'OAuth Patient',
    avatarUrl: 'https://example.com/avatar.jpg',
    locale: 'en',
    twofaEnabled: false,
    createdAt: new Date('2026-01-01T00:00:00.000Z'),
    userRoles: [{ role: { name: 'patient' } }],
  };

  const sessionResult = {
    requiresTwoFactor: false as const,
    publicResponse: {
      user: {},
      access_token: 'access-token',
    },
    refreshToken: 'refresh-token',
    expiresAt: new Date('2026-01-08T00:00:00.000Z'),
  };

  const tx = {
    account: {
      findUnique: jest.fn(),
      create: jest.fn(),
    },
    user: {
      findUnique: jest.fn(),
      findUniqueOrThrow: jest.fn(),
      create: jest.fn(),
    },
    role: {
      upsert: jest.fn(),
    },
  };

  const prisma = {
    $transaction: jest.fn(
      (callback: (client: typeof tx) => unknown) => callback(tx),
    ),
    twoFactorChallenge: { findFirst: jest.fn() },
  };

  const twoFactorService = { issueCode: jest.fn() };
  const jwtService = { signAsync: jest.fn() };

  let service: AuthService;
  let createSessionSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService as unknown as JwtService,
      {} as ConfigService,
      twoFactorService as unknown as TwoFactorService,
    );

    createSessionSpy = jest
      .spyOn(
        service as unknown as {
          createAuthenticatedSessionResponse: (
            value: typeof user,
          ) => Promise<typeof sessionResult>;
        },
        'createAuthenticatedSessionResponse',
      )
      .mockResolvedValue(sessionResult);
  });

  it('uses an already linked provider account', async () => {
    tx.account.findUnique.mockResolvedValue({ user });

    await expect(service.loginWithOAuth(profile)).resolves.toBe(
      sessionResult,
    );

    expect(tx.account.findUnique).toHaveBeenCalledWith(
      expect.objectContaining({
        where: {
          provider_providerAccountId: {
            provider: OAuthProvider.GOOGLE,
            providerAccountId: 'google-user-1',
          },
        },
      }),
    );
    expect(tx.account.create).not.toHaveBeenCalled();
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(createSessionSpy).toHaveBeenCalledWith(user);
  });

  it('links the provider to an existing user with the same email', async () => {
    tx.account.findUnique.mockResolvedValue(null);
    tx.user.findUnique.mockResolvedValue({ id: 'user-1' });
    tx.user.findUniqueOrThrow.mockResolvedValue(user);

    await service.loginWithOAuth(profile);

    expect(tx.user.findUnique).toHaveBeenCalledWith({
      where: { email: 'patient@example.com' },
      select: { id: true },
    });
    expect(tx.account.create).toHaveBeenCalledWith({
      data: {
        userId: 'user-1',
        provider: OAuthProvider.GOOGLE,
        providerAccountId: 'google-user-1',
      },
    });
    expect(tx.role.upsert).not.toHaveBeenCalled();
    expect(tx.user.create).not.toHaveBeenCalled();
  });

  it('creates a new patient and provider account', async () => {
    tx.account.findUnique.mockResolvedValue(null);
    tx.user.findUnique.mockResolvedValue(null);
    tx.role.upsert.mockResolvedValue({ id: 'patient-role' });
    tx.user.create.mockResolvedValue(user);

    await service.loginWithOAuth(profile);

    expect(tx.role.upsert).toHaveBeenCalledWith({
      where: { name: 'patient' },
      update: {},
      create: { name: 'patient' },
    });
    expect(tx.user.create).toHaveBeenCalledWith(
      expect.objectContaining({
        data: {
          email: 'patient@example.com',
          fullName: 'OAuth Patient',
          avatarUrl: 'https://example.com/avatar.jpg',
          accounts: {
            create: {
              provider: OAuthProvider.GOOGLE,
              providerAccountId: 'google-user-1',
            },
          },
          userRoles: {
            create: {
              roleId: 'patient-role',
            },
          },
        },
      }),
    );
  });

  it.each([OAuthProvider.GOOGLE, OAuthProvider.FORTY_TWO])(
    'withholds the session for a linked %s account with 2FA enabled',
    async (provider) => {
      tx.account.findUnique.mockResolvedValue({
        user: { ...user, twofaEnabled: true },
      });
      const expiresAt = new Date(Date.now() + 300_000);
      twoFactorService.issueCode.mockResolvedValue({
        challengeId: 'oauth-challenge', expiresAt,
      });

      const result = await service.loginWithOAuth({ ...profile, provider });

      expect(result).toEqual({
        requiresTwoFactor: true,
        publicResponse: {
          twofa_required: true,
          challenge_id: 'oauth-challenge',
          expires_at: expiresAt,
        },
      });
      expect(twoFactorService.issueCode).toHaveBeenCalledTimes(1);
      expect(twoFactorService.issueCode).toHaveBeenCalledWith(
        user.id, user.email, TwoFactorPurpose.LOGIN,
      );
      expect(createSessionSpy).not.toHaveBeenCalled();
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    },
  );

  it.each([OAuthProvider.GOOGLE, OAuthProvider.FORTY_TWO])(
    'enforces 2FA when %s is first linked to an existing account',
    async (provider) => {
      tx.account.findUnique.mockResolvedValue(null);
      tx.user.findUnique.mockResolvedValue({ id: user.id });
      tx.user.findUniqueOrThrow.mockResolvedValue({ ...user, twofaEnabled: true });
      twoFactorService.issueCode.mockResolvedValue({
        challengeId: 'oauth-challenge', expiresAt: new Date(Date.now() + 300_000),
      });

      const result = await service.loginWithOAuth({ ...profile, provider });

      expect(result.requiresTwoFactor).toBe(true);
      expect(createSessionSpy).not.toHaveBeenCalled();
      expect(jwtService.signAsync).not.toHaveBeenCalled();
    },
  );

  it('returns pending metadata only for an active login challenge', async () => {
    const expiresAt = new Date(Date.now() + 300_000);
    prisma.twoFactorChallenge.findFirst.mockResolvedValue({
      id: 'oauth-challenge', expiresAt,
    });

    await expect(service.getOAuthTwoFactorChallenge('oauth-challenge'))
      .resolves.toEqual({
        twofa_required: true, challenge_id: 'oauth-challenge', expires_at: expiresAt,
      });
    expect(prisma.twoFactorChallenge.findFirst).toHaveBeenCalledWith({
      where: {
        id: 'oauth-challenge', purpose: TwoFactorPurpose.LOGIN,
        usedAt: null, expiresAt: { gt: expect.any(Date) },
        failedAttempts: { lt: 5 }, user: { twofaEnabled: true },
      },
      select: { id: true, expiresAt: true },
    });
    expect(createSessionSpy).not.toHaveBeenCalled();
  });

  it('rejects an unavailable pending challenge', async () => {
    prisma.twoFactorChallenge.findFirst.mockResolvedValue(null);
    await expect(service.getOAuthTwoFactorChallenge('expired-challenge'))
      .rejects.toBeInstanceOf(UnauthorizedException);
    expect(createSessionSpy).not.toHaveBeenCalled();
  });
});
