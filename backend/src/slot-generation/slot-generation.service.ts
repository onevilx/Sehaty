import {
  Injectable,
  NotFoundException,
  ConflictException,
} from '@nestjs/common';
import { GenerateSlotsDto } from './dto/generate-slots.dto';
import {
  calculateWeeklySlots,
  getWeekRange,
  CalculatedSlot,
} from './slot-calculator';
import { PrismaService } from '../prisma/prisma.service';
import { ResourceStatus } from '@prisma/client';

@Injectable()
export class SlotGenerationService {
  constructor(private readonly prisma: PrismaService) {}

  private async loadGenerationResource(resourceId: string) {
    const resource = await this.prisma.resource.findUnique({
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

  private async prepareGeneration(resourceId: string, dto: GenerateSlotsDto) {
    const range = getWeekRange(dto.weekStart);

    const resource = await this.loadGenerationResource(resourceId);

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
    };
  }

  private async loadOverlappingSlots(
    resourceId: string,
    candidates: CalculatedSlot[],
  ) {
    if (candidates.length === 0) {
      return [];
    }

    const firstStart = candidates[0].startAt;
    const lastEnd = candidates[candidates.length - 1].endAt;

    return this.prisma.slot.findMany({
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

  private classifyCandidates(
    candidates: CalculatedSlot[],
    existingSlots: CalculatedSlot[],
  ) {
    const missing: CalculatedSlot[] = [];
    let existing = 0;
    let conflicts = 0;

    for (const candidate of candidates) {
      const start = candidate.startAt.getTime();
      const end = candidate.endAt.getTime();

      const exactMatch = existingSlots.some(
        (slot) =>
          slot.startAt.getTime() === start && slot.endAt.getTime() === end,
      );

      if (exactMatch) {
        existing++;
        continue;
      }

      const overlaps = existingSlots.some(
        (slot) => slot.startAt.getTime() < end && slot.endAt.getTime() > start,
      );

      if (overlaps) {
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
