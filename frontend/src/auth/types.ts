export type AppRole =
  | "patient"
  | "receptionist"
  | "doctor"
  | "admin";

export type AppLocale = "ar" | "fr" | "en";

export interface AuthUser {
  id: string;
  email: string;
  full_name: string;
  avatar_url: string | null;
  locale: AppLocale;
  twofa_enabled: boolean;
  roles: AppRole[];
  created_at: string;
}

export interface AuthResponse {
  user: AuthUser;
  access_token: string;
}

export interface RefreshResponse {
  access_token: string;
}

export interface LoginInput {
  email: string;
  password: string;
}

export interface RegisterInput {
  email: string;
  password: string;
  full_name: string;
}

export interface Permission {
  action: string;
  resource: string;
}

export interface PermissionsResponse {
  roles: AppRole[];
  permissions: Permission[];
}

export interface UpdateProfileInput {
  full_name?: string;
  locale?: AppLocale;
}