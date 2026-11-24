import {
  CallHandler,
  ExecutionContext,
  Injectable,
  Logger,
  NestInterceptor,
} from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { defer, mergeMap, Observable } from 'rxjs';
import type { Request } from 'express';
import { NotificationsService } from './notifications.service';
import type { JwtPayload } from '../auth/interfaces/jwt-payload.interface';
import { MutationStateService } from './mutation-state.service';

// Circle writes already refresh their participants through private socket events.
export const circleMutationPaths = new Set([
  '/users/me/circle',
  '/users/me/circle/:id',
]);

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
  'PATCH /admin/users/:id': ['profile', 'updated'],
  'DELETE /admin/users/:id': ['account', 'deleted'],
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

// These transitions cannot return to their previous state. Persisted keys also
// collapse concurrent retries that both read the old state before either commits.
const oncePerTransition = new Set([
  '/booking/:id/cancel',
  '/booking/:id/submit',
  '/booking/:id/actions',
  '/reviews/:id/action',
  '/reviews/:id/queue',
  '/queue/:entryId/call',
  '/queue/:entryId/start',
  '/queue/:entryId/complete',
  '/doctor/consultations/:bookingId/finalize',
]);

@Injectable()
export class MutationNotificationsInterceptor implements NestInterceptor {
  private readonly logger = new Logger(MutationNotificationsInterceptor.name);
  constructor(
    private readonly notifications: NotificationsService,
    private readonly events: EventEmitter2,
    private readonly state: MutationStateService,
  ) {}

  intercept(context: ExecutionContext, next: CallHandler): Observable<unknown> {
    if (context.getType() !== 'http') return next.handle();
    const request = context
      .switchToHttp()
      .getRequest<Request & { user?: JwtPayload }>();
    const registeredRoute = request.route as { path?: unknown } | undefined;
    const route =
      typeof registeredRoute?.path === 'string'
        ? registeredRoute.path.replace(/\/$/, '')
        : '';
    const policy = mutationNotifications[`${request.method} ${route}`];
    let before: string | undefined;
    let comparisonFailed = false;
    return defer(async () => {
      if (policy) {
        try {
          before = await this.state.fingerprint(route, request);
        } catch {
          comparisonFailed = true;
          this.logger.error(
            'Mutation notification comparison could not be read',
          );
        }
      }
    }).pipe(
      mergeMap(() => next.handle()),
      mergeMap(async (result: unknown) => {
        // Runs after the controller promise / transaction resolves; failures never reach here.
        if (
          request.user &&
          ['POST', 'PUT', 'PATCH', 'DELETE'].includes(request.method) &&
          !circleMutationPaths.has(route) &&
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
        // The replacement event already acknowledges the patient and notifies reviewers.
        if (
          policy &&
          recipient &&
          !comparisonFailed &&
          route !== '/booking/:id/documents/:docId/replacement'
        ) {
          try {
            const after = await this.state.fingerprint(route, request);
            if (before !== undefined && before === after) return result;
            if (
              route.endsWith('/slots/generate') &&
              result &&
              typeof result === 'object' &&
              (result as { created?: number }).created === 0 &&
              (result as { deleted?: number }).deleted === 0
            )
              return result;
            const payload = {
              entity: policy[0],
              action: policy[1],
            };
            if (before !== undefined && oncePerTransition.has(route)) {
              const subject =
                request.params.entryId ??
                request.params.bookingId ??
                request.params.id;
              await this.notifications.create(
                recipient,
                'action.completed',
                payload,
                JSON.stringify([policy[0], subject, before, after]),
              );
            } else {
              await this.notifications.create(
                recipient,
                'action.completed',
                payload,
              );
            }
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
