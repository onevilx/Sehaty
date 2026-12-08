export const CLINIC_MEMBER_ACCESS_CHANGED_EVENT =
  'clinic.member.access.changed';

export interface ClinicMemberAccessChangedEvent {
  clinicId: string;
  userId: string;
}
