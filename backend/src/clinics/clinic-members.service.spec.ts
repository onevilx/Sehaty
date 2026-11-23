import { StaffRole } from '@prisma/client';
import { CLINIC_MEMBER_ACCESS_CHANGED_EVENT } from './clinic-member.events';
import { ClinicMemberService } from './clinic-members.service';

describe('ClinicMemberService realtime access revocation', () => {
  it('emits an access change only after removing the membership and role', async () => {
    const order: string[] = [];
    const tx = {
      clinicMember: {
        findFirst: jest.fn().mockResolvedValue({
          id: 'member-1',
          clinicId: 'clinic-1',
          userId: 'staff-1',
          staffRole: StaffRole.RECEPTIONIST,
        }),
        delete: jest.fn(() => {
          order.push('membership-deleted');
          return Promise.resolve();
        }),
        count: jest.fn(),
      },
      role: {
        findUnique: jest.fn().mockResolvedValue({ id: 'patient-role' }),
      },
      userRole: {
        deleteMany: jest.fn(),
        create: jest.fn(),
      },
    };
    const prisma = {
      $transaction: jest.fn(
        async (operation: (client: typeof tx) => unknown) => {
          const result = await operation(tx);
          order.push('committed');
          return result;
        },
      ),
    };
    const clinics = {
      findCurrent: jest.fn().mockResolvedValue({ id: 'clinic-1' }),
    };
    const events = {
      emitAsync: jest.fn(() => {
        order.push('emitted');
        return Promise.resolve();
      }),
    };
    const service = new ClinicMemberService(
      prisma as never,
      clinics as never,
      events as never,
    );

    await expect(service.removeMember('member-1')).resolves.toEqual({
      id: 'member-1',
      removed: true,
    });

    expect(order).toEqual(['membership-deleted', 'committed', 'emitted']);
    expect(events.emitAsync).toHaveBeenCalledTimes(1);
    expect(events.emitAsync).toHaveBeenCalledWith(
      CLINIC_MEMBER_ACCESS_CHANGED_EVENT,
      { clinicId: 'clinic-1', userId: 'staff-1' },
    );
  });
});
