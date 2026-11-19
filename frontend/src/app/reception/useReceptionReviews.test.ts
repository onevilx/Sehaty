import { act, renderHook, waitFor } from "@testing-library/react";
import { describe, expect, it, vi } from "vitest";
import { useReceptionReviews } from "./useReceptionReviews";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => request,
}));

describe("useReceptionReviews", () => {
  it("reloads the source when refreshed and ignores an obsolete response", async () => {
    let finishFirst!: (value: unknown) => void;
    request.mockReset();
    request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finishFirst = resolve;
        }),
    );
    request.mockResolvedValueOnce({ items: [{ id: "current-booking" }] });
    const { result, unmount } = renderHook(() => useReceptionReviews());
    act(() => result.current.refresh());
    await waitFor(() =>
      expect(result.current.bookings).toEqual([{ id: "current-booking" }]),
    );
    await act(async () => finishFirst({ items: [{ id: "outdated-booking" }] }));
    expect(result.current.bookings).toEqual([{ id: "current-booking" }]);
    expect(request).toHaveBeenCalledTimes(2);
    unmount();
  });
});
