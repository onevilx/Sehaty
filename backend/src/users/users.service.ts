import {
  BadRequestException,
  Injectable,
  NotFoundException,
  Logger,
} from '@nestjs/common';
import { Prisma } from '@prisma/client';
import { PrismaService } from '../prisma/prisma.service';
import { UpdateMeDto } from './dto/update-me.dto';
import { AvatarStorageService } from '../storage/avatar-storage.service';

@Injectable()
export class UsersService {
  private readonly logger = new Logger(UsersService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly avatarStorage: AvatarStorageService,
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
}
