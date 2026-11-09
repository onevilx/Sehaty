import { UnauthorizedException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import type { JwtService } from '@nestjs/jwt';
import { createHash } from 'node:crypto';
import { PrismaService } from '../prisma/prisma.service';
import { TwoFactorService } from './two-factor.service';
import { AuthService } from './auth.service';

jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

const ACCESS_SECRET = 'access-test-secret';
const REFRESH_SECRET = 'refresh-test-secret';

function hashToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

class FakeJwtService {
  private counter = 0;
  private readonly payloads = new Map<string, Record<string, unknown>>();

  async signAsync(
    payload: Record<string, unknown>,
    options: { expiresIn?: string | number } = {},
  ): Promise<string> {
    const issuedAt = Math.floor(Date.now() / 1000);
    const expiresIn = options.expiresIn === '15m' ? 15 * 60 : 7 * 24 * 60 * 60;
    const token = `test-jwt-${++this.counter}`;

    this.payloads.set(token, {
      ...payload,
      iat: issuedAt,
      exp: issuedAt + expiresIn,
    });

    return token;
  }

  async verifyAsync<T>(
    token: string,
    options: { ignoreExpiration?: boolean } = {},
  ): Promise<T> {
    const payload = this.payloads.get(token);

    if (!payload) {
      throw new Error('Invalid token');
    }

    if (
      !options.ignoreExpiration &&
      typeof payload.exp === 'number' &&
      payload.exp <= Math.floor(Date.now() / 1000)
    ) {
      throw new Error('Expired token');
    }

    return payload as T;
  }

  decode<T>(token: string): T | null {
    return (this.payloads.get(token) as T | undefined) ?? null;
  }
}

describe('AuthService refresh sessions', () => {
  let service: AuthService;
  let jwtService: JwtService;

  const prisma = {
    refreshSession: {
      create: jest.fn(),
      findUnique: jest.fn(),
      updateMany: jest.fn(),
      deleteMany: jest.fn(),
    },
  };

  beforeEach(() => {
    jest.clearAllMocks();

    jwtService = new FakeJwtService() as unknown as JwtService;

    const configService = {
      getOrThrow: jest.fn((key: string) => {
        if (key === 'JWT_REFRESH_SECRET') {
          return REFRESH_SECRET;
        }

        if (key === 'JWT_SECRET') {
          return ACCESS_SECRET;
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

    service = new AuthService(
      prisma as unknown as PrismaService,
      jwtService,
      configService as unknown as ConfigService,
      {
        issueCode: jest.fn(),
        verifyCode: jest.fn(),
      } as unknown as TwoFactorService,
    );
  });

  async function createRefreshToken(
    overrides: Partial<{
      sub: string;
      sid: string;
      jti: string;
    }> = {},
  ): Promise<string> {
    return jwtService.signAsync(
      {
        sub: 'user-1',
        sid: 'session-1',
        jti: 'token-1',
        ...overrides,
      },
      {
        secret: REFRESH_SECRET,
        expiresIn: '7d',
      },
    );
  }

  function buildStoredSession(refreshToken: string) {
    return {
      userId: 'user-1',
      tokenHash: hashToken(refreshToken),
      expiresAt: new Date(Date.now() + 60_000),
      user: {
        id: 'user-1',
        email: 'patient@sehaty.test',
        userRoles: [
          {
            role: {
              name: 'patient',
            },
          },
        ],
      },
    };
  }

  function mockStoredSession(refreshToken: string): void {
    prisma.refreshSession.findUnique.mockResolvedValue(
      buildStoredSession(refreshToken),
    );
  }

  it('rotates a valid refresh token and stores only its hash', async () => {
    const refreshToken = await createRefreshToken();
    mockStoredSession(refreshToken);
    prisma.refreshSession.updateMany.mockResolvedValue({ count: 1 });

    const result = await service.refreshAccessToken(refreshToken);

    expect(result.publicResponse.access_token).toEqual(expect.any(String));
    expect(result.refreshToken).not.toBe(refreshToken);

    const rotatedPayload = await jwtService.verifyAsync(result.refreshToken, {
      secret: REFRESH_SECRET,
    });

    expect(rotatedPayload).toMatchObject({
      sub: 'user-1',
      sid: 'session-1',
    });
    expect(rotatedPayload.jti).not.toBe('token-1');

    const update = prisma.refreshSession.updateMany.mock.calls[0][0];
    expect(update.where).toMatchObject({
      id: 'session-1',
      userId: 'user-1',
      tokenHash: hashToken(refreshToken),
    });
    expect(update.data.tokenHash).toBe(hashToken(result.refreshToken));
    expect(update.data.tokenHash).not.toBe(result.refreshToken);
    expect(prisma.refreshSession.deleteMany).not.toHaveBeenCalled();
  });

  it('revokes the session when an old refresh token is reused', async () => {
    const refreshToken = await createRefreshToken();
    prisma.refreshSession.findUnique.mockResolvedValue({
      ...buildStoredSession(refreshToken),
      tokenHash: hashToken('newer-refresh-token'),
    });

    await expect(
      service.refreshAccessToken(refreshToken),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.refreshSession.deleteMany).toHaveBeenCalledWith({
      where: { id: 'session-1' },
    });
    expect(prisma.refreshSession.updateMany).not.toHaveBeenCalled();
  });

  it('revokes the session when another request wins the rotation race', async () => {
    const refreshToken = await createRefreshToken();
    mockStoredSession(refreshToken);
    prisma.refreshSession.updateMany.mockResolvedValue({ count: 0 });

    await expect(
      service.refreshAccessToken(refreshToken),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    expect(prisma.refreshSession.deleteMany).toHaveBeenCalledWith({
      where: { id: 'session-1' },
    });
  });

  it('deletes the matching refresh session during logout', async () => {
    const refreshToken = await createRefreshToken();

    await service.logout(refreshToken);

    expect(prisma.refreshSession.deleteMany).toHaveBeenCalledWith({
      where: {
        id: 'session-1',
        userId: 'user-1',
      },
    });
  });

  it('keeps logout idempotent without a refresh token', async () => {
    await expect(service.logout()).resolves.toBeUndefined();

    expect(prisma.refreshSession.deleteMany).not.toHaveBeenCalled();
  });

  it('keeps logout idempotent for an invalid refresh token', async () => {
    await expect(service.logout('not-a-valid-jwt')).resolves.toBeUndefined();

    expect(prisma.refreshSession.deleteMany).not.toHaveBeenCalled();
  });
});
