import { describe, expect, it, vi } from "vitest";
import { loadBookingPages } from "./loadBookingPages";

describe("Reception booking pagination", () => {
  it("loads records beyond the first hundred instead of hiding them from filters and counts", async () => {
    const first = Array.from({ length: 100 }, (_, index) => ({ id: String(index) }));
    const request = vi.fn().mockResolvedValueOnce({ items: first, total: 101 })
      .mockResolvedValueOnce({ items: [{ id: "last-patient" }], total: 101 });
    const items = await loadBookingPages(request, "APPROVED,DONE");
    expect(items).toHaveLength(101);
    expect(items.at(-1)).toEqual({ id: "last-patient" });
    expect(request.mock.calls.map(([path]) => path)).toEqual([
      "/booking?status=APPROVED,DONE&page=1&pageSize=100",
      "/booking?status=APPROVED,DONE&page=2&pageSize=100",
    ]);
  });
  it("stops requesting pages when an obsolete worklist is cancelled", async () => {
    let cancelled = false;
    const request = vi.fn().mockImplementation(async () => {
      cancelled = true;
      return { items: [{ id: "old" }], total: 101 };
    });
    await loadBookingPages(request, "APPROVED", () => cancelled);
    expect(request).toHaveBeenCalledOnce();
  });
});
