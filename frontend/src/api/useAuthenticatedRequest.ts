import { useCallback } from "react";

import { useAuth } from "../auth/AuthContext";
import { ApiError, apiRequest, type ApiRequestOptions } from "./api-client";

type AuthenticatedRequest = <T>(
  path: string,
  options?: ApiRequestOptions,
) => Promise<T>;

export function useAuthenticatedRequest(): AuthenticatedRequest {
  const { accessToken, refreshAccessToken, refreshUser } = useAuth();

  return useCallback<AuthenticatedRequest>(
    async <T>(path: string, options: ApiRequestOptions = {}): Promise<T> => {
      if (!accessToken) {
        throw new ApiError("Authentication is required", 401);
      }

      try {
        try {
          return await apiRequest<T>(path, options, accessToken);
        } catch (error) {
          if (!(error instanceof ApiError && error.status === 401)) {
            throw error;
          }

          const newAccessToken = await refreshAccessToken();
          return await apiRequest<T>(path, options, newAccessToken);
        }
      } catch (error) {
        if (error instanceof ApiError && error.status === 403) {
          // Reload roles/grants, but never retry a forbidden operation.
          // Preserve the original denial if the reload itself fails.
          await refreshUser().catch(() => undefined);
        }
        throw error;
      }
    },
    [accessToken, refreshAccessToken, refreshUser],
  );
}
