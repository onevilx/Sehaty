import type { AppLocale, AppRole } from "../../auth/types";

export type StaffRole = "ADMIN" | "DOCTOR" | "RECEPTIONIST";

export type OAuthProvider = "google" | "42";

export interface AdminUserListItem {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  locale: AppLocale;
  twofa_enabled: boolean;
  roles: AppRole[];
  created_at: string;
}

export interface AdminUsersResponse {
  items: AdminUserListItem[];
  total: number;
  page: number;
  pageSize: number;
}

export interface AdminClinicMembership {
  id: string;
  staff_role: StaffRole;
  clinic: {
    id: string;
    name: string;
  };
}

export interface AdminUserDetail extends AdminUserListItem {
  connected_accounts: OAuthProvider[];
  clinic_memberships: AdminClinicMembership[];
}

export type ManagedUserRole = "PATIENT" | StaffRole;
