import { apiRequest } from "../api/api-client";

import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  PermissionsResponse,
  RegisterInput,
  RefreshResponse,
} from "./types";

export { ApiError } from "../api/api-client";

export function login(
  input: LoginInput,
): Promise<AuthResponse> {
  return apiRequest<AuthResponse>(
    "/auth/login",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export function register(
  input: RegisterInput,
): Promise<AuthResponse> {
  return apiRequest<AuthResponse>(
    "/auth/register",
    {
      method: "POST",
      body: JSON.stringify(input),
    },
  );
}

export function logout(): Promise<void> {
  return apiRequest<void>(
    "/auth/logout",
    {
      method: "POST",
    },
  );
}

export function requestAccessTokenRefresh():
  Promise<RefreshResponse> {
  return apiRequest<RefreshResponse>(
    "/auth/refresh",
    {
      method: "POST",
    },
  );
}

export function getCurrentUser(
  accessToken: string,
): Promise<AuthUser> {
  return apiRequest<AuthUser>(
    "/users/me",
    {},
    accessToken,
  );
}

export function getPermissions(
  accessToken: string,
): Promise<PermissionsResponse> {
  return apiRequest<PermissionsResponse>(
    "/auth/permissions",
    {},
    accessToken,
  );
}