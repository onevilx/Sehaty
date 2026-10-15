import {
  Injectable,
  NotFoundException,
  ConflictException,
  BadRequestException,
} from '@nestjs/common';
import { DateTime } from 'luxon';
import { GenerateSlotsDto } from './dto/generate-slots.dto';
import {
  calculateWeeklySlots,
  getWeekRange,
  CalculatedSlot,
} from './slot-calculator';
import { PrismaService } from '../prisma/prisma.service';
import { ResourceStatus, Prisma, SlotStatus } from '@prisma/client';

interface StoredSlot extends CalculatedSlot {
  id: string;
  status: SlotStatus;
  _count: {
    bookings: number;
  };
}
@Injectable()
export class SlotGenerationService {
  constructor(private readonly prisma: PrismaService) {}

  async generate(resourceId: string, dto: GenerateSlotsDto) {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await this.generateOnce(resourceId, dto);
      } catch (error) {
        const isTransactionConflict =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          error.code === 'P2034';
        if (!isTransactionConflict) {
          throw error;
        }

        if (attempt === maxAttempts) {
          throw new ConflictException(
            'Slot generation conflicted with another operation. Please retry',
          );
        }
      }
    }
    throw new ConflictException('Slot generation could not complete');
  }

  private async generateOnce(resourceId: string, dto: GenerateSlotsDto) {
    return this.prisma.$transaction(
      async (tx) => {
        const prepared = await this.prepareGeneration(tx, resourceId, dto);

        const week = await this.loadWeekSlots(
          tx,
          resourceId,
          dto.weekStart,
          prepared.resource.clinic.timezone,
        );

        const storedClassification = this.classifyStoredSlots(
          week.slots,
          prepared.slots,
          prepared.now,
          week.weekStartUtc,
          week.weekEndUtc,
        );
        let deleted = 0;

        if (storedClassification.removableIds.length > 0) {
          const deletionNow = new Date();

          const result = await tx.slot.deleteMany({
            where: {
              id: {
                in: storedClassification.removableIds,
              },
              resourceId,
              status: SlotStatus.AVAILABLE,
              startAt: {
                gt: deletionNow,
                gte: week.weekStartUtc,
              },
              endAt: {
                lte: week.weekEndUtc,
              },
              bookings: {
                none: {},
              },
            },
          });

          if (result.count !== storedClassification.removableIds.length) {
            throw new ConflictException(
              'Slots changed during generation. Please retry',
            );
          }
          deleted = result.count;
        }

        const remainingWeek = await this.loadWeekSlots(
          tx,
          resourceId,
          dto.weekStart,
          prepared.resource.clinic.timezone,
        );

        const classification = this.classifyCandidates(
          prepared.slots,
          remainingWeek.slots,
        );

        let created = 0;

        if (classification.missing.length > 0) {
          const result = await tx.slot.createMany({
            data: classification.missing.map((slot) => ({
              resourceId,
              startAt: slot.startAt,
              endAt: slot.endAt,
            })),
          });

          created = result.count;
        }

        return {
          resourceId,
          weekStart: prepared.range.from,
          weekEnd: prepared.range.to,
          timezone: prepared.resource.clinic.timezone,
          created,
          deleted,
          kept: storedClassification.kept,
          protected: storedClassification.protectedCount,
          existing: classification.existing,
          conflicts: classification.conflicts,
        };
      },
      {
        isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
      },
    );
  }
  private async prepareGeneration(
    tx: Prisma.TransactionClient,
    resourceId: string,
    dto: GenerateSlotsDto,
  ) {
    const range = getWeekRange(dto.weekStart);

    const resource = await this.loadGenerationResource(tx, resourceId);

    const now = new Date();

    const slots = calculateWeeklySlots(
      dto.weekStart,
      resource.schedules,
      resource.avgServiceMin,
      resource.clinic.timezone,
      now,
    );

    return {
      resource,
      range,
      slots,
      now,
    };
  }

  private async loadGenerationResource(
    tx: Prisma.TransactionClient,
    resourceId: string,
  ) {
    const resource = await tx.resource.findUnique({
      where: {
        id: resourceId,
      },
      select: {
        id: true,
        status: true,
        avgServiceMin: true,
        clinic: {
          select: {
            timezone: true,
          },
        },
        schedules: {
          select: {
            dayOfWeek: true,
            startTime: true,
            endTime: true,
          },
          orderBy: [{ dayOfWeek: 'asc' }, { startTime: 'asc' }],
        },
      },
    });

    if (!resource) {
      throw new NotFoundException('Resource not found');
    }
    if (resource.status !== ResourceStatus.ONLINE) {
      throw new ConflictException(
        'Slots can only be generated for ONLINE resources',
      );
    }
    return resource;
  }

  private async loadWeekSlots(
    tx: Prisma.TransactionClient,
    resourceId: string,
    weekStart: string,
    timezone: string,
  ) {
    const range = getWeekRange(weekStart);
    const localStart = DateTime.fromISO(range.from, {
      zone: timezone,
    }).startOf('day');

    if (!localStart.isValid) {
      throw new BadRequestException('Invalid clinic timezone or week');
    }

    const weekStartUtc = localStart.toUTC().toJSDate();

    const weekEndUtc = localStart.plus({ days: 7 }).toUTC().toJSDate();

    const slots = await tx.slot.findMany({
      where: {
        resourceId,
        startAt: {
          lt: weekEndUtc,
        },
        endAt: {
          gt: weekStartUtc,
        },
      },
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
        _count: {
          select: {
            bookings: true,
          },
        },
      },
      orderBy: {
        startAt: 'asc',
      },
    });

    return {
      slots,
      weekStartUtc,
      weekEndUtc,
    };
  }

  private async loadOverlappingSlots(
    tx: Prisma.TransactionClient,
    resourceId: string,
    candidates: CalculatedSlot[],
  ) {
    if (candidates.length === 0) {
      return [];
    }

    const firstStart = candidates[0].startAt;
    const lastEnd = candidates[candidates.length - 1].endAt;

    return tx.slot.findMany({
      where: {
        resourceId,
        startAt: {
          lt: lastEnd,
        },
        endAt: {
          gt: firstStart,
        },
      },
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
      },
      orderBy: {
        startAt: 'asc',
      },
    });
  }

  private hasExactMatch(
    slot: CalculatedSlot,
    otherSlots: CalculatedSlot[],
  ): boolean {
    return otherSlots.some(
      (other) =>
        other.startAt.getTime() === slot.startAt.getTime() &&
        other.endAt.getTime() === slot.endAt.getTime(),
    );
  }

  private mustProtectSlot(
    slot: StoredSlot,
    now: Date,
    weekStartUtc: Date,
    weekEndUtc: Date,
  ): boolean {
    return (
      slot.startAt.getTime() <= now.getTime() ||
      slot.status !== SlotStatus.AVAILABLE ||
      slot._count.bookings > 0 ||
      slot.startAt.getTime() < weekStartUtc.getTime() ||
      slot.endAt.getTime() > weekEndUtc.getTime()
    );
  }

  private classifyStoredSlots(
    storedSlots: StoredSlot[],
    desiredSlots: CalculatedSlot[],
    now: Date,
    weekStartUtc: Date,
    weekEndUtc: Date,
  ) {
    const retainedSlots: StoredSlot[] = [];
    const removableIds: string[] = [];
    let kept = 0;
    let protectedCount = 0;

    for (const slot of storedSlots) {
      if (this.mustProtectSlot(slot, now, weekStartUtc, weekEndUtc)) {
        retainedSlots.push(slot);
        protectedCount++;
        continue;
      }

      if (this.hasExactMatch(slot, desiredSlots)) {
        retainedSlots.push(slot);
        kept++;
        continue;
      }
      removableIds.push(slot.id);
    }
    return {
      retainedSlots,
      removableIds,
      kept,
      protectedCount,
    };
  }

  private hasOverlap(
    slot: CalculatedSlot,
    otherSlots: CalculatedSlot[],
  ): boolean {
    return otherSlots.some(
      (other) =>
        other.startAt.getTime() < slot.endAt.getTime() &&
        other.endAt.getTime() > slot.startAt.getTime(),
    );
  }

  private classifyCandidates(
    candidates: CalculatedSlot[],
    existingSlots: CalculatedSlot[],
  ) {
    const missing: CalculatedSlot[] = [];
    let existing = 0;
    let conflicts = 0;

    for (const candidate of candidates) {
      if (this.hasExactMatch(candidate, existingSlots)) {
        existing++;
        continue;
      }

      if (this.hasExactMatch(candidate, missing)) {
        continue;
      }

      if (
        this.hasOverlap(candidate, existingSlots) ||
        this.hasOverlap(candidate, missing)
      ) {
        conflicts++;
        continue;
      }

      missing.push(candidate);
    }

    return {
      missing,
      existing,
      conflicts,
    };
  }
}
