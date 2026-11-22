import { act, cleanup, renderHook, waitFor } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/api-client";
import { useBookingWorkspace } from "./useBookingWorkspace";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  denied: new Set<string>(),
}));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    hasPermission: (action: string, resource: string) =>
      !mocks.denied.has(`${action}:${resource}`),
  }),
}));

const resource = {
  id: "resource-fixture",
  clinicId: "clinic-fixture",
  type: "DOCTOR",
  status: "ONLINE",
  name: "Synthetic resource",
};
const booking = {
  id: "booking-fixture",
  resourceId: resource.id,
  status: "DRAFT",
  reason: null,
  slot: null,
};
const file = {
  id: "document-fixture",
  docType: "ID",
  status: "UPLOADED",
  deleting: false,
};
const slot = {
  id: "slot-fixture",
  resourceId: resource.id,
  status: "AVAILABLE" as const,
  startAt: "2035-01-01T09:00:00Z",
  endAt: "2035-01-01T09:30:00Z",
};
const token = "synthetic-hold-secret";

beforeEach(() => {
  mocks.denied.clear();
  mocks.request.mockReset();
  mocks.request.mockImplementation(async (path: string) => {
    if (path === `/resources/${resource.id}`) return resource;
    if (path === "/clinic")
      return {
        id: resource.clinicId,
        name: "Synthetic clinic",
        timezone: "Africa/Casablanca",
      };
    if (path.startsWith("/booking/requirements")) return { required: ["ID"] };
    if (path.includes("/slots?date=")) return [slot];
    if (path === `/slots/${slot.id}/hold`)
      return { id: slot.id, holdToken: token };
    if (path === "/booking/from-hold")
      return {
        booking,
        hold: {
          slotId: slot.id,
          status: "ACTIVE",
          serverNow: new Date().toISOString(),
          holdExpiresAt: new Date(Date.now() + 300000).toISOString(),
        },
      };
    if (path === `/booking/${booking.id}/documents`) return [file];
    throw new Error(`Unexpected fixture request: ${path}`);
  });
});
afterEach(cleanup);

async function workspace(held = false) {
  const view = renderHook(() =>
    useBookingWorkspace(resource.id, null, vi.fn()),
  );
  await waitFor(() => expect(view.result.current.loading).toBe(false));
  if (held) {
    act(() => view.result.current.choose(slot));
    await act(async () => {
      await view.result.current.acquire();
    });
    expect(view.result.current.token?.holdToken).toBe(token);
  }
  return view;
}

describe("Booking workspace permission revocation", () => {
  it.each(["create:booking", "update:slot"])(
    "does not reserve when %s is removed",
    async (permission) => {
      const view = await workspace();
      mocks.denied.add(permission);
      view.rerender();
      act(() => view.result.current.choose(slot));
      mocks.request.mockClear();
      await act(async () => {
        await view.result.current.acquire();
      });
      expect(view.result.current.canReserve).toBe(false);
      expect(view.result.current.error).toContain("permissions");
      expect(mocks.request).not.toHaveBeenCalled();
      expect(view.result.current.booking).toBeNull();
    },
  );

  it.each([
    ["update:booking", "save"],
    ["create:document", "upload"],
    ["delete:document", "remove"],
    ["update:slot", "release"],
  ] as const)(
    "blocks %s mutations without losing the held draft",
    async (permission, operation) => {
      const view = await workspace(true);
      const before = {
        booking: view.result.current.booking,
        token: view.result.current.token,
        documents: view.result.current.documents,
      };
      mocks.denied.add(permission);
      view.rerender();
      mocks.request.mockClear();
      await act(async () => {
        if (operation === "upload")
          await view.result.current.upload(
            "ID",
            new File(["synthetic bytes"], "fixture.pdf", {
              type: "application/pdf",
            }),
          );
        else if (operation === "remove")
          await view.result.current.remove(file.id);
        else await view.result.current[operation]();
      });
      expect(view.result.current.error).toContain("permissions");
      expect(mocks.request).not.toHaveBeenCalled();
      expect(view.result.current.booking).toEqual(before.booking);
      expect(view.result.current.token).toEqual(before.token);
      expect(view.result.current.documents).toEqual(before.documents);
      expect(view.result.current.active).toBe(true);
    },
  );

  it("retains the hold if the backend denies release after local authorization", async () => {
    const view = await workspace(true);
    mocks.request.mockRejectedValue(
      new ApiError("You do not have the required permissions", 403),
    );
    await act(async () => {
      await view.result.current.release();
    });
    expect(view.result.current.error).toContain("permissions");
    expect(view.result.current.token?.holdToken).toBe(token);
    expect(view.result.current.active).toBe(true);
  });

  it("hides cached documents when read-document is removed without discarding the reservation", async () => {
    const view = await workspace(true);
    expect(view.result.current.documents).toEqual([file]);
    mocks.denied.add("read:document");
    view.rerender();
    expect(view.result.current.documents).toEqual([]);
    expect(view.result.current.canUpload).toBe(false);
    expect(view.result.current.token?.holdToken).toBe(token);
  });
});
