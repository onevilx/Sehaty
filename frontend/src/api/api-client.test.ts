import { afterEach, describe, expect, it, vi } from "vitest";
import { apiRequest, getApiUrl } from "./api-client";

afterEach(() => vi.unstubAllGlobals());

describe("empty authenticated API responses", () => {
  it("accepts a 204 DELETE response without requiring a JSON body", async () => {
    const fetch = vi
      .fn()
      .mockResolvedValue(new Response(null, { status: 204 }));
    vi.stubGlobal("fetch", fetch);
    await expect(
      apiRequest<void>(
        "/admin/users/user-1",
        { method: "DELETE" },
        "access-token",
      ),
    ).resolves.toBeUndefined();
    expect(fetch).toHaveBeenCalledWith(
      getApiUrl("/admin/users/user-1"),
      expect.objectContaining({ method: "DELETE", credentials: "include" }),
    );
    const options = fetch.mock.calls[0][1] as RequestInit;
    expect((options.headers as Headers).get("Authorization")).toBe(
      "Bearer access-token",
    );
  });
});
