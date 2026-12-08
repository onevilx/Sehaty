import {
  BadRequestException,
  Injectable,
  ConflictException,
  Logger,
  NotFoundException,
  Optional,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { Prisma } from '@prisma/client';
import { AUTHORIZATION_CHANGED_EVENT } from '../auth/authorization.events';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMeDto } from './dto/update-me.dto';
import { AvatarStorageService } from '../storage/avatar-storage.service';
import { ListUsersQueryDto } from './dto/list-users-query.dto';
import { UpdateUserRolesDto } from './dto/update-user-roles.dto';
import { randomUUID } from 'node:crypto';
import { CircleService } from './circle.service';
import type { UserChangeEvent } from '../notifications/domain-notifications.listener';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly avatarStorage: AvatarStorageService,
    @Optional() private readonly events?: EventEmitter2,
    @Optional() private readonly circle?: CircleService,
  ) {}

  async findMe(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: { id: userId },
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

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      full_name: user.fullName,
      avatar_url: user.avatarUrl,
      locale: user.locale,
      twofa_enabled: user.twofaEnabled,
      roles: user.userRoles.map(({ role }) => role.name),
      created_at: user.createdAt,
    };
  }

  async updateMe(userId: string, dto: UpdateMeDto) {
    if (dto.full_name === undefined && dto.locale === undefined) {
      throw new BadRequestException(
        'Provide at least one profile field to update',
      );
    }

    try {
      const user = await this.prisma.user.update({
        where: {
          id: userId,
        },
        data: {
          ...(dto.full_name !== undefined && {
            fullName: dto.full_name,
          }),
          ...(dto.locale !== undefined && {
            locale: dto.locale,
          }),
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

      return {
        id: user.id,
        email: user.email,
        full_name: user.fullName,
        avatar_url: user.avatarUrl,
        locale: user.locale,
        twofa_enabled: user.twofaEnabled,
        roles: user.userRoles.map(({ role }) => role.name),
        created_at: user.createdAt,
      };
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('User not found');
      }

      throw error;
    }
  }
  async updateUserByAdmin(targetUserId: string, dto: UpdateMeDto) {
    await this.updateMe(targetUserId, dto);

    return this.findUserById(targetUserId);
  }
  async uploadAvatar(userId: string, file: Express.Multer.File) {
    const currentUser = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        avatarUrl: true,
      },
    });

    if (!currentUser) {
      throw new NotFoundException('User not found');
    }

    const storedAvatar = await this.avatarStorage.uploadAvatar(
      userId,
      file.buffer,
      file.mimetype,
    );

    try {
      await this.prisma.user.update({
        where: {
          id: userId,
        },
        data: {
          avatarUrl: storedAvatar.url,
        },
      });
    } catch (error) {
      await this.deleteAvatarFileSafely(storedAvatar.url);

      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('User not found');
      }

      throw error;
    }

    await this.deleteAvatarFileSafely(currentUser.avatarUrl);

    return this.findMe(userId);
  }

  async removeAvatar(userId: string) {
    const currentUser = await this.prisma.user.findUnique({
      where: {
        id: userId,
      },
      select: {
        avatarUrl: true,
      },
    });

    if (!currentUser) {
      throw new NotFoundException('User not found');
    }

    if (!currentUser.avatarUrl) {
      return this.findMe(userId);
    }

    try {
      await this.prisma.user.update({
        where: {
          id: userId,
        },
        data: {
          avatarUrl: null,
        },
      });
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2025'
      ) {
        throw new NotFoundException('User not found');
      }

      throw error;
    }

    await this.deleteAvatarFileSafely(currentUser.avatarUrl);

    return this.findMe(userId);
  }

  private async deleteAvatarFileSafely(
    avatarUrl: string | null,
  ): Promise<void> {
    if (!avatarUrl) {
      return;
    }

    try {
      await this.avatarStorage.deleteAvatarByUrl(avatarUrl);
    } catch (error) {
      const message = error instanceof Error ? error.message : String(error);

      this.logger.warn(`Unable to delete avatar object: ${message}`);
    }
  }
  async listUsers(query: ListUsersQueryDto) {
    const search = query.q?.trim();

    const where: Prisma.UserWhereInput = search
      ? {
          OR: [
            {
              fullName: {
                contains: search,
                mode: 'insensitive',
              },
            },
            {
              email: {
                contains: search,
                mode: 'insensitive',
              },
            },
          ],
        }
      : {};

    const [users, total] = await this.prisma.$transaction([
      this.prisma.user.findMany({
        where,
        skip: (query.page - 1) * query.pageSize,
        take: query.pageSize,
        orderBy: [{ createdAt: 'desc' }, { id: 'asc' }],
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
      }),

      this.prisma.user.count({
        where,
      }),
    ]);

    return {
      items: users.map((user) => ({
        id: user.id,
        email: user.email,
        full_name: user.fullName,
        avatar_url: user.avatarUrl,
        locale: user.locale,
        twofa_enabled: user.twofaEnabled,
        roles: user.userRoles.map(({ role }) => role.name),
        created_at: user.createdAt,
      })),
      total,
      page: query.page,
      pageSize: query.pageSize,
    };
  }
  async findUserById(userId: string) {
    const user = await this.prisma.user.findUnique({
      where: {
        id: userId,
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

        accounts: {
          select: {
            provider: true,
          },
        },

        clinicMemberships: {
          select: {
            id: true,
            staffRole: true,
            clinic: {
              select: {
                id: true,
                name: true,
              },
            },
          },
        },
      },
    });

    if (!user) {
      throw new NotFoundException('User not found');
    }

    return {
      id: user.id,
      email: user.email,
      full_name: user.fullName,
      avatar_url: user.avatarUrl,
      locale: user.locale,
      twofa_enabled: user.twofaEnabled,
      roles: user.userRoles.map(({ role }) => role.name),
      connected_accounts: user.accounts.map(({ provider }) => provider),
      clinic_memberships: user.clinicMemberships.map((membership) => ({
        id: membership.id,
        staff_role: membership.staffRole,
        clinic: membership.clinic,
      })),
      created_at: user.createdAt,
    };
  }
  async updateUserRoles(
    actorUserId: string,
    userId: string,
    dto: UpdateUserRolesDto,
  ) {
    let rolesChanged = false;

    try {
      rolesChanged = await this.prisma.$transaction(
        async (tx) => {
          const user = await tx.user.findUnique({
            where: {
              id: userId,
            },
            select: {
              id: true,
              userRoles: {
                select: {
                  role: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
            },
          });

          if (!user) {
            throw new NotFoundException('User not found');
          }
          const requestedRoles = await tx.role.findMany({
            where: {
              id: {
                in: dto.role_ids,
              },
            },
            select: {
              id: true,
              name: true,
            },
          });
          if (requestedRoles.length !== dto.role_ids.length) {
            const foundRoleIds = new Set(requestedRoles.map((role) => role.id));
            const unknownRoleIds = dto.role_ids.filter(
              (roleId) => !foundRoleIds.has(roleId),
            );
            throw new BadRequestException(
              `Unknown role IDs: ${unknownRoleIds.join(', ')}`,
            );
          }

          const currentRoleIds = new Set(
            user.userRoles.map(({ role }) => role.id),
          );
          const requestedRoleIds = new Set(
            requestedRoles.map((role) => role.id),
          );
          const rolesAreUnchanged =
            currentRoleIds.size === requestedRoleIds.size &&
            [...requestedRoleIds].every((roleId) => currentRoleIds.has(roleId));

          if (rolesAreUnchanged) {
            return false;
          }

          const currentAdminRole = user.userRoles.find(
            ({ role }) => role.name === 'admin',
          );
          const willRemainAdmin = requestedRoles.some(
            (role) => role.name === 'admin',
          );

          if (currentAdminRole && !willRemainAdmin) {
            const adminCount = await tx.userRole.count({
              where: {
                roleId: currentAdminRole.role.id,
              },
            });
            if (adminCount <= 1) {
              throw new ConflictException(
                'Cannot remove the final application admin',
              );
            }
          }
          await tx.userRole.deleteMany({
            where: {
              userId,
            },
          });
          await tx.userRole.createMany({
            data: requestedRoles.map((role) => ({
              userId,
              roleId: role.id,
            })),
          });
          await tx.refreshSession.deleteMany({
            where: {
              userId,
            },
          });

          return true;
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (
        error instanceof Prisma.PrismaClientKnownRequestError &&
        error.code === 'P2034'
      ) {
        throw new ConflictException('Roles changed concurrently. Please retry');
      }
      throw error;
    }

    if (rolesChanged) {
      const roleChangeEvent: UserChangeEvent = {
        event_id: randomUUID(),
        actor_id: actorUserId,
        user_id: userId,
        changed: true,
      };

      try {
        await this.events?.emitAsync(AUTHORIZATION_CHANGED_EVENT, {
          userIds: [userId],
        });
      } catch (error) {
        this.logger.error(
          `User roles changed but socket revocation failed for ${userId}`,
          error instanceof Error ? error.stack : undefined,
        );
      }

      const maxAttempts = 3;

      for (let attempt = 1; attempt <= maxAttempts; attempt++) {
        try {
          await this.events?.emitAsync('user.roles.changed', roleChangeEvent);
          break;
        } catch (error) {
          if (attempt === maxAttempts) {
            this.logger.error(
              `Role-change notification failed after ${maxAttempts} attempts for event ${roleChangeEvent.event_id}`,
              error instanceof Error ? error.stack : undefined,
            );
          }
        }
      }
    }
    return this.findUserById(userId);
  }

  async deleteUserByAdmin(
    actorUserId: string,
    targetUserId: string,
  ): Promise<void> {
    if (actorUserId === targetUserId) {
      throw new ConflictException(
        'You cannot delete your own account from Admin Users',
      );
    }

    let deleted: { avatarUrl: string | null; circlePeers: string[] };

    try {
      deleted = await this.prisma.$transaction(
        async (tx) => {
          const user = await tx.user.findUnique({
            where: {
              id: targetUserId,
            },
            select: {
              id: true,
              avatarUrl: true,
              userRoles: {
                select: {
                  role: {
                    select: {
                      id: true,
                      name: true,
                    },
                  },
                },
              },
              doctorResource: {
                select: {
                  id: true,
                },
              },
              _count: {
                select: {
                  clinicMemberships: true,
                  consultations: true,
                  chatMessages: true,
                },
              },
            },
          });

          if (!user) {
            throw new NotFoundException('User not found');
          }

          const adminRole = user.userRoles.find(
            ({ role }) => role.name === 'admin',
          );

          if (adminRole) {
            const adminCount = await tx.userRole.count({
              where: {
                roleId: adminRole.role.id,
              },
            });

            if (adminCount <= 1) {
              throw new ConflictException(
                'Cannot delete the final application admin',
              );
            }
          }

          const hasDirectDependencies =
            user.doctorResource !== null ||
            user._count.clinicMemberships > 0 ||
            user._count.consultations > 0 ||
            user._count.chatMessages > 0;

          if (hasDirectDependencies) {
            throw new ConflictException(
              'User has linked clinic or workflow records and cannot be deleted',
            );
          }

          const [booking, heldSlot, reviewedDocument, assignedChat] =
            await Promise.all([
              tx.booking.findFirst({
                where: { patientId: targetUserId },
                select: { id: true },
              }),
              tx.slot.findFirst({
                where: { heldByUserId: targetUserId },
                select: { id: true },
              }),
              tx.document.findFirst({
                where: { reviewedBy: targetUserId },
                select: { id: true },
              }),
              tx.chatSession.findFirst({
                where: { receptionistId: targetUserId },
                select: { id: true },
              }),
            ]);

          if (booking || heldSlot || reviewedDocument || assignedChat) {
            throw new ConflictException(
              'User has linked clinic or workflow records and cannot be deleted',
            );
          }

          const connections = await tx.friendship.findMany({
            where: {
              OR: [{ requesterId: targetUserId }, { addresseeId: targetUserId }],
            },
            select: { requesterId: true, addresseeId: true },
          });
          await tx.user.delete({ where: { id: targetUserId } });

          return {
            avatarUrl: user.avatarUrl,
            circlePeers: connections.map(({ requesterId, addresseeId }) =>
              requesterId === targetUserId ? addresseeId : requesterId,
            ),
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2025') {
          throw new NotFoundException('User not found');
        }

        if (error.code === 'P2003') {
          throw new ConflictException(
            'User has linked records and cannot be deleted',
          );
        }

        if (error.code === 'P2034') {
          throw new ConflictException(
            'User data changed concurrently. Please retry',
          );
        }
      }

      throw error;
    }

    const { avatarUrl, circlePeers } = deleted;
    await this.circle?.publishChanged(circlePeers);
    try {
      await this.events?.emitAsync(AUTHORIZATION_CHANGED_EVENT, {
        userIds: [targetUserId],
      });
    } catch {
      this.logger.warn('Committed account deletion could not revoke sockets');
    }
    await this.deleteAvatarFileSafely(avatarUrl);
  }
}
