import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { DateTime } from 'luxon';
import { Prisma, ResourceType } from '@prisma/client';

const doctorAvatar = { doctorUser: { select: { avatarUrl: true } } } as const;

function withAvatar<
  T extends { doctorUser: { avatarUrl: string | null } | null },
>({ doctorUser, ...resource }: T) {
  return { ...resource, avatarUrl: doctorUser?.avatarUrl ?? null };
}

@Injectable()
export class ResourcesService {
  constructor(private prisma: PrismaService) {}

  async findAll(filters: {
    type?: string;
    status?: string;
    q?: string;
    sort?: string;
    page: number;
    pageSize: number;
  }) {
    const where: any = {};
    if (filters.type) {
      where.type = filters.type;
    }
    if (filters.status) {
      where.status = filters.status;
    } else {
      where.status = { not: 'RETIRED' };
    }
    if (filters.q) {
      where.name = { contains: filters.q, mode: 'insensitive' };
    }
    const [items, total] = await Promise.all([
      this.prisma.resource.findMany({
        where,
        orderBy: filters.sort ? { [filters.sort]: 'asc' } : undefined,
        skip: (filters.page - 1) * filters.pageSize,
        take: filters.pageSize,
        include: doctorAvatar,
      }),
      this.prisma.resource.count({ where }),
    ]);
    return {
      items: items.map(withAvatar),
      total,
      page: filters.page,
      pageSize: filters.pageSize,
    };
  }

  async getSlots(resourceId: string, date: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: {
        clinic: {
          select: {
            timezone: true,
          },
        },
      },
    });
    if (!resource) {
      throw new NotFoundException('Resource not found');
    }
    const localDay = DateTime.fromISO(date, {
      zone: resource.clinic.timezone,
    }).startOf('day');
    if (!localDay.isValid || localDay.toISODate() !== date) {
      throw new BadRequestException('Invalid clinic timezone or date');
    }
    const dayStart = localDay.toUTC().toJSDate();
    const dayEnd = localDay.plus({ day: 1 }).startOf('day').toUTC().toJSDate();
    const now = new Date();
    const slots = await this.prisma.slot.findMany({
      where: {
        resourceId,
        startAt: { gte: dayStart, lt: dayEnd },
      },
      select: {
        id: true,
        resourceId: true,
        startAt: true,
        endAt: true,
        status: true,
        holdExpiresAt: true,
      },
      orderBy: { startAt: 'asc' },
    });
    return slots.map(({ holdExpiresAt, ...slot }) => {
      const isExpiredHold =
        slot.status === 'HELD' &&
        holdExpiresAt !== null &&
        holdExpiresAt <= now;
      return {
        ...slot,
        status: isExpiredHold ? 'AVAILABLE' : slot.status,
      };
    });
  }
  async create(dto: CreateResourceDto) {
    try {
      const resource = await this.prisma.$transaction(
        async (tx) => {
          const clinic = await tx.clinic.findUnique({
            where: { id: dto.clinicId },
            select: { id: true },
          });

          if (!clinic) {
            throw new NotFoundException('Clinic not found');
          }

          await this.validateDoctorUser(tx, clinic.id, dto.type, dto.userId);

          return tx.resource.create({
            data: dto,
            include: doctorAvatar,
          });
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      return withAvatar(resource);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException(
            'Doctor account is already linked to a resource',
          );
        }
        if (error.code === 'P2034' || error.code === 'P2003') {
          throw new ConflictException(
            'Resource or doctor assignment changed. Refresh and retry',
          );
        }
      }
      throw error;
    }
  }
  async findOne(id: string) {
    const resource = await this.prisma.resource.findUnique({
      where: {
        id,
      },
      include: doctorAvatar,
    });
    if (!resource) {
      throw new NotFoundException('Resource not found');
    }
    return withAvatar(resource);
  }

  async update(id: string, dto: UpdateResourceDto) {
    if (!Object.values(dto).some((value) => value !== undefined)) {
      throw new BadRequestException('At least one field must be provided');
    }
    try {
      const result = await this.prisma.$transaction(
        async (tx) => {
          const resource = await tx.resource.findUnique({
            where: { id },
            include: doctorAvatar,
          });
          if (!resource) {
            throw new NotFoundException('Resource not found');
          }
          if (dto.clinicId !== undefined) {
            throw new BadRequestException('Resource clinic cannot be changed');
          }

          if (dto.type === null) {
            throw new BadRequestException('Resource type cannot be null');
          }
          const nextType = dto.type === undefined ? resource.type : dto.type;

          const nextUserId =
            dto.userId === undefined ? resource.userId : dto.userId;

          await this.validateDoctorUser(
            tx,
            resource.clinicId,
            nextType,
            nextUserId,
          );

          const changed = Object.entries(dto).some(
            ([key, value]) =>
              value !== undefined &&
              resource[key as keyof typeof resource] !== value,
          );
          if (!changed) return resource;
          return tx.resource.update({
            where: { id },
            data: dto,
            include: doctorAvatar,
          });
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      );

      return withAvatar(result);
    } catch (error) {
      if (error instanceof Prisma.PrismaClientKnownRequestError) {
        if (error.code === 'P2002') {
          throw new ConflictException(
            'Doctor account is already linked to a resource',
          );
        }
        if (error.code === 'P2034' || error.code === 'P2003') {
          throw new ConflictException(
            'Resource or doctor assignment changed. Refresh and retry',
          );
        }
      }
      throw error;
    }
  }

  async remove(id: string) {
    return this.update(id, { status: 'RETIRED' });
  }

  private async validateDoctorUser(
    tx: Prisma.TransactionClient,
    clinicId: string,
    type: ResourceType,
    userId: string | null | undefined,
  ) {
    if (userId === undefined || userId === null) {
      return;
    }
    if (type !== ResourceType.DOCTOR) {
      throw new BadRequestException(
        'Only DOCTOR resources can have a linked user',
      );
    }
    const user = await tx.user.findUnique({
      where: { id: userId },
      select: { id: true },
    });
    if (!user) {
      throw new NotFoundException('User not found');
    }

    const member = await tx.clinicMember.findUnique({
      where: {
        clinicId_userId: { clinicId, userId },
      },
      select: { staffRole: true },
    });

    if (!member || member.staffRole !== 'DOCTOR') {
      throw new BadRequestException(
        'User must be a DOCTOR member of this clinic',
      );
    }
  }

  async findDoctorResourceByUserId(userId: string) {
    const resource = await this.prisma.resource.findFirst({
      where: {
        userId,
        type: ResourceType.DOCTOR,
        clinicId: 'clinic-main',
        clinic: {
          members: {
            some: {
              userId,
              staffRole: 'DOCTOR',
            },
          },
        },
      },
      select: {
        id: true,
        clinicId: true,
        userId: true,
        name: true,
        type: true,
        status: true,
        avgServiceMin: true,
        ...doctorAvatar,
      },
    });

    if (!resource) {
      throw new NotFoundException(
        'No doctor resource is assigned to this account',
      );
    }
    return withAvatar(resource);
  }

  async findMySchedule(userid: string) {
    const resource = await this.findDoctorResourceByUserId(userid);

    return this.prisma.schedule.findMany({
      where: { resourceId: resource.id },
      orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
    });
  }
}
