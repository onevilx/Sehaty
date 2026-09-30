import {
  Injectable,
  NotFoundException,
  BadRequestException,
  ConflictException,
} from '@nestjs/common';
import { CreateScheduleDto } from './dto/create-schedule.dto';
import { UpdateScheduleDto } from './dto/update-schedule.dto';
import { FindSchedulesQueryDto } from './dto/find-schedules-query.dto';
import { PrismaService } from '../prisma/prisma.service';
import { Prisma } from '@prisma/client';
@Injectable()
export class SchedulesService {
  constructor(private readonly prisma: PrismaService) {}

  private ensureValidTimeRange(startTime: string, endTime: string) {
    if (startTime >= endTime) {
      throw new BadRequestException('startTime must be earlier than endTime');
    }
  }

  private async findOverlappingSchedule(
    resourceId: string,
    dayOfWeek: number,
    startTime: string,
    endTime: string,
    excludeScheduleId?: string,
  ) {
    const where: Prisma.ScheduleWhereInput = {
      resourceId,
      dayOfWeek,
      startTime: {
        lt: endTime,
      },
      endTime: {
        gt: startTime,
      },
    };
    if (excludeScheduleId) {
      where.id = {
        not: excludeScheduleId,
      };
    }
    return this.prisma.schedule.findFirst({
      where,
    });
  }

  async create(createScheduleDto: CreateScheduleDto) {
    await this.ensureResourceExists(createScheduleDto.resourceId);

    this.ensureValidTimeRange(
      createScheduleDto.startTime,
      createScheduleDto.endTime,
    );

    const overlappingSchedule = await this.findOverlappingSchedule(
      createScheduleDto.resourceId,
      createScheduleDto.dayOfWeek,
      createScheduleDto.startTime,
      createScheduleDto.endTime,
    );

    if (overlappingSchedule) {
      throw new ConflictException('Schedule overlaps an existing schedule');
    }
    return this.prisma.schedule.create({
      data: createScheduleDto,
    });
  }

  private async ensureResourceExists(resourceId: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: { id: true },
    });
    if (!resource) {
      throw new NotFoundException('Resource not found');
    }
  }

  async findAll(query: FindSchedulesQueryDto = {}) {
    if (query.resourceId) {
      await this.ensureResourceExists(query.resourceId);
    }

    return this.prisma.schedule.findMany({
      where: {
        resourceId: query.resourceId,
        dayOfWeek: query.dayOfWeek,
      },
      orderBy: [
        { resourceId: 'asc' },
        { dayOfWeek: 'asc' },
        { startTime: 'asc' },
      ],
    });
  }

  async findOne(id: string) {
    const schedule = await this.prisma.schedule.findUnique({
      where: { id },
    });
    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }
    return schedule;
  }

  async update(id: string, updateScheduleDto: UpdateScheduleDto) {
    if (Object.keys(updateScheduleDto).length === 0) {
      throw new BadRequestException('At least one field must be provided');
    }
    const existingSchedule = await this.findOne(id);

    const dayOfWeek = updateScheduleDto.dayOfWeek ?? existingSchedule.dayOfWeek;
    const startTime = updateScheduleDto.startTime ?? existingSchedule.startTime;
    const endTime = updateScheduleDto.endTime ?? existingSchedule.endTime;

    this.ensureValidTimeRange(startTime, endTime);

    const overlappingSchedule = await this.findOverlappingSchedule(
      existingSchedule.resourceId,
      dayOfWeek,
      startTime,
      endTime,
      id,
    );

    if (overlappingSchedule) {
      throw new ConflictException('Schedule overlaps an existing schedule');
    }
    return this.prisma.schedule.update({
      where: { id },
      data: updateScheduleDto,
    });
  }

  async remove(id: string) {
    await this.findOne(id);

    return this.prisma.schedule.delete({
      where: { id },
    });
  }
}
