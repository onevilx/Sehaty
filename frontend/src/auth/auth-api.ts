import { apiRequest, getApiUrl } from "../api/api-client";
import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  LoginResponse,
  PermissionsResponse,
  RegisterInput,
  RefreshResponse,
  VerifyTwoFactorCodeInput,
  OAuthProvider,
  TwoFactorRequiredResponse,
} from "./types";
export { ApiError } from "../api/api-client";

export function login(input: LoginInput): Promise<LoginResponse> {
  return apiRequest<LoginResponse>("/auth/login", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function register(input: RegisterInput): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/register", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function requestPasswordReset(email: string): Promise<void> {
  return apiRequest<void>("/auth/forgot-password", {
    method: "POST",
    body: JSON.stringify({ email }),
    cache: "no-store",
  });
}

export function resetPassword(token: string, password: string): Promise<void> {
  return apiRequest<void>("/auth/reset-password", {
    method: "POST",
    body: JSON.stringify({ token, password }),
    cache: "no-store",
  });
}

export function logout(): Promise<void> {
  return apiRequest<void>("/auth/logout", {
    method: "POST",
  });
}

export function requestAccessTokenRefresh(): Promise<RefreshResponse> {
  return apiRequest<RefreshResponse>("/auth/refresh", {
    method: "POST",
  });
}

export function getCurrentUser(accessToken: string): Promise<AuthUser> {
  return apiRequest<AuthUser>("/users/me", {}, accessToken);
}

export function getPermissions(
  accessToken: string,
): Promise<PermissionsResponse> {
  return apiRequest<PermissionsResponse>("/auth/permissions", {}, accessToken);
}

export function verifyTwoFactorLogin(
  input: VerifyTwoFactorCodeInput,
): Promise<AuthResponse> {
  return apiRequest<AuthResponse>("/auth/2fa/login/verify", {
    method: "POST",
    body: JSON.stringify(input),
  });
}

export function startOAuthLogin(provider: OAuthProvider): void {
  window.sessionStorage.removeItem("sehaty.access_token");
  window.location.assign(getApiUrl(`/auth/oauth/${provider}`));
}

export function getPendingOAuthTwoFactor(): Promise<TwoFactorRequiredResponse> {
  return apiRequest<TwoFactorRequiredResponse>("/auth/2fa/oauth/pending", {
    method: "GET",
    cache: "no-store",
  });
}

