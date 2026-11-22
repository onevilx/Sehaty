import { renderHook } from "@testing-library/react";
import { beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "./api-client";
import { useAuthenticatedRequest } from "./useAuthenticatedRequest";
import type { useAuth } from "../auth/AuthContext";

const mocks = vi.hoisted(() => ({
  apiRequest: vi.fn(),
  useAuth: vi.fn(),
}));

vi.mock("./api-client", async () => {
  const actual =
    await vi.importActual<typeof import("./api-client")>("./api-client");

  return {
    ...actual,
    apiRequest: mocks.apiRequest,
  };
});

vi.mock("../auth/AuthContext", () => ({
  useAuth: mocks.useAuth,
}));

describe("useAuthenticatedRequest", () => {
  const refreshAccessToken = vi.fn();
  const refreshUser = vi.fn();

  beforeEach(() => {
    vi.resetAllMocks();
    refreshUser.mockResolvedValue(undefined);

    mocks.useAuth.mockReturnValue({
      accessToken: "expired-access-token",
      refreshAccessToken,
      refreshUser,
    } as unknown as ReturnType<typeof useAuth>);
  });

  it("refreshes after a 401 and retries once with the new token", async () => {
    mocks.apiRequest
      .mockRejectedValueOnce(new ApiError("Access token expired", 401))
      .mockResolvedValueOnce({ ok: true });
    refreshAccessToken.mockResolvedValue("new-access-token");

    const { result } = renderHook(() => useAuthenticatedRequest());

    await expect(
      result.current<{ ok: boolean }>("/protected"),
    ).resolves.toEqual({ ok: true });

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(mocks.apiRequest).toHaveBeenNthCalledWith(
      1,
      "/protected",
      {},
      "expired-access-token",
    );
    expect(mocks.apiRequest).toHaveBeenNthCalledWith(
      2,
      "/protected",
      {},
      "new-access-token",
    );
  });

  it("reloads authorization after 403 without refreshing the access token or retrying the operation", async () => {
    const failure = new ApiError("Forbidden", 403);
    mocks.apiRequest.mockRejectedValue(failure);

    const { result } = renderHook(() => useAuthenticatedRequest());

    await expect(result.current("/protected")).rejects.toBe(failure);

    expect(refreshAccessToken).not.toHaveBeenCalled();
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
  });

  it.each([400, 404, 500])(
    "does not refresh authorization for HTTP %s",
    async (status) => {
      const failure = new ApiError("Request failed", status);
      mocks.apiRequest.mockRejectedValue(failure);
      const { result } = renderHook(() => useAuthenticatedRequest());
      await expect(result.current("/protected")).rejects.toBe(failure);
      expect(refreshUser).not.toHaveBeenCalled();
      expect(refreshAccessToken).not.toHaveBeenCalled();
      expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    },
  );

  it("preserves the original 403 if reloading authorization fails", async () => {
    const forbidden = new ApiError("Forbidden", 403);
    mocks.apiRequest.mockRejectedValue(forbidden);
    refreshUser.mockRejectedValue(new Error("Network unavailable"));
    const { result } = renderHook(() => useAuthenticatedRequest());
    await expect(
      result.current("/admin/users/user-1", { method: "DELETE" }),
    ).rejects.toBe(forbidden);
    expect(mocks.apiRequest).toHaveBeenCalledTimes(1);
    expect(refreshUser).toHaveBeenCalledTimes(1);
  });

  it("reloads grants if the one authenticated retry returns 403, without sending a third request", async () => {
    const forbidden = new ApiError("Forbidden", 403);
    mocks.apiRequest
      .mockRejectedValueOnce(new ApiError("Expired", 401))
      .mockRejectedValueOnce(forbidden);
    refreshAccessToken.mockResolvedValue("new-access-token");
    const { result } = renderHook(() => useAuthenticatedRequest());
    await expect(
      result.current("/admin/roles/role-1/permissions", {
        method: "PATCH",
        body: "{}",
      }),
    ).rejects.toBe(forbidden);
    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(refreshUser).toHaveBeenCalledTimes(1);
    expect(mocks.apiRequest).toHaveBeenCalledTimes(2);
  });

  it("does not create an infinite loop when the retry also fails", async () => {
    const firstFailure = new ApiError("Expired", 401);
    const retryFailure = new ApiError("Unauthorized", 401);

    mocks.apiRequest
      .mockRejectedValueOnce(firstFailure)
      .mockRejectedValueOnce(retryFailure);
    refreshAccessToken.mockResolvedValue("new-access-token");

    const { result } = renderHook(() => useAuthenticatedRequest());

    await expect(result.current("/protected")).rejects.toBe(retryFailure);

    expect(refreshAccessToken).toHaveBeenCalledTimes(1);
    expect(mocks.apiRequest).toHaveBeenCalledTimes(2);
  });
});
