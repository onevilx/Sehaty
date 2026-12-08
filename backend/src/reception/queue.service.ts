import {
  ConflictException,
  ForbiddenException,
  Injectable,
  Logger,
  InternalServerErrorException,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { BookingLifecycleService } from '../booking/booking-lifecycle.service';
import { BookingAccessService } from '../booking/booking-access.service';
import { lockBooking } from '../booking/booking-lock';
import { AppGateway } from '../gateway/app.gateway';
import { Prisma } from '@prisma/client';
import { EventEmitter2 } from '@nestjs/event-emitter';

export interface QueueActor {
  userId: string;
  roles: string[];
}

@Injectable()
export class QueueService {
  private readonly logger = new Logger(QueueService.name);
  constructor(
    private readonly prisma: PrismaService,
    private readonly lifecycle: BookingLifecycleService,
    private readonly appGateway: AppGateway,
    private readonly eventEmitter: EventEmitter2,
    private readonly access: BookingAccessService,
  ) {}

  private async emitNotificationAfterCommit(
    name: string,
    payload: { user_id: string; booking_id: string },
  ) {
    try {
      await this.eventEmitter.emitAsync(name, payload);
    } catch {
      this.logger.error(
        `Queue committed but notification failed: ${name}, ${payload.booking_id}`,
      );
    }
  }

  private async assertResourceAccess(
    actor: QueueActor,
    resourceId: string,
    allowReceptionist: boolean,
  ) {
    const scope = await this.access.getResourceScope(
      this.prisma,
      resourceId,
      actor,
    );
    if (
      !scope.doctor &&
      !(scope.reception && (allowReceptionist || actor.roles.includes('admin')))
    ) {
      throw new ForbiddenException(
        'You do not have permission to access this resource queue',
      );
    }
  }

  private async runSerializableTransaction<T>(
    operation: () => Promise<T>,
  ): Promise<T> {
    const maxAttempts = 3;

    for (let attempt = 1; attempt <= maxAttempts; attempt++) {
      try {
        return await operation();
      } catch (error) {
        const isRetryableConflict =
          error instanceof Prisma.PrismaClientKnownRequestError &&
          (error.code === 'P2034' ||

            (error.code === 'P2010' && error.meta?.code === '40001'));

        if (!isRetryableConflict) throw error;
        if (attempt === maxAttempts) {
          throw new ConflictException(
            'Queue changed concurrently; refresh before retrying',
          );
        }
      }
    }

    throw new InternalServerErrorException(
      'Queue transaction could not be completed',
    );
  }

  private async emitActivePatientQueueStatuses(resourceId: string) {
    try {
      const activeEntries = await this.prisma.queueEntry.findMany({
        where: {
          resourceId,
          status: {
            in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
          },
        },
        select: {
          bookingId: true,
        },
      });

      await Promise.all(
        activeEntries.map((entry) =>
          this.emitPatientQueueStatus(entry.bookingId),
        ),
      );
    } catch (error) {
      console.error(
        `Failed to emit active patient queue statuses for resource ${resourceId}:`,
        error,
      );
    }
  }
  private async emitPatientQueueStatus(bookingId: string) {
    try {
      const booking = await this.prisma.booking.findUnique({
        where: { id: bookingId },
        select: {
          id: true,
          patientId: true,
        },
      });

      if (!booking) {
        return;
      }

      const queueStatus = await this.getPatientQueueStatus(
        booking.patientId,
        booking.id,
      );

      await this.appGateway.emitToUser(
        booking.patientId,
        'queue-status-updated',
        queueStatus,
      );
    } catch (error) {
      console.error(
        `Failed to emit queue status for booking ${bookingId}:`,
        error,
      );
    }
  }

  async enqueueBooking(bookingId: string, actor: QueueActor) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        status: true,
        patientId: true,
        resourceId: true,
      },
    });

    if (!booking) {
      throw new NotFoundException(`Booking with id ${bookingId} not found`);
    }

    const scope = await this.access.getForStaff(this.prisma, bookingId, actor);
    if (!scope.reception)
      throw new ForbiddenException('Reception access is required for check-in');

    const resource = await this.prisma.resource.findUnique({
      where: { id: booking.resourceId },
      select: {
        id: true,
        status: true,
        avgServiceMin: true,
      },
    });

    if (!resource) {
      throw new NotFoundException(
        `Resource with id ${booking.resourceId} not found`,
      );
    }

    if (booking.status === 'IN_QUEUE') {
      const existingQueueEntry = await this.prisma.queueEntry.findFirst({
        where: {
          bookingId,
          status: {
            in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
          },
        },
        select: {
          id: true,
          bookingId: true,
          resourceId: true,
          position: true,
          status: true,
          enqueuedAt: true,
        },
      });

      if (!existingQueueEntry) {
        throw new ConflictException(
          'Booking is marked as queued but has no active queue entry',
        );
      }

      const snapshot = await this.buildQueueSnapshot(resource.id);

      const queueStatus = snapshot.entries.find(
        (entry) => entry.id === existingQueueEntry.id,
      );

      if (!queueStatus) {
        throw new ConflictException(
          'Active queue entry was not found in the queue snapshot',
        );
      }

      return {
        queueEntry: existingQueueEntry,
        currentRank: queueStatus.currentRank,
        peopleAhead: queueStatus.peopleAhead,
        estimatedMinutes: queueStatus.estimatedMinutes,
      };
    }

    if (booking.status !== 'APPROVED') {
      throw new ConflictException(
        `Booking with id ${bookingId} is not approved and cannot be enqueued`,
      );
    }

    if (resource.status !== 'ONLINE') {
      throw new ConflictException(
        `Resource with id ${booking.resourceId} is not online and cannot accept bookings`,
      );
    }

    const transactionResult = await this.runSerializableTransaction(() =>
      this.prisma.$transaction(
        async (tx) => {
          await lockBooking(tx, bookingId);
          const currentBooking = await tx.booking.findUnique({
            where: {
              id: booking.id,
            },
            select: {
              id: true,
              status: true,
              resourceId: true,
            },
          });

          if (!currentBooking) {
            throw new NotFoundException(
              `Booking with id ${booking.id} not found`,
            );
          }

          if (currentBooking.status === 'IN_QUEUE') {
            const existingQueueEntry = await tx.queueEntry.findFirst({
              where: {
                bookingId: currentBooking.id,
                status: {
                  in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
                },
              },
              select: {
                id: true,
                bookingId: true,
                resourceId: true,
                position: true,
                status: true,
                enqueuedAt: true,
              },
            });

            if (!existingQueueEntry) {
              throw new ConflictException(
                'Booking is marked as queued but has no active queue entry',
              );
            }

            return {
              queueEntry: existingQueueEntry,
              created: false,
              events: [],
            };
          }

          if (currentBooking.status !== 'APPROVED') {
            throw new ConflictException(
              `Booking with id ${currentBooking.id} is not approved and cannot be enqueued`,
            );
          }

          const positionResult = await tx.queueEntry.aggregate({
            where: {
              resourceId: currentBooking.resourceId,
            },
            _max: {
              position: true,
            },
          });
          const nextPosition = (positionResult._max.position ?? 0) + 1;

          const createdQueueEntry = await tx.queueEntry.create({
            data: {
              bookingId: currentBooking.id,
              resourceId: currentBooking.resourceId,
              position: nextPosition,
              status: 'WAITING',
            },
            select: {
              id: true,
              bookingId: true,
              resourceId: true,
              position: true,
              status: true,
              enqueuedAt: true,
            },
          });

          const transition = await this.lifecycle.transitionInTransaction(
            tx,
            currentBooking.id,
            'check_in',
            actor,
            'APPROVED',
          );
          return {
            queueEntry: createdQueueEntry,
            created: true,
            events: transition.events,
          };
        },
        {
          isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
        },
      ),
    );

    const { queueEntry, created } = transactionResult;
    await this.lifecycle.emitAfterCommit(transactionResult.events);
    if (created) {
      await this.emitNotificationAfterCommit('patient.checked_in', {
        user_id: booking.patientId,
        booking_id: queueEntry.bookingId,
      });
    }
    const snapshot = await this.buildQueueSnapshot(resource.id);

    const queueStatus = snapshot.entries.find(
      (entry) => entry.id === queueEntry.id,
    );

    if (!queueStatus) {
      throw new InternalServerErrorException(
        'Created queue entry was not found in the active queue',
      );
    }
    if (created) {
      this.appGateway.emitToRoom(
        `resource:${resource.id}`,
        'queue-updated',
        snapshot,
      );
      await this.emitPatientQueueStatus(queueEntry.bookingId);
    }

    return {
      queueEntry,
      currentRank: queueStatus.currentRank,
      peopleAhead: queueStatus.peopleAhead,
      estimatedMinutes: queueStatus.estimatedMinutes,
    };
  }

  async getQueueSnapshot(actor: QueueActor, resourceId: string) {
    await this.assertResourceAccess(actor, resourceId, true);
    return this.buildQueueSnapshot(resourceId);
  }

  private async buildQueueSnapshot(resourceId: string) {
    const resource = await this.prisma.resource.findUnique({
      where: { id: resourceId },
      select: {
        id: true,
        name: true,
        status: true,
        avgServiceMin: true,
      },
    });
    if (!resource) {
      throw new NotFoundException(`Resource with id ${resourceId} not found`);
    }

    const queueEntries = await this.prisma.queueEntry.findMany({
      where: {
        resourceId,
        status: {
          in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
        },
      },
      orderBy: {
        position: 'asc',
      },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });
    return {
      resource: {
        id: resource.id,
        name: resource.name,
        status: resource.status,
        avgServiceMin: resource.avgServiceMin,
      },
      entries: queueEntries.map((entry, index) => ({
        id: entry.id,
        bookingId: entry.bookingId,
        position: entry.position,
        currentRank: index + 1,
        peopleAhead: index,
        status: entry.status,
        enqueuedAt: entry.enqueuedAt,
        estimatedMinutes: index * resource.avgServiceMin,
      })),
    };
  }

  async callQueueEntry(actor: QueueActor, entryId: string) {
    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { id: entryId },
      select: {
        id: true,
        resourceId: true,
        status: true,
        booking: {
          select: {
            patientId: true,
          },
        },
      },
    });

    if (!queueEntry) {
      throw new NotFoundException(`Queue entry ${entryId} not found`);
    }

    await this.assertResourceAccess(actor, queueEntry.resourceId, false);

    if (queueEntry.status !== 'WAITING') {
      throw new ConflictException(
        `Queue entry ${entryId} is not waiting and cannot be called`,
      );
    }

    const updateResult = await this.prisma.queueEntry.updateMany({
      where: {
        id: entryId,
        status: 'WAITING',
      },
      data: {
        status: 'CALLED',
      },
    });

    if (updateResult.count === 0) {
      const existingQueueEntry = await this.prisma.queueEntry.findUnique({
        where: {
          id: entryId,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!existingQueueEntry) {
        throw new NotFoundException(`Queue entry ${entryId} not found`);
      }

      throw new ConflictException(
        `Queue entry ${entryId} is not waiting and cannot be called`,
      );
    }

    const updatedQueueEntry = await this.prisma.queueEntry.findUnique({
      where: {
        id: entryId,
      },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
      },
    });

    if (!updatedQueueEntry) {
      throw new InternalServerErrorException(
        'Called queue entry could not be loaded',
      );
    }

    await this.emitNotificationAfterCommit('patient.called', {
      user_id: queueEntry.booking.patientId,
      booking_id: updatedQueueEntry.bookingId,
    });

    const snapshot = await this.buildQueueSnapshot(
      updatedQueueEntry.resourceId,
    );

    this.appGateway.emitToRoom(
      `resource:${updatedQueueEntry.resourceId}`,
      'queue-updated',
      snapshot,
    );
    await this.emitPatientQueueStatus(updatedQueueEntry.bookingId);

    return updatedQueueEntry;
  }
  async startQueueEntry(actor: QueueActor, entryId: string) {
    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { id: entryId },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        status: true,
        position: true,
        enqueuedAt: true,
        booking: {
          select: {
            patientId: true,
          },
        },
      },
    });

    if (!queueEntry) {
      throw new NotFoundException(`Queue entry ${entryId} not found`);
    }

    await this.assertResourceAccess(actor, queueEntry.resourceId, false);

    if (queueEntry.status !== 'CALLED') {
      throw new ConflictException(
        `Queue entry ${entryId} must be CALLED before starting`,
      );
    }

    const transactionResult = await this.prisma.$transaction(async (tx) => {
      await lockBooking(tx, queueEntry.bookingId);
      const claimResult = await tx.queueEntry.updateMany({
        where: {
          id: queueEntry.id,
          status: 'CALLED',
        },
        data: {
          status: 'IN_PROGRESS',
        },
      });

      if (claimResult.count === 0) {
        const currentQueueEntry = await tx.queueEntry.findUnique({
          where: {
            id: queueEntry.id,
          },
          select: {
            id: true,
            status: true,
          },
        });

        if (!currentQueueEntry) {
          throw new NotFoundException(`Queue entry ${entryId} not found`);
        }

        throw new ConflictException(
          `Queue entry ${entryId} must be CALLED before starting`,
        );
      }

      const booking = await tx.booking.findUnique({
        where: { id: queueEntry.bookingId },
        select: {
          id: true,
          status: true,
        },
      });

      if (!booking) {
        throw new NotFoundException(
          `Booking ${queueEntry.bookingId} for this queue entry was not found`,
        );
      }

      if (booking.status !== 'IN_QUEUE') {
        throw new ConflictException(
          `Booking ${booking.id} must be IN_QUEUE before starting`,
        );
      }

      const transition = await this.lifecycle.transitionInTransaction(
        tx,
        booking.id,
        'start_consultation',
        actor,
        'IN_QUEUE',
      );

      const currentQueueEntry = await tx.queueEntry.findUnique({
        where: {
          id: queueEntry.id,
        },
        select: {
          id: true,
          bookingId: true,
          resourceId: true,
          position: true,
          status: true,
          enqueuedAt: true,
        },
      });

      if (!currentQueueEntry) {
        throw new InternalServerErrorException(
          'Started queue entry could not be loaded',
        );
      }

      return { queueEntry: currentQueueEntry, events: transition.events };
    });
    const updatedQueueEntry = transactionResult.queueEntry;
    await this.lifecycle.emitAfterCommit(transactionResult.events);

    await this.emitNotificationAfterCommit('consultation.started', {
      user_id: queueEntry.booking.patientId,
      booking_id: updatedQueueEntry.bookingId,
    });

    const snapshot = await this.buildQueueSnapshot(
      updatedQueueEntry.resourceId,
    );

    this.appGateway.emitToRoom(
      `resource:${updatedQueueEntry.resourceId}`,
      'queue-updated',
      snapshot,
    );

    await this.emitPatientQueueStatus(updatedQueueEntry.bookingId);
    return updatedQueueEntry;
  }

  async completeQueueEntry(actor: QueueActor, entryId: string) {
    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: { id: entryId },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        enqueuedAt: true,
        booking: {
          select: {
            patientId: true,
          },
        },
      },
    });

    if (!queueEntry) {
      throw new NotFoundException(`Queue entry ${entryId} not found`);
    }

    await this.assertResourceAccess(actor, queueEntry.resourceId, false);

    if (queueEntry.status !== 'IN_PROGRESS') {
      throw new ConflictException(
        `Queue entry ${entryId} must be IN_PROGRESS before completion`,
      );
    }

    const transactionResult = await this.prisma.$transaction(async (tx) => {
      await lockBooking(tx, queueEntry.bookingId);
      const claimResult = await tx.queueEntry.updateMany({
        where: {
          id: queueEntry.id,
          status: 'IN_PROGRESS',
        },
        data: {
          status: 'DONE',
        },
      });

      if (claimResult.count === 0) {
        const currentQueueEntry = await tx.queueEntry.findUnique({
          where: {
            id: queueEntry.id,
          },
          select: {
            id: true,
            status: true,
          },
        });

        if (!currentQueueEntry) {
          throw new NotFoundException(`Queue entry ${entryId} not found`);
        }

        throw new ConflictException(
          `Queue entry ${entryId} must be IN_PROGRESS before completion`,
        );
      }

      const booking = await tx.booking.findUnique({
        where: {
          id: queueEntry.bookingId,
        },
        select: {
          id: true,
          status: true,
        },
      });

      if (!booking) {
        throw new NotFoundException(
          `Booking ${queueEntry.bookingId} for this queue entry was not found`,
        );
      }

      if (booking.status !== 'IN_PROGRESS') {
        throw new ConflictException(
          `Booking ${booking.id} must be IN_PROGRESS before completion`,
        );
      }

      const transition = await this.lifecycle.transitionInTransaction(
        tx,
        booking.id,
        'complete',
        actor,
        'IN_PROGRESS',
      );

      const currentQueueEntry = await tx.queueEntry.findUnique({
        where: {
          id: queueEntry.id,
        },
        select: {
          id: true,
          bookingId: true,
          resourceId: true,
          position: true,
          status: true,
          enqueuedAt: true,
        },
      });

      if (!currentQueueEntry) {
        throw new InternalServerErrorException(
          'Completed queue entry could not be loaded',
        );
      }

      return { queueEntry: currentQueueEntry, events: transition.events };
    });
    const updatedQueueEntry = transactionResult.queueEntry;
    await this.lifecycle.emitAfterCommit(transactionResult.events);

    await this.emitNotificationAfterCommit('consultation.completed', {
      user_id: queueEntry.booking.patientId,
      booking_id: updatedQueueEntry.bookingId,
    });

    const snapshot = await this.buildQueueSnapshot(
      updatedQueueEntry.resourceId,
    );

    this.appGateway.emitToRoom(
      `resource:${updatedQueueEntry.resourceId}`,
      'queue-updated',
      snapshot,
    );

    await this.emitPatientQueueStatus(updatedQueueEntry.bookingId);

    await this.emitActivePatientQueueStatuses(updatedQueueEntry.resourceId);

    return updatedQueueEntry;
  }

  async getPatientQueueStatus(patientId: string, bookingId: string) {
    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
      select: {
        id: true,
        patientId: true,
      },
    });

    if (!booking || booking.patientId !== patientId) {
      throw new NotFoundException('Booking not found');
    }

    const queueEntry = await this.prisma.queueEntry.findUnique({
      where: {
        bookingId: booking.id,
      },
      select: {
        id: true,
        bookingId: true,
        resourceId: true,
        position: true,
        status: true,
        resource: {
          select: {
            avgServiceMin: true,
          },
        },
      },
    });

    if (!queueEntry) {
      return {
        bookingId: booking.id,
        status: 'NOT_CHECKED_IN',
        currentRank: null,
        peopleAhead: null,
        estimatedMinutes: null,
      };
    }

    if (queueEntry.status !== 'WAITING') {
      return {
        bookingId: booking.id,
        status: queueEntry.status,
        currentRank: null,
        peopleAhead: 0,
        estimatedMinutes: 0,
      };
    }

    const peopleAhead = await this.prisma.queueEntry.count({
      where: {
        resourceId: queueEntry.resourceId,
        position: {
          lt: queueEntry.position,
        },
        status: {
          in: ['WAITING', 'CALLED', 'IN_PROGRESS'],
        },
      },
    });

    return {
      bookingId: booking.id,
      status: queueEntry.status,
      currentRank: peopleAhead + 1,
      peopleAhead,
      estimatedMinutes: peopleAhead * queueEntry.resource.avgServiceMin,
    };
  }
}
