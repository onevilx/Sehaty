import type { PatientBooking, PatientDocument } from "../appointments/types";
export type { PatientBooking, PatientDocument };
export interface Resource {
  id: string;
  clinicId: string;
  name: string;
  avatarUrl?: string | null;
  type: "DOCTOR" | "MACHINE";
  status: string;
}
export interface Clinic {
  id: string;
  name: string;
  timezone: string;
}
export interface Slot {
  id: string;
  resourceId: string;
  startAt: string;
  endAt: string;
  status: "AVAILABLE" | "HELD" | "BOOKED" | "BLOCKED";
}
export interface HoldMetadata {
  slotId?: string;
  holdExpiresAt?: string;
  serverNow: string;
  status: "ACTIVE" | "EXPIRED" | "INACTIVE" | "NONE";
}
export interface OwnedToken {
  slotId: string;
  holdToken: string;
}
export interface AttachedHold {
  booking: PatientBooking;
  hold: HoldMetadata;
}
export interface DayAvailability {
  slots: Slot[];
  error: string | null;
  loading: boolean;
}

export type BookingRequest = <T>(
  path: string,
  options?: RequestInit,
) => Promise<T>;

