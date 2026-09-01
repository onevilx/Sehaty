import {
  ConflictException,
  Injectable,
  UnauthorizedException,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import * as argon2 from 'argon2';
import { PrismaService } from '../prisma/prisma.service';
import { RegisterDto } from './dto/register.dto';
import { LoginDto } from './dto/login.dto';
import { JwtService } from '@nestjs/jwt';

@Injectable()
export class AuthService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly jwtService: JwtService,
  ) {}
  private signAccessToken(
    userId: string,
    email: string,
    roles: string[],
  ): Promise<string> {
    return this.jwtService.signAsync({ sub: userId, email, roles });
  }
  //register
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
      );
      // return {
      //   user: {
      //     id: user.id,
      //     email: user.email,
      //     full_name: user.fullName,
      //     avatar_url: user.avatarUrl,
      //     locale: user.locale,
      //     twofa_enabled: user.twofaEnabled,
      //     roles: user.userRoles.map(({ role }) => role.name),
      //     created_at: user.createdAt,
      //   },
      // };
      return {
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
  //login
  async login(dto: LoginDto) {
    const email = dto.email.trim().toLowerCase();

    const user = await this.prisma.user.findUnique({
      where: { email },
      select: {
        id: true,
        email: true,
        passwordHash: true,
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
    const roles = user.userRoles.map(({ role }) => role.name);
    const accessToken = await this.signAccessToken(user.id, user.email, roles);
    // return {
    //   user: {
    //     id: user.id,
    //     email: user.email,
    //     full_name: user.fullName,
    //     avatar_url: user.avatarUrl,
    //     locale: user.locale,
    //     twofa_enabled: user.twofaEnabled,
    //     roles: user.userRoles.map(({ role }) => role.name),
    //     created_at: user.createdAt,
    //   },
    // };
    return {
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
    };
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
}
