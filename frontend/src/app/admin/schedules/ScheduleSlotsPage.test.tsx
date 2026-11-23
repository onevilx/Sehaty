import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../../i18n";
import { ApiError } from "../../../api/api-client";
import ScheduleSlotsPage from "./ScheduleSlotsPage";
import type { Resource } from "../shared/clinic.types";
import type { Schedule } from "./schedule-slots.types";

const denied = vi.hoisted(() => new Set<string>());
vi.mock("../../../auth/AuthContext", () => ({
  useAuth: () => ({
    hasPermission: (action: string, resource: string) =>
      !denied.has(`${action}:${resource}`),
  }),
}));
const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../../components/layout/AdminLayout", () => ({
  useAdminClinic: () => ({
    data: {
      id: "clinic-main",
      name: "Test Clinic",
      timezone: "Africa/Casablanca",
    },
    loading: false,
    error: false,
    reload: vi.fn(),
  }),
}));
const resource: Resource = {
  id: "res-a",
  clinicId: "clinic-main",
  userId: "doctor-a",
  name: "Test Doctor",
  type: "DOCTOR",
  status: "ONLINE",
  avgServiceMin: 20,
};
let currentResource: Resource;
let rules: Schedule[];
let dayFailure: boolean;
const route = "/admin/schedules?resourceId=res-a&weekStart=2026-11-16";
function view(entries = [route], index?: number) {
  const router = createMemoryRouter(
    [
      { path: "/admin/schedules", Component: ScheduleSlotsPage },
      { path: "/admin/users", element: <h1>Users destination</h1> },
    ],
    { initialEntries: entries, initialIndex: index },
  );
  render(<RouterProvider router={router} />);
  return router;
}
async function loaded() {
  return screen.findByText("Test Doctor");
}
const writes = () =>
  mocks.request.mock.calls.filter(
    ([, opts]) => opts?.method && opts.method !== "GET",
  );

beforeEach(async () => {
  denied.clear();
  await i18n.changeLanguage("en");
  currentResource = { ...resource };
  rules = [
    {
      id: "rule-a",
      resourceId: resource.id,
      dayOfWeek: 1,
      startTime: "09:00",
      endTime: "10:00",
    },
  ];
  dayFailure = false;
  mocks.request
    .mockReset()
    .mockImplementation(async (path: string, opts?: RequestInit) => {
      if (path === "/clinic/members")
        return [
          {
            id: "member-a",
            staffRole: "DOCTOR",
            user: {
              id: "doctor-a",
              fullName: "Assigned Doctor",
              email: "doctor@example.test",
            },
          },
        ];
      if (path.startsWith("/resources?"))
        return { items: [currentResource], total: 1, page: 1, pageSize: 100 };
      if (path === "/resources/res-a" && !opts?.method)
        return { ...currentResource };
      if (path.startsWith("/schedules?") && !opts?.method) return [...rules];
      if (path.includes("/slots?date=")) {
        if (dayFailure && path.endsWith("2026-11-18"))
          throw new Error("Daily read failed");
        return path.endsWith("2026-11-16")
          ? [
              {
                id: "slot-a",
                resourceId: "res-a",
                startAt: "2026-11-16T08:00:00Z",
                endAt: "2026-11-16T08:20:00Z",
                status: "BOOKED",
              },
            ]
          : [];
      }
      if (path === "/resources/res-a" && opts?.method === "PATCH") {
        currentResource = {
          ...currentResource,
          ...JSON.parse(String(opts.body)),
        };
        return currentResource;
      }
      if (path === "/schedules/rule-a" && opts?.method === "PATCH") {
        rules = [{ ...rules[0], ...JSON.parse(String(opts.body)) }];
        return rules[0];
      }
      if (path === "/schedules/rule-a" && opts?.method === "DELETE") {
        rules = [];
        return {};
      }
      if (path.endsWith("/slots/generate") && opts?.method === "POST")
        return {
          resourceId: "res-a",
          weekStart: "2026-11-16",
          weekEnd: "2026-11-22",
          timezone: "Africa/Casablanca",
          created: 2,
          deleted: 0,
          kept: 0,
          protected: 1,
          existing: 1,
          conflicts: 0,
        };
      throw new Error(`Unexpected request ${path}`);
    });
});
afterEach(cleanup);

describe("Admin Schedule & Slots", () => {
  it("switches weeks without writing", async () => {
    const router = view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    await waitFor(() =>
      expect(router.state.location.search).toContain("weekStart=2026-11-23"),
    );
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Previous week" }));
    await waitFor(() =>
      expect(router.state.location.search).toContain("weekStart=2026-11-16"),
    );
    expect(writes()).toHaveLength(0);
  });

  it("protects an unsaved duration when switching weeks", async () => {
    const router = view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Avg. duration"), {
      target: { value: "25" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Next week" }));
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Stay here",
      }),
    );
    expect(router.state.location.search).toContain("weekStart=2026-11-16");
    expect(screen.getByLabelText("Avg. duration")).toHaveValue(25);
    expect(writes()).toHaveLength(0);
  });
  it("refreshes the saved week and clinician together without writes or clearing slots", async () => {
    view();
    await loaded();
    const refresh = screen.getByRole("button", {
      name: "Refresh",
    });
    await waitFor(() => expect(refresh).toBeEnabled());
    const original = mocks.request.getMockImplementation()!;
    let finishMembers!: () => void;
    const membersPending = new Promise<void>((resolve) => {
      finishMembers = resolve;
    });
    mocks.request
      .mockClear()
      .mockImplementation(async (path: string, opts?: RequestInit) => {
        if (path === "/clinic/members") await membersPending;
        return original(path, opts);
      });

    fireEvent.click(refresh);
    expect(refresh).toBeDisabled();
    expect(refresh).toHaveAttribute("aria-busy", "true");
    await waitFor(() =>
      expect(
        mocks.request.mock.calls.filter(([path]) =>
          path.includes("/slots?date="),
        ),
      ).toHaveLength(7),
    );
    expect(mocks.request).toHaveBeenCalledWith("/clinic/members");
    expect(refresh).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "09:00–09:20 · Booked" }),
    ).toBeVisible();
    await act(async () => {
      finishMembers();
    });
    await waitFor(() => expect(refresh).toBeEnabled());
    expect(refresh).not.toHaveAttribute("aria-busy");
    expect(writes()).toHaveLength(0);

    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    expect(refresh).toBeDisabled();
  });

  it("confirms recurring-rule removal while retaining saved slots", async () => {
    view();
    await loaded();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Monday hours 09:00–10:00" }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    expect(writes()).toHaveLength(0);
    expect(
      screen.getByText("Saved slots stay until regeneration."),
    ).toBeVisible();
    fireEvent.click(screen.getByRole("button", { name: "Remove" }));
    await waitFor(() =>
      expect(screen.queryByText("Remove this period?")).toBeNull(),
    );
    expect(writes()).toEqual([["/schedules/rule-a", { method: "DELETE" }]]);
    expect(
      screen.getByRole("button", { name: "09:00–09:20 · Booked" }),
    ).toBeVisible();
  });

  it("loads seven daily lists, saved rules and assigned clinician with backend-parity time", async () => {
    view();
    await loaded();
    expect(screen.getByText(/Assigned Doctor/)).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "09:00–09:20 · Booked" }),
    ).toBeVisible();
    expect(
      mocks.request.mock.calls.filter(([path]) =>
        path.includes("/slots?date="),
      ),
    ).toHaveLength(7);
    expect(writes()).toHaveLength(0);
  });

  it("previews and cancels without writes; Confirm alone posts the resource and Monday", async () => {
    view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Generate Slots" }));
    expect(screen.getByText(/Preview · Not saved/)).toBeVisible();
    expect(writes()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Cancel Preview" }));
    expect(writes()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Generate Slots" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Generation" }));
    await screen.findByText("Generation report");
    expect(writes()).toHaveLength(1);
    expect(writes()[0]).toEqual([
      "/resources/res-a/slots/generate",
      { method: "POST", body: JSON.stringify({ weekStart: "2026-11-16" }) },
    ]);
    expect(
      screen.getByRole("button", { name: "09:00–09:20 · Booked" }),
    ).toBeVisible();
  });

  it("saves duration separately and marks slots for regeneration", async () => {
    view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Avg. duration"), {
      target: { value: "30" },
    });
    fireEvent.submit(
      screen.getByRole("form", { name: "Edit service duration" }),
    );
    await screen.findByText(/Saved hours and slots may differ/);
    expect(writes()[0]).toEqual([
      "/resources/res-a",
      { method: "PATCH", body: JSON.stringify({ avgServiceMin: 30 }) },
    ]);
    expect(writes().some(([path]) => path.includes("/generate"))).toBe(false);
  });

  it("preserves an hours draft when the backend returns a 409 conflict", async () => {
    const original = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation((path, opts) =>
      path === "/schedules/rule-a" && opts?.method === "PATCH"
        ? Promise.reject(new ApiError("Schedule overlaps", 409))
        : original(path, opts),
    );
    view();
    await loaded();
    fireEvent.click(
      screen.getByRole("button", { name: "Edit Monday hours 09:00–10:00" }),
    );
    fireEvent.change(screen.getByLabelText("End"), {
      target: { value: "11:00" },
    });
    fireEvent.submit(screen.getByRole("form", { name: "Edit working hours" }));
    await screen.findByText(/Schedule overlaps/);
    expect(screen.getByLabelText("End")).toHaveValue("11:00");
    expect(
      screen.getByRole("button", { name: "Generate Slots" }),
    ).toBeDisabled();
  });

  it("guards Back navigation and allows an explicit discard", async () => {
    const router = view(["/admin/users", route], 1);
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Edit" }));
    fireEvent.change(screen.getByLabelText("Avg. duration"), {
      target: { value: "25" },
    });
    void router.navigate(-1);
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Stay here" }));
    expect(router.state.location.pathname).toBe("/admin/schedules");
    expect(screen.getByLabelText("Avg. duration")).toHaveValue(25);
    void router.navigate(-1);
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Discard and continue",
      }),
    );
    await screen.findByRole("heading", { name: "Users destination" });
    expect(writes()).toHaveLength(0);
  });

  it("does not show successful zero capacity when a day read fails", async () => {
    dayFailure = true;
    view();
    await screen.findByText(
      "This resource or its weekly records are unavailable. Retry or choose another resource.",
    );
    expect(screen.queryByText("Weekly capacity")).toBeNull();
    expect(screen.queryByRole("button", { name: "Generate Slots" })).toBeNull();
  });

  it("disables generation for offline resources while retaining saved slots", async () => {
    currentResource.status = "PAUSED";
    view();
    await loaded();
    expect(
      screen.getByRole("button", { name: "Generate Slots" }),
    ).toBeDisabled();
    expect(
      screen.getByRole("button", { name: "09:00–09:20 · Booked" }),
    ).toBeVisible();
  });

  it("rejects a direct resource from another clinic", async () => {
    currentResource.clinicId = "other-clinic";
    view();
    await screen.findByText(
      "This resource or its weekly records are unavailable. Retry or choose another resource.",
    );
    expect(
      mocks.request.mock.calls.some(([path]) => path.includes("/slots?date=")),
    ).toBe(false);
  });

  it("normalizes a non-Monday query without changing the selected resource", async () => {
    const router = view([route.replace("2026-11-16", "2026-11-18")]);
    await loaded();
    await waitFor(() =>
      expect(router.state.location.search).toContain("weekStart=2026-11-16"),
    );
    expect(router.state.location.search).toContain("resourceId=res-a");
  });

  it("ignores an old resource response after a URL resource switch", async () => {
    const original = mocks.request.getMockImplementation()!;
    let resolveFirst!: (resource: Resource) => void;
    const delayed = new Promise<Resource>((resolve) => {
      resolveFirst = resolve;
    });
    mocks.request.mockImplementation((path, options) => {
      if (path === "/resources/res-a") return delayed;
      if (path === "/resources/res-b")
        return Promise.resolve({
          ...resource,
          id: "res-b",
          name: "Second Doctor",
        });
      if (path.includes("res-b")) return Promise.resolve([]);
      return original(path, options);
    });
    const router = view();
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith("/resources/res-a"),
    );
    await act(async () => {
      await router.navigate(route.replace("res-a", "res-b"));
    });
    await screen.findByText("Second Doctor");
    await act(async () => {
      resolveFirst(resource);
    });
    expect(screen.queryByText("Test Doctor")).toBeNull();
    expect(screen.getByText("Second Doctor")).toBeVisible();
  });

  it("retains a successful generation result when the subsequent daily read fails", async () => {
    const original = mocks.request.getMockImplementation()!;
    mocks.request.mockImplementation((path, options) => {
      if (path.endsWith("/slots/generate")) dayFailure = true;
      return original(path, options);
    });
    view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Generate Slots" }));
    fireEvent.click(screen.getByRole("button", { name: "Confirm Generation" }));
    await screen.findByText("Generation report");
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Weekly records are incomplete",
    );
    expect(
      screen.getByRole("button", { name: "Generate Slots" }),
    ).toBeDisabled();
    expect(writes()).toHaveLength(1);
  });

  it("prevents duplicate confirmation while a generation request is pending", async () => {
    const original = mocks.request.getMockImplementation()!;
    let resolveGeneration!: (result: unknown) => void;
    mocks.request.mockImplementation((path, options) =>
      path.endsWith("/slots/generate")
        ? new Promise((resolve) => {
            resolveGeneration = resolve;
          })
        : original(path, options),
    );
    view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Generate Slots" }));
    const confirm = screen.getByRole("button", { name: "Confirm Generation" });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    expect(confirm).toBeDisabled();
    expect(writes()).toHaveLength(1);
    await act(async () => {
      resolveGeneration(
        await original("/resources/res-a/slots/generate", { method: "POST" }),
      );
    });
    await screen.findByText("Generation report");
  });
});

it("disables schedule, duration and generation mutations independently of read access", async () => {
  for (const grant of [
    "update:resource",
    "create:schedule",
    "update:schedule",
    "delete:schedule",
    "update:slot",
  ])
    denied.add(grant);
  view();
  await loaded();
  expect(screen.getByRole("button", { name: "Edit" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Generate Slots" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Add working hours for Monday" }),
  ).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Edit Monday hours 09:00–10:00" }),
  ).toBeDisabled();
  expect(writes()).toHaveLength(0);
});

it("allows deleting an existing rule without granting schedule update", async () => {
  denied.add("update:schedule");
  view();
  await loaded();
  fireEvent.click(
    screen.getByRole("button", { name: "Edit Monday hours 09:00–10:00" }),
  );
  expect(screen.getByRole("button", { name: "Save" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Remove" })).toBeEnabled();
  expect(writes()).toHaveLength(0);
});
