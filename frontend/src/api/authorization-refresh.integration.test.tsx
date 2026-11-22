import { cleanup, renderHook, waitFor } from "@testing-library/react";
import { useEffect, type ReactNode } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { AuthProvider, useAuth } from "../auth/AuthContext";
import { ApiError } from "./api-client";
import { useAuthenticatedRequest } from "./useAuthenticatedRequest";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  getCurrentUser: vi.fn(),
  getPermissions: vi.fn(),
}));
vi.mock("./api-client", async () => ({
  ...(await vi.importActual<typeof import("./api-client")>("./api-client")),
  apiRequest: mocks.apiRequest,
}));
vi.mock("../auth/auth-api", async () => ({
  ...(await vi.importActual<typeof import("../auth/auth-api")>(
    "../auth/auth-api",
  )),
  getCurrentUser: mocks.getCurrentUser,
  getPermissions: mocks.getPermissions,
}));

function wrapper({ children }: { children: ReactNode }) {
  return <AuthProvider>{children}</AuthProvider>;
}

describe("Forbidden requests and real auth-context synchronization", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    window.sessionStorage.clear();
    window.sessionStorage.setItem("sehaty.access_token", "valid-access-token");
    const user = {
      id: "admin-1",
      email: "admin@example.test",
      full_name: "Admin",
      avatar_url: null,
      locale: "en",
      twofa_enabled: false,
      created_at: "2026-11-01T00:00:00Z",
    };
    mocks.getCurrentUser
      .mockResolvedValueOnce({ ...user, roles: ["admin"] })
      .mockResolvedValue({ ...user, roles: ["patient"] });
    mocks.getPermissions
      .mockResolvedValueOnce({
        roles: ["admin"],
        permissions: [{ action: "read", resource: "user" }],
      })
      .mockResolvedValue({ roles: ["patient"], permissions: [] });
    mocks.apiRequest.mockRejectedValue(new ApiError("Forbidden", 403));
  });
  afterEach(() => {
    cleanup();
    window.sessionStorage.clear();
  });

  it("updates revoked roles/grants without rerunning an effect's denied request", async () => {
    const { result } = renderHook(
      () => {
        const auth = useAuth();
        const request = useAuthenticatedRequest();
        useEffect(() => {
          if (!auth.loading && auth.isAuthenticated) {
            void request("/admin/users").catch(() => undefined);
          }
        }, [auth.loading, auth.isAuthenticated, request]);
        return auth;
      },
      { wrapper },
    );
    await waitFor(() => expect(result.current.roles).toEqual(["patient"]));
    expect(result.current.isAuthenticated).toBe(true);
    expect(result.current.hasPermission("read", "user")).toBe(false);
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    expect(mocks.getCurrentUser).toHaveBeenCalledTimes(2);
    expect(mocks.getPermissions).toHaveBeenCalledTimes(2);
  });
});
