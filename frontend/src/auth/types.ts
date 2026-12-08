import type { Language } from "../i18n/languages";

export type AppRole = "patient" | "receptionist" | "doctor" | "admin";

export type AppLocale = Language;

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

export interface TwoFactorRequiredResponse {
  twofa_required: true;
  challenge_id: string;
  expires_at: string;
}

export type LoginResponse = AuthResponse | TwoFactorRequiredResponse;

export interface VerifyTwoFactorCodeInput {
  challenge_id: string;
  code: string;
}

export interface TwoFactorChallengeResponse {
  message: string;
  challenge_id: string;
  expires_at: string;
}

export interface TwoFactorStatusResponse {
  message: string;
  twofa_enabled: boolean;
}

export type OAuthProvider = "google" | "42";

