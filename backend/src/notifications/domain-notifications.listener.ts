import { Injectable } from '@nestjs/common';
import { OnEvent } from '@nestjs/event-emitter';
import { PrismaService } from '../prisma/prisma.service';
import { NotificationsService } from './notifications.service';

/** Owners emit only after a committed, meaningful change, retaining event_id on retries. */
export interface UserChangeEvent {
  event_id: string;
  actor_id: string;
  user_id: string;
  changed: boolean;
}
export interface MembershipChangeEvent extends UserChangeEvent {
  clinic_id: string;
  action: 'created' | 'updated' | 'deleted';
}
export interface ResourceChangeEvent {
  event_id: string;
  actor_id: string;
  resource_id: string;
  // Owner supplies its committed previous link when a resource is reassigned.
  previous_doctor_user_id?: string;
  changed: boolean;
  action: 'created' | 'updated' | 'deleted';
}

@Injectable()
export class DomainNotificationsListener {
  constructor(
    private readonly prisma: PrismaService,
    private readonly notifications: NotificationsService,
  ) {}

  private valid(event: {
    event_id?: string;
    actor_id?: string;
    changed?: boolean;
  }) {
    return (
      event?.changed === true &&
      typeof event.event_id === 'string' &&
      !!event.event_id &&
      typeof event.actor_id === 'string' &&
      !!event.actor_id
    );
  }

  @OnEvent('user.roles.changed', { suppressErrors: false })
  async roles(event: UserChangeEvent) {
    if (!this.valid(event) || typeof event.user_id !== 'string') return;
    await this.affectedUser(event, 'userRoles', 'updated');
  }

  @OnEvent('clinic.membership.changed')
  async membership(event: MembershipChangeEvent) {
    if (
      !this.valid(event) ||
      typeof event.user_id !== 'string' ||
      !event.clinic_id ||
      !['created', 'updated', 'deleted'].includes(event.action)
    )
      return;
    // Removed members must still receive their own access-change notice.
    await this.affectedUser(event, 'membership', event.action);
  }

  private async affectedUser(
    event: UserChangeEvent,
    entity: string,
    action: string,
  ) {
    // The HTTP interceptor already confirms the actor's own committed action.
    if (event.user_id === event.actor_id) return;
    const user = await this.prisma.user.findUnique({
      where: { id: event.user_id },
      select: { id: true },
    });
    if (user)
      await this.notifications.create(
        user.id,
        'action.completed',
        { entity, action },
        `${entity}:${event.event_id}`,
      );
  }

  @OnEvent('resource.changed')
  async resource(event: ResourceChangeEvent) {
    await this.resourceRecipients(event, 'resource');
  }

  @OnEvent('schedule.changed')
  async schedule(event: ResourceChangeEvent) {
    await this.resourceRecipients(event, 'schedule');
  }

  private async resourceRecipients(event: ResourceChangeEvent, entity: string) {
    if (
      !this.valid(event) ||
      typeof event.resource_id !== 'string' ||
      !['created', 'updated', 'deleted'].includes(event.action)
    )
      return;
    const resource = await this.prisma.resource.findUnique({
      where: { id: event.resource_id },
      select: { clinicId: true, userId: true, type: true },
    });
    if (!resource) return;
    const doctorIds = [
      ...new Set([
        ...(resource.type === 'DOCTOR' && resource.userId
          ? [resource.userId]
          : []),
        ...(typeof event.previous_doctor_user_id === 'string'
          ? [event.previous_doctor_user_id]
          : []),
      ]),
    ];
    const recipients = await this.prisma.user.findMany({
      where: {
        id: { not: event.actor_id },
        OR: [
          {
            userRoles: { some: { role: { name: 'admin' } } },
            clinicMemberships: {
              some: { clinicId: resource.clinicId, staffRole: 'ADMIN' },
            },
          },
          {
            userRoles: { some: { role: { name: 'receptionist' } } },
            clinicMemberships: {
              some: { clinicId: resource.clinicId, staffRole: 'RECEPTIONIST' },
            },
          },
          ...(doctorIds.length
            ? [
                {
                  id: { in: doctorIds },
                  userRoles: { some: { role: { name: 'doctor' } } },
                  clinicMemberships: {
                    some: {
                      clinicId: resource.clinicId,
                      staffRole: 'DOCTOR' as const,
                    },
                  },
                },
              ]
            : []),
        ],
      },
      select: { id: true },
    });
    await Promise.all(
      [...new Set(recipients.map(({ id }) => id))].map((id) =>
        this.notifications.create(
          id,
          'action.completed',
          { entity, action: event.action },
          `${entity}:${event.event_id}`,
        ),
      ),
    );
  }
}
