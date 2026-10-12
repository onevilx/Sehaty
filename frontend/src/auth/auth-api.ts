import { apiRequest } from "../api/api-client";

import type {
  AuthResponse,
  AuthUser,
  LoginInput,
  PermissionsResponse,
  RegisterInput,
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