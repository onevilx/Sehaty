import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  NotFoundException,
  InternalServerErrorException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtService } from '@nestjs/jwt';
import { ConfigService } from '@nestjs/config';
import type { RefreshTokenPayload } from './interfaces/refresh-token-payload.interface';
import type { JwtDuration } from './types/jwt-duration.type';
import { createHash, randomUUID } from 'node:crypto';
import { TwoFactorPurpose } from '@prisma/client';
import { TwoFactorService } from './two-factor.service';
import { VerifyTwoFactorCodeDto } from './dto/verify-two-factor-code.dto';
import type { OAuthProfile } from './oauth/oauth-profile.interface';

interface AuthenticatedUserRecord {
  id: string;
  email: string;
  authVersion: number;
  fullName: string;
  avatarUrl: string | null;
  locale: string;
  twofaEnabled: boolean;
  createdAt: Date;
  userRoles: Array<{
    role: {
      name: string;
    };
  }>;
}

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
    private readonly configService: ConfigService,
    private readonly twoFactorService: TwoFactorService,
  ) {}

  private signAccessToken(
    userId: string,
    email: string,
    roles: string[],
    authVersion: number,
  ): Promise<string> {
    return this.jwtService.signAsync({ sub: userId, email, roles, authVersion });
  }

  private signRefreshToken(
    userId: string,
    sessionId: string,
    authVersion: number,
  ): Promise<string> {
    const payload: RefreshTokenPayload = {
      sub: userId,
      sid: sessionId,
      jti: randomUUID(),
      authVersion,
    };
    const secret = this.configService.getOrThrow<string>('JWT_REFRESH_SECRET');
    const expiresIn =
      this.configService.get<JwtDuration>('JWT_REFRESH_EXPIRES_IN') ?? '7d';
    return this.jwtService.signAsync(payload, {
      secret,
      expiresIn,
    });
  }

  private hashRefreshToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }

  private async revokeRefreshSession(sessionId: string): Promise<void> {
    await this.prisma.refreshSession.deleteMany({
      where: {
        id: sessionId,
      },
    });
  }

  private async issueRefreshToken(
    userId: string,
    sessionId: string,
    authVersion: number,
  ): Promise<{
    refreshToken: string;
    tokenHash: string;
    expiresAt: Date;
  }> {
    const refreshToken = await this.signRefreshToken(userId, sessionId, authVersion);

    const payload = this.jwtService.decode<RefreshTokenPayload>(refreshToken);

    if (!payload?.exp) {
      throw new InternalServerErrorException(
        'Refresh token expiration was not generated',
      );
    }

    return {
      refreshToken,
      tokenHash: this.hashRefreshToken(refreshToken),
      expiresAt: new Date(payload.exp * 1000),
    };
  }

  private async createRefreshSession(userId: string, authVersion: number): Promise<{
    refreshToken: string;
    expiresAt: Date;
  }> {
    const sessionId = randomUUID();

    const { refreshToken, tokenHash, expiresAt } = await this.issueRefreshToken(
      userId,
      sessionId,
      authVersion,
    );

    await this.prisma.refreshSession.create({
      data: {
        id: sessionId,
        userId,
        tokenHash,
        expiresAt,
      },
    });

    return {
      refreshToken,
      expiresAt,
    };
  }

  private async createAuthenticatedSessionResponse(
    user: AuthenticatedUserRecord,
  ) {
    const roles = user.userRoles.map(({ role }) => role.name);

    const accessToken = await this.signAccessToken(user.id, user.email, roles, user.authVersion);

    const { refreshToken, expiresAt } = await this.createRefreshSession(
      user.id,
      user.authVersion,
    );

    return {
      requiresTwoFactor: false as const,
      publicResponse: {
        user: {
          id: user.id,
          email: user.email,
          full_name: user.fullName,
          avatar_url: user.avatarUrl,
          locale: user.locale,
          twofa_enabled: user.twofaEnabled,
          roles,
          created_at: user.createdAt,
        },
        access_token: accessToken,
      },
      refreshToken,
      expiresAt,
    };
  }

  private async completePrimaryAuthentication(user: AuthenticatedUserRecord) {
    if (user.twofaEnabled) {
      const challenge = await this.twoFactorService.issueCode(
        user.id,
        user.email,
        TwoFactorPurpose.LOGIN,
      );
      return {
        requiresTwoFactor: true as const,
        publicResponse: {
          twofa_required: true as const,
          challenge_id: challenge.challengeId,
          expires_at: challenge.expiresAt,
        },
      };
    }
    return this.createAuthenticatedSessionResponse(user);
  }

  async register(dto: RegisterDto) {
    const email = dto.email.trim().toLowerCase();
    const fullName = dto.full_name.trim();

    const passwordHash = await argon2.hash(dto.password);

    try {
      const user = await this.prisma.$transaction(async (tx) => {
        const patientRole = await tx.role.upsert({
          where: { name: 'patient' },
          update: {},
          create: { name: 'patient' },
        });

        return tx.user.create({
          data: {
            email,
            passwordHash,
            fullName,
            userRoles: {
              create: {
                roleId: patientRole.id,
              },
            },
          },
          select: {
            id: true,
            email: true,
            authVersion: true,
            fullName: true,
            avatarUrl: true,
            locale: true,
            twofaEnabled: true,
            createdAt: true,
            userRoles: {
              select: {
                role: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        });
      });
      const roles = user.userRoles.map(({ role }) => role.name);
      const accessToken = await this.signAccessToken(
        user.id,
        user.email,
        roles,
        user.authVersion,
      );
      const { refreshToken, expiresAt } = await this.createRefreshSession(
        user.id,
        user.authVersion,
      );
      return {
        publicResponse: {
          user: {
            id: user.id,
            email: user.email,
            full_name: user.fullName,
            avatar_url: user.avatarUrl,
            locale: user.locale,
            twofa_enabled: user.twofaEnabled,
            roles,
            created_at: user.createdAt,
          },
          access_token: accessToken,
        },
        refreshToken,
        expiresAt,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2002'
      ) {
        throw new ConflictException(
          'An account with this email already exists',
        );
      }

      throw error;
    }
  }

  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
        authVersion: true,
        fullName: true,
        avatarUrl: true,
        locale: true,
        twofaEnabled: true,
        createdAt: true,
        userRoles: {
          select: {
            role: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    if (!user?.passwordHash) {
      throw new UnauthorizedException('Invalid email or password');
    }

    const passwordMatches = await argon2.verify(
      user.passwordHash,
      dto.password,
    );

    if (!passwordMatches) {
      throw new UnauthorizedException('Invalid email or password');
    }
    return this.completePrimaryAuthentication(user);
  }

  async refreshAccessToken(refreshToken: string) {
    let payload: RefreshTokenPayload;

    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        refreshToken,
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
        },
      );
    } catch {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (!payload.sub || !payload.sid || !payload.jti) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const session = await this.prisma.refreshSession.findUnique({
      where: {
        id: payload.sid,
      },
      select: {
        userId: true,
        tokenHash: true,
        expiresAt: true,
        user: {
          select: {
            id: true,
            email: true,
            authVersion: true,
            userRoles: {
              select: {
                role: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        },
      },
    });

    const receivedTokenHash = this.hashRefreshToken(refreshToken);

    if (!session) {
      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (session.expiresAt <= new Date()) {
      await this.revokeRefreshSession(payload.sid);

      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (session.userId !== payload.sub || session.user.authVersion !== (payload.authVersion ?? 0)) {
      await this.revokeRefreshSession(payload.sid);

      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    if (session.tokenHash !== receivedTokenHash) {
      await this.revokeRefreshSession(payload.sid);

      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    const roles = session.user.userRoles.map(({ role }) => role.name);

    const accessToken = await this.signAccessToken(
      session.user.id,
      session.user.email,
      roles,
      session.user.authVersion,
    );

    const {
      refreshToken: rotatedRefreshToken,
      tokenHash: rotatedTokenHash,
      expiresAt: rotatedExpiresAt,
    } = await this.issueRefreshToken(session.user.id, payload.sid, session.user.authVersion);

    const rotationResult = await this.prisma.refreshSession.updateMany({
      where: {
        id: payload.sid,
        userId: payload.sub,
        tokenHash: receivedTokenHash,
        expiresAt: {
          gt: new Date(),
        },
      },
      data: {
        tokenHash: rotatedTokenHash,
        expiresAt: rotatedExpiresAt,
      },
    });

    if (rotationResult.count !== 1) {
      await this.revokeRefreshSession(payload.sid);

      throw new UnauthorizedException('Invalid or expired refresh token');
    }

    return {
      publicResponse: {
        access_token: accessToken,
      },
      refreshToken: rotatedRefreshToken,
      expiresAt: rotatedExpiresAt,
    };
  }

  async logout(refreshToken?: string): Promise<void> {
    if (!refreshToken) {
      return;
    }

    let payload: RefreshTokenPayload;
    try {
      payload = await this.jwtService.verifyAsync<RefreshTokenPayload>(
        refreshToken,
        {
          secret: this.configService.getOrThrow<string>('JWT_REFRESH_SECRET'),
          ignoreExpiration: true,
        },
      );
    } catch {
      return;
    }
    if (typeof payload.sid !== 'string' || typeof payload.sub !== 'string') {
      return;
    }
    await this.prisma.refreshSession.deleteMany({
      where: {
        id: payload.sid,
        userId: payload.sub,
      },
    });
  }

  async getPermissions(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        userRoles: {
          select: {
            role: {
              select: {
                name: true,
                rolePermissions: {
                  select: {
                    permission: {
                      select: {
                        action: true,
                        resource: true,
                      },
                    },
                  },
                },
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    const effectivePermissions = new Map<
      string,
      {
        action: string;
        resource: string;
      }
    >();

    for (const { role } of user.userRoles) {
      for (const { permission } of role.rolePermissions) {
        const key = `${permission.resource}:${permission.action}`;

        effectivePermissions.set(key, permission);
      }
    }

    const permissions = [...effectivePermissions.values()].sort(
      (first, second) => {
        const resourceComparison = first.resource.localeCompare(
          second.resource,
        );

        if (resourceComparison !== 0) {
          return resourceComparison;
        }

        return first.action.localeCompare(second.action);
      },
    );

    return {
      roles: user.userRoles.map(({ role }) => role.name),
      permissions,
    };
  }

  async requestTwoFactorEnable(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        email: true,
        twofaEnabled: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.twofaEnabled) {
      throw new ConflictException(
        'Two-factor authentication is already enabled',
      );
    }

    const challenge = await this.twoFactorService.issueCode(
      userId,
      user.email,
      TwoFactorPurpose.ENABLE,
    );

    return {
      message: 'Verification code sent',
      challenge_id: challenge.challengeId,
      expires_at: challenge.expiresAt,
    };
  }
  async verifyTwoFactorEnable(userId: string, dto: VerifyTwoFactorCodeDto) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        twofaEnabled: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (user.twofaEnabled) {
      throw new ConflictException(
        'Two-factor authentication is already enabled',
      );
    }

    await this.twoFactorService.verifyCode(
      userId,
      dto.challenge_id,
      TwoFactorPurpose.ENABLE,
      dto.code,
    );

    await this.prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        twofaEnabled: true,
      },
    });

    return {
      message: 'Two-factor authentication enabled',
      twofa_enabled: true,
    };
  }
  async verifyTwoFactorLogin(dto: VerifyTwoFactorCodeDto) {
    const { userId, authVersion } = await this.twoFactorService.verifyLoginCode(
      dto.challenge_id,
      dto.code,
    );

    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        email: true,
        authVersion: true,
        fullName: true,
        avatarUrl: true,
        locale: true,
        twofaEnabled: true,
        createdAt: true,
        userRoles: {
          select: {
            role: {
              select: {
                name: true,
              },
            },
          },
        },
      },
    });

    if (!user?.twofaEnabled || user.authVersion !== authVersion) {
      throw new UnauthorizedException('Invalid or expired verification code');
    }

    return this.createAuthenticatedSessionResponse(user);
  }
  async requestTwoFactorDisable(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        email: true,
        twofaEnabled: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.twofaEnabled) {
      throw new ConflictException('Two-factor authentication is not enabled');
    }

    const challenge = await this.twoFactorService.issueCode(
      userId,
      user.email,
      TwoFactorPurpose.DISABLE,
    );

    return {
      message: 'Verification code sent',
      challenge_id: challenge.challengeId,
      expires_at: challenge.expiresAt,
    };
  }

  async verifyTwoFactorDisable(userId: string, dto: VerifyTwoFactorCodeDto) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        twofaEnabled: true,
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    if (!user.twofaEnabled) {
      throw new ConflictException('Two-factor authentication is not enabled');
    }

    await this.twoFactorService.verifyCode(
      userId,
      dto.challenge_id,
      TwoFactorPurpose.DISABLE,
      dto.code,
    );

    await this.prisma.user.update({
      where: {
        id: userId,
      },
      data: {
        twofaEnabled: false,
        twofaSecret: null,
      },
    });

    return {
      message: 'Two-factor authentication disabled',
      twofa_enabled: false,
    };
  }

  async loginWithOAuth(profile: OAuthProfile) {
    const email = profile.email.trim().toLowerCase();

    const user = await this.prisma.$transaction(async (tx) => {
      const linkedAccount = await tx.account.findUnique({
        where: {
          provider_providerAccountId: {
            provider: profile.provider,
            providerAccountId: profile.providerAccountId,
          },
        },
        select: {
          user: {
            select: {
              id: true,
              email: true,
              authVersion: true,
              fullName: true,
              avatarUrl: true,
              locale: true,
              twofaEnabled: true,
              createdAt: true,
              userRoles: {
                select: {
                  role: {
                    select: {
                      name: true,
                    },
                  },
                },
              },
            },
          },
        },
      });

      if (linkedAccount) {
        return linkedAccount.user;
      }

      const existingUser = await tx.user.findUnique({
        where: {
          email,
        },
        select: {
          id: true,
        },
      });

      if (existingUser) {
        await tx.account.create({
          data: {
            userId: existingUser.id,
            provider: profile.provider,
            providerAccountId: profile.providerAccountId,
          },
        });

        return tx.user.findUniqueOrThrow({
          where: {
            id: existingUser.id,
          },
          select: {
            id: true,
            email: true,
            authVersion: true,
            fullName: true,
            avatarUrl: true,
            locale: true,
            twofaEnabled: true,
            createdAt: true,
            userRoles: {
              select: {
                role: {
                  select: {
                    name: true,
                  },
                },
              },
            },
          },
        });
      }

      const patientRole = await tx.role.upsert({
        where: {
          name: 'patient',
        },
        update: {},
        create: {
          name: 'patient',
        },
      });

      return tx.user.create({
        data: {
          email,
          fullName: profile.fullName,
          avatarUrl: profile.avatarUrl,
          accounts: {
            create: {
              provider: profile.provider,
              providerAccountId: profile.providerAccountId,
            },
          },
          userRoles: {
            create: {
              roleId: patientRole.id,
            },
          },
        },
        select: {
          id: true,
          email: true,
          authVersion: true,
          fullName: true,
          avatarUrl: true,
          locale: true,
          twofaEnabled: true,
          createdAt: true,
          userRoles: {
            select: {
              role: {
                select: {
                  name: true,
                },
              },
            },
          },
        },
      });
    });
    return this.completePrimaryAuthentication(user);
  }
  async getOAuthTwoFactorChallenge(challengeId: string) {
    const challenge = await this.prisma.twoFactorChallenge.findFirst({
      where: {
        id: challengeId,
        purpose: TwoFactorPurpose.LOGIN,
        usedAt: null,
        expiresAt: {
          gt: new Date(),
        },
        failedAttempts: {
          lt: 5,
        },
        user: {
          twofaEnabled: true,
        },
      },
      select: {
        id: true,
        expiresAt: true,
      },
    });

    if (!challenge) {
      throw new UnauthorizedException(
        'Verification has expired. Please sign in again.',
      );
    }

    return {
      twofa_required: true as const,
      challenge_id: challenge.id,
      expires_at: challenge.expiresAt,
    };
  }
}
