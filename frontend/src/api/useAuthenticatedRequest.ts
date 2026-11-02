import { useCallback } from "react";

import { useAuth } from "../auth/AuthContext";
import {
  ApiError,
  apiRequest,
} from "./api-client";

type AuthenticatedRequest = <T>(
  path: string,
  options?: RequestInit,
) => Promise<T>;

export function useAuthenticatedRequest():
  AuthenticatedRequest {
  const {
    accessToken,
    refreshAccessToken,
  } = useAuth();

  return useCallback<AuthenticatedRequest>(
    async (path, options = {}) => {
      if (!accessToken) {
        throw new ApiError(
          "Authentication is required",
          401,
        );
      }

      try {
        return await apiRequest(
          path,
          options,
          accessToken,
        );
      } catch (error) {
        const accessTokenExpired =
          error instanceof ApiError &&
          error.status === 401;

        if (!accessTokenExpired) {
          throw error;
        }

        const newAccessToken =
          await refreshAccessToken();

        return apiRequest(
          path,
          options,
          newAccessToken,
        );
      }
    },
    [
      accessToken,
      refreshAccessToken,
    ],
  );
}