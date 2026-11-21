import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { mergeMap, Observable } from 'rxjs';
import type { Request } from 'express';
import { NotificationsService } from './notifications.service';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';

/** Explicit HTTP coverage; existing clinical events keep their recipient-specific notifications. */
export const mutationNotifications: Record<
  string,
  [entity: string, action: string]
> = {
  'POST /auth/register': ['account', 'created'],
  'POST /resources': ['resource', 'created'],
  'PATCH /resources/:id': ['resource', 'updated'],
  'DELETE /resources/:id': ['resource', 'deleted'],
  'POST /resources/:resourceId/slots/generate': ['slots', 'created'],
  'POST /schedules': ['schedule', 'created'],
  'PATCH /schedules/:id': ['schedule', 'updated'],
  'DELETE /schedules/:id': ['schedule', 'deleted'],
  'PATCH /clinic': ['clinic', 'updated'],
  'POST /clinic/members': ['membership', 'created'],
  'PATCH /clinic/members/:id': ['membership', 'updated'],
  'DELETE /clinic/members/:id': ['membership', 'deleted'],
  'PATCH /admin/users/:id/roles': ['userRoles', 'updated'],
  'PATCH /admin/roles/:id/permissions': ['permissions', 'updated'],
  'PATCH /users/me': ['profile', 'updated'],
  'POST /users/me/avatar': ['avatar', 'updated'],
  'DELETE /users/me/avatar': ['avatar', 'deleted'],
  'POST /booking': ['booking', 'created'],
  'POST /booking/from-hold': ['booking', 'created'],
  'PATCH /booking/:id': ['booking', 'updated'],
  'POST /booking/:id/hold': ['booking', 'updated'],
  'POST /booking/:id/cancel': ['booking', 'cancelled'],
  'POST /booking/:id/submit': ['booking', 'updated'],
  'POST /booking/:id/actions': ['booking', 'updated'],
  'POST /reviews/:id/action': ['booking', 'updated'],
  'POST /reviews/:id/queue': ['queue', 'created'],
  'POST /queue/:entryId/call': ['queue', 'updated'],
  'POST /queue/:entryId/start': ['queue', 'updated'],
  'POST /queue/:entryId/complete': ['queue', 'updated'],
  'POST /booking/:id/documents': ['document', 'created'],
  'DELETE /booking/:id/documents/:docId': ['document', 'deleted'],
  'PUT /booking/:id/documents/:docId/replacement': ['document', 'updated'],
  'POST /booking/:id/staff/documents/:docId/review': ['document', 'updated'],
  'PUT /doctor/consultations/:bookingId': ['consultation', 'updated'],
  'POST /doctor/consultations/:bookingId/finalize': ['consultation', 'updated'],
  'POST /auth/2fa/enable/verify': ['security', 'updated'],
  'POST /auth/2fa/disable/verify': ['security', 'updated'],
  'POST /slots/:id/hold': ['slotHold', 'created'],
  'POST /slots/:id/release': ['slotHold', 'deleted'],
  'POST /slots/:id/book': ['slot', 'updated'],
};

@Injectable()
export class MutationNotificationsInterceptor implements NestInterceptor {
  private readonly logger = new Logger(MutationNotificationsInterceptor.name);
  constructor(
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: JwtPayload }>();
    const route = String(request.route?.path ?? '').replace(/\/$/, '');
    const policy = mutationNotifications[`${request.method} ${route}`];
    return next.handle().pipe(
      mergeMap(async (result: unknown) => {
        // Runs after the controller promise / transaction resolves; failures never reach here.
        if (
          request.user &&
          ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
          !route.startsWith('/notifications') &&
          !route.startsWith('/auth/')
        ) {
          this.events.emit('platform.mutation');
        }
        // Registration's recipient comes from the successful server response, never submitted email/ID.
        const registeredUser =
          route === '/auth/register' && result && typeof result === 'object'
            ? (result as { user?: { id?: unknown } }).user?.id
            : undefined;
        const recipient =
          request.user?.sub ??
          (typeof registeredUser === 'string' ? registeredUser : undefined);
        if (policy && recipient) {
          try {
            await this.notifications.create(recipient, 'action.completed', {
              entity: policy[0],
              action: policy[1],
            });
          } catch {
            // The domain write has committed: do not return a misleading failure/retry.
            this.logger.error(
              'Committed action notification could not be delivered',
            );
          }
        }
        return result;
      }),
    );
  }
}
