jest.mock('@nestjs/jwt', () => ({
  JwtService: class JwtService {},
}));

import { GUARDS_METADATA } from '@nestjs/common/constants';
import {
  PERMISSIONS_KEY,
  RequiredPermission,
} from '../auth/decorators/permissions.decorator';
import { PermissionsGuard } from '../auth/guards/permissions.guard';
import { PatientQueueController } from './patient-queue.controller';
import { QueueController } from './queue.controller';
import { ReceptionController } from './reception.controller';

function permissions(controller: object, method: string): RequiredPermission[] {
  return Reflect.getMetadata(
    PERMISSIONS_KEY,
    (controller as Record<string, unknown>)[method] as object,
  ) as RequiredPermission[];
}

describe('Reception HTTP permission metadata', () => {
  it.each([ReceptionController, QueueController, PatientQueueController])(
    'applies PermissionsGuard to %p',
    (controller) => {
      const guards = Reflect.getMetadata(GUARDS_METADATA, controller) as Array<
        new (...args: never[]) => unknown
      >;
      expect(guards).toContain(PermissionsGuard);
    },
  );

  it('requires review permissions for review reads and decisions', () => {
    expect(permissions(ReceptionController.prototype, 'reviewAction')).toEqual([
      { action: 'update', resource: 'review' },
    ]);
    expect(
      permissions(ReceptionController.prototype, 'getNextBookingForReview'),
    ).toEqual([{ action: 'read', resource: 'review' }]);
    expect(
      permissions(ReceptionController.prototype, 'getBookingById'),
    ).toEqual([{ action: 'read', resource: 'review' }]);
  });

  it('requires queue permissions for check-in and staff queue operations', () => {
    expect(
      permissions(ReceptionController.prototype, 'enqueueBooking'),
    ).toEqual([{ action: 'create', resource: 'queue' }]);
    expect(permissions(QueueController.prototype, 'getQueueSnapshot')).toEqual([
      { action: 'read', resource: 'queue' },
    ]);

    for (const method of [
      'callQueueEntry',
      'startQueueEntry',
      'completeQueueEntry',
    ]) {
      expect(permissions(QueueController.prototype, method)).toEqual([
        { action: 'update', resource: 'queue' },
      ]);
    }
  });

  it('requires queue read permission for a patient queue status', () => {
    expect(
      permissions(PatientQueueController.prototype, 'getPatientQueueStatus'),
    ).toEqual([{ action: 'read', resource: 'queue' }]);
  });
});
