import {
  Injectable,
  NotFoundException,
  BadRequestException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { CreateResourceDto } from './dto/create-resource.dto';
import { UpdateResourceDto } from './dto/update-resource.dto';
import { DateTime } from 'luxon';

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
      }),
      this.prisma.resource.count({ where }),
    ]);
    return { items, total, page: filters.page, pageSize: filters.pageSize };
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
  async create(createResourceDto: CreateResourceDto) {
    const clinic = await this.prisma.clinic.findUnique({
      where: {
        id: createResourceDto.clinicId,
      },
      select: {
        id: true,
      },
    });

    if (!clinic) {
      throw new NotFoundException('Clinic not found');
    }
    return this.prisma.resource.create({
      data: createResourceDto,
    });
  }
  async findOne(id: string) {
    const resource = await this.prisma.resource.findUnique({
      where: {
        id,
      },
    });
    if (!resource) {
      throw new NotFoundException('Resource not found');
    }
    return resource;
  }

  async update(id: string, updateResourceDto: UpdateResourceDto) {
    await this.findOne(id);

    if (updateResourceDto.clinicId !== undefined) {
      throw new BadRequestException('Resource clinic cannot be changed');
    }
    return this.prisma.resource.update({
      where: {
        id,
      },
      data: updateResourceDto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    return this.prisma.resource.update({
      where: {
        id,
      },
      data: {
        status: 'RETIRED',
      },
    });
  }
}
