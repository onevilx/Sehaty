import { ConfigService } from '@nestjs/config';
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
  };

  let service: AuthService;
  let createSessionSpy: jest.SpyInstance;

  beforeEach(() => {
    jest.clearAllMocks();

    service = new AuthService(
      prisma as unknown as PrismaService,
      {} as JwtService,
      {} as ConfigService,
      {} as TwoFactorService,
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
});
