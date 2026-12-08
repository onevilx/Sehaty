import {
  ForbiddenException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import type { RequiredPermission } from './decorators/permissions.decorator';

@Injectable()
export class PermissionsService {
  constructor(private readonly prisma: PrismaService) {}

  async assertAll(
    userId: string,
    requiredPermissions: readonly RequiredPermission[],
  ) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        id: true,
        email: true,
        authVersion: true,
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
      throw new UnauthorizedException('Account no longer exists');
    }
    const grantedPermissions = new Set(
      user.userRoles.flatMap(({ role }) =>
        role.rolePermissions.map(
          ({ permission }) => `${permission.action}:${permission.resource}`,
        ),
      ),
    );
    const allowed = requiredPermissions.every(({ action, resource }) =>
      grantedPermissions.has(`${action}:${resource}`),
    );
    if (!allowed) {
      throw new ForbiddenException('You do not have the required permissions');
    }
    return {
      id: user.id,
      email: user.email,
      authVersion: user.authVersion,
      roles: user.userRoles.map(({ role }) => role.name),
    };
  }
}
