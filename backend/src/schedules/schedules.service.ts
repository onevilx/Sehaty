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

  private async runSerializableTransaction<T>(
    operation: (tx: Prisma.TransactionClient) => Promise<T>,
  ): Promise<T> {
    for (let attempt = 1; attempt <= 3; attempt++) {
      try {
        return await this.prisma.$transaction(operation, {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        });
      } catch (error) {
        const isTransactionConflict =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034';

        if (!isTransactionConflict) {
          throw error;
        }
        if (attempt === 3) {
          throw new ConflictException(
            'Schedule could not be saved because of a concurrent change',
          );
        }
      }
    }
    throw new ConflictException('Schedule transaction failed');
  }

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
    database: Prisma.TransactionClient | PrismaService = this.prisma,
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
    return database.schedule.findFirst({
      where,
    });
  }

  async create(createScheduleDto: CreateScheduleDto) {
    this.ensureValidTimeRange(
      createScheduleDto.startTime,
      createScheduleDto.endTime,
    );

    const schedule = await this.runSerializableTransaction(async (tx) => {
      await this.ensureResourceExists(createScheduleDto.resourceId, tx);
      const overlappingSchedule = await this.findOverlappingSchedule(
        createScheduleDto.resourceId,
        createScheduleDto.dayOfWeek,
        createScheduleDto.startTime,
        createScheduleDto.endTime,
        undefined,
        tx,
      );
      if (overlappingSchedule) {
        throw new ConflictException('Schedule overlaps an existing schedule');
      }
      return tx.schedule.create({
        data: createScheduleDto,
      });
    });

    return schedule;
  }

  private async ensureResourceExists(
    resourceId: string,
    database: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const resource = await database.resource.findUnique({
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

  async findOne(
    id: string,
    database: Prisma.TransactionClient | PrismaService = this.prisma,
  ) {
    const schedule = await database.schedule.findUnique({
      where: { id },
    });
    if (!schedule) {
      throw new NotFoundException('Schedule not found');
    }
    return schedule;
  }

  async update(id: string, updateScheduleDto: UpdateScheduleDto) {
    if (
      !Object.values(updateScheduleDto).some((value) => value !== undefined)
    ) {
      throw new BadRequestException('At least one field must be provided');
    }

    const result = await this.runSerializableTransaction(async (tx) => {
      const existingSchedule = await this.findOne(id, tx);

      const dayOfWeek =
        updateScheduleDto.dayOfWeek ?? existingSchedule.dayOfWeek;
      const startTime =
        updateScheduleDto.startTime ?? existingSchedule.startTime;
      const endTime = updateScheduleDto.endTime ?? existingSchedule.endTime;

      this.ensureValidTimeRange(startTime, endTime);

      const overlappingSchedule = await this.findOverlappingSchedule(
        existingSchedule.resourceId,
        dayOfWeek,
        startTime,
        endTime,
        id,
        tx,
      );

      if (overlappingSchedule) {
        throw new ConflictException('Schedule overlaps an existing schedule');
      }
      const changed = Object.entries(updateScheduleDto).some(
        ([key, value]) =>
          value !== undefined &&
          existingSchedule[key as keyof typeof existingSchedule] !== value,
      );
      if (!changed) return existingSchedule;
      const schedule = await tx.schedule.update({
        where: { id },
        data: updateScheduleDto,
      });
      return schedule;
    });

    return result;
  }

  async remove(id: string) {
    const result = await this.runSerializableTransaction(async (tx) => {
      await this.findOne(id, tx);
      const schedule = await tx.schedule.delete({ where: { id } });
      return schedule;
    });

    return result;
  }
}
