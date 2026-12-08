export interface Clinic {
  id: string;
  name: string;
  timezone: string;
}

export type ResourceStatus =
  "ONLINE" | "OFFLINE" | "PAUSED" | "BROKEN" | "MAINTENANCE" | "RETIRED";
export interface Resource {
  id: string;
  clinicId: string;
  userId: string | null;
  name: string;
  avatarUrl?: string | null;
  type: "DOCTOR" | "MACHINE";
  status: ResourceStatus;
  avgServiceMin: number;
}

export interface ResourceList {
  items: Resource[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ClinicMember {
  id: string;
  staffRole: string;
  user: {
    id: string;
    fullName: string;
    email: string;
    avatarUrl?: string | null;
  };
}

export type StaffRole = "ADMIN" | "DOCTOR" | "RECEPTIONIST";

