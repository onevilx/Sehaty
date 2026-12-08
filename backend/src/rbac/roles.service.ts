import {
  BadRequestException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { AUTHORIZATION_CHANGED_EVENT } from '../auth/authorization.events';
import { UpdateRolePermissionsDto } from './dto/update-role-permissions.dto';

@Injectable()
export class RolesService {
  private readonly logger = new Logger(RolesService.name);

  constructor(
    private readonly prisma: PrismaService,
    @Optional() private readonly events?: EventEmitter2,
  ) {}

  async listRoles() {
    const [roles, permissions] = await this.prisma.$transaction([
      this.prisma.role.findMany({
        orderBy: {
          name: 'asc',
        },
        select: {
          id: true,
          name: true,
          rolePermissions: {
            select: {
              permission: {
                select: {
                  id: true,
                  action: true,
                  resource: true,
                },
              },
            },
          },
        },
      }),
      this.prisma.permission.findMany({
        orderBy: [{ resource: 'asc' }, { action: 'asc' }],
        select: {
          id: true,
          action: true,
          resource: true,
        },
      }),
    ]);

    return {
      roles: roles.map((role) => this.mapRole(role)),
      permissions,
    };
  }

  async updateRolePermissions(roleId: string, dto: UpdateRolePermissionsDto) {
    const role = await this.prisma.role.findUnique({
      where: {
        id: roleId,
      },
      select: {
        id: true,
      },
    });

    if (!role) {
      throw new NotFoundException('Role not found');
    }

    const permissions = await this.prisma.permission.findMany({
      where: {
        id: {
          in: dto.permission_ids,
        },
      },
      select: {
        id: true,
      },
    });

    if (permissions.length !== dto.permission_ids.length) {
      const foundIds = new Set(permissions.map((permission) => permission.id));
      const unknownIds = dto.permission_ids.filter(
        (permissionId) => !foundIds.has(permissionId),
      );

      throw new BadRequestException(
        `Unknown permission IDs: ${unknownIds.join(', ')}`,
      );
    }

    await this.prisma.$transaction(async (transaction) => {
      await transaction.rolePermission.deleteMany({
        where: {
          roleId,
        },
      });

      if (dto.permission_ids.length > 0) {
        await transaction.rolePermission.createMany({
          data: dto.permission_ids.map((permissionId) => ({
            roleId,
            permissionId,
          })),
        });
      }
    });

    try {
      const affectedUsers = await this.prisma.userRole.findMany({
        where: { roleId },
        select: { userId: true },
      });

      if (affectedUsers.length > 0) {
        await this.events?.emitAsync(AUTHORIZATION_CHANGED_EVENT, {
          userIds: affectedUsers.map(({ userId }) => userId),
        });
      }
    } catch (error) {
      this.logger.error(
        `Role permissions changed but socket revocation failed for ${roleId}`,
        error instanceof Error ? error.stack : undefined,
      );
    }

    const updatedRole = await this.prisma.role.findUnique({
      where: {
        id: roleId,
      },
      select: {
        id: true,
        name: true,
        rolePermissions: {
          select: {
            permission: {
              select: {
                id: true,
                action: true,
                resource: true,
              },
            },
          },
        },
      },
    });

    if (!updatedRole) {
      throw new NotFoundException('Role not found');
    }

    return this.mapRole(updatedRole);
  }

  private mapRole(role: {
    id: string;
    name: string;
    rolePermissions: Array<{
      permission: {
        id: string;
        action: string;
        resource: string;
      };
    }>;
  }) {
    const permissions = role.rolePermissions
      .map(({ permission }) => permission)
      .sort(
        (left, right) =>
          left.resource.localeCompare(right.resource) ||
          left.action.localeCompare(right.action),
      );

    return {
      id: role.id,
      name: role.name,
      permissions,
      permission_ids: permissions.map((permission) => permission.id),
    };
  }
}
