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
}
