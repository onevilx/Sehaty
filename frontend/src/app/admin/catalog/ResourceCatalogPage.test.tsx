import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";
import i18n from "../../../i18n";
import { ApiError } from "../../../api/api-client";
import ResourceCatalogPage from "./ResourceCatalogPage";
import type { Resource } from "../shared/clinic.types";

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
  }),
}));
const makeResource = (
  id: string,
  name: string,
  type: Resource["type"],
  status: Resource["status"] = "ONLINE",
): Resource => ({
  id,
  name,
  type,
  status,
  avgServiceMin: 20,
  clinicId: "clinic-main",
  userId: null,
});
let records: Resource[];
let failSave: boolean;
let failRetire: boolean;
let paged: boolean;
const writes = () =>
  mocks.request.mock.calls.filter(([, options]) => options?.method);
function view(query = "") {
  const router = createMemoryRouter(
    [
      { path: "/admin/resources", Component: ResourceCatalogPage },
      { path: "/admin/schedules", element: <h1>Schedule destination</h1> },
    ],
    { initialEntries: [`/admin/resources${query}`] },
  );
  render(<RouterProvider router={router} />);
  return router;
}
const directory = () =>
  document.querySelector<HTMLElement>(".catalog-table-viewport")!;
const resourceRow = (name: string) =>
  within(directory()).getByRole("row", { name, hidden: true });
const loaded = () =>
  screen.findByRole("region", { name: "Resource directory" });

beforeEach(async () => {
  denied.clear();
  await i18n.changeLanguage("en");
  records = [
    { ...makeResource("doctor-a", "Amina Doctor", "DOCTOR"), userId: "user-a" },
    makeResource("doctor-b", "Zara Doctor", "DOCTOR", "PAUSED"),
    makeResource("machine-a", "ECG Machine", "MACHINE"),
    makeResource("retired-a", "Retired Machine", "MACHINE", "RETIRED"),
    {
      ...makeResource("foreign", "Other Clinic Secret", "DOCTOR"),
      clinicId: "clinic-other",
    },
  ];
  failSave = false;
  failRetire = false;
  paged = false;
  mocks.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (path === "/clinic/members")
        return [
          {
            id: "member-a",
            staffRole: "DOCTOR",
            user: { id: "user-a", fullName: "Assigned Doctor" },
          },
          {
            id: "member-b",
            staffRole: "DOCTOR",
            user: { id: "user-b", fullName: "Free Doctor" },
          },
          {
            id: "member-c",
            staffRole: "ADMIN",
            user: { id: "user-c", fullName: "Clinic Admin" },
          },
        ];
      if (path.startsWith("/resources?")) {
        const query = new URLSearchParams(path.split("?")[1]);
        const items = records.filter((resource) =>
          query.get("status") === "RETIRED"
            ? resource.status === "RETIRED"
            : resource.status !== "RETIRED",
        );
        const page = Number(query.get("page"));
        const pageSize = paged ? 1 : 100;
        return {
          items: items.slice((page - 1) * pageSize, page * pageSize),
          total: items.length,
          page,
          pageSize,
        };
      }
      if (options?.method === "POST" || options?.method === "PATCH") {
        if (failSave)
          throw new ApiError(
            "Doctor account is already linked to a resource",
            409,
          );
        const input = JSON.parse(String(options.body));
        const existing = records.find(
          (resource) => path === `/resources/${resource.id}`,
        );
        const resource = existing
          ? { ...existing, ...input }
          : { ...makeResource("created", input.name, input.type), ...input };
        records = [
          ...records.filter((item) => item.id !== resource.id),
          resource,
        ];
        return resource;
      }
      if (options?.method === "DELETE") {
        if (failRetire) throw new ApiError("Resource changed; try again", 409);
        const resource = {
          ...records.find((item) => path === `/resources/${item.id}`)!,
          status: "RETIRED" as const,
        };
        records = records.map((item) =>
          item.id === resource.id ? resource : item,
        );
        return resource;
      }
      throw new Error(`Unexpected request ${path}`);
    });
});
afterEach(cleanup);
const originalScrollIntoView = HTMLElement.prototype.scrollIntoView;
beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterAll(() => {
  HTMLElement.prototype.scrollIntoView = originalScrollIntoView;
});
async function selectOption(
  trigger: HTMLElement,
  name: string,
  inspect?: () => void,
) {
  fireEvent.keyDown(trigger, { key: "ArrowDown" });
  const option = await screen.findByRole("option", { name });
  inspect?.();
  fireEvent.click(option);
}

describe("Admin resource catalog", () => {
  it("sorts fetched names without doctor titles and supports shortest-service ordering", async () => {
    records[0] = { ...records[0], name: "Dr. Ziad" };
    records[1] = { ...records[1], name: "Dr. Amal", avgServiceMin: 40 };
    records[2] = { ...records[2], avgServiceMin: 10 };
    view();
    await loaded();
    const names = () =>
      within(directory())
        .getAllByRole("row")
        .filter((row) => row.hasAttribute("data-resource-id"))
        .map((row) => row.getAttribute("aria-label"));
    expect(names()).toEqual([
      "Dr. Amal",
      "ECG Machine",
      "Retired Machine",
      "Dr. Ziad",
    ]);
    await selectOption(
      screen.getByRole("combobox", { name: "Sort resources" }),
      "Shortest service",
    );
    expect(names()).toEqual([
      "ECG Machine",
      "Retired Machine",
      "Dr. Ziad",
      "Dr. Amal",
    ]);
  });

  it("collects every page including retired resources and scopes counts and rows to the current clinic", async () => {
    paged = true;
    view();
    await loaded();
    expect(
      within(directory())
        .getAllByRole("row")
        .filter((row) => row.hasAttribute("data-resource-id")),
    ).toHaveLength(4);
    expect(screen.queryByText("Other Clinic Secret")).toBeNull();
    expect(screen.getByText("4 resources")).toBeVisible();
    expect(
      mocks.request.mock.calls.filter(([path]) =>
        path.startsWith("/resources?"),
      ),
    ).toHaveLength(5);
    expect(writes()).toHaveLength(0);
  });

  it("combines type, status and search filters and preserves selection and filters in schedule links", async () => {
    const router = view("?q=Doctor&type=DOCTOR&status=PAUSED");
    await loaded();
    expect(
      within(directory())
        .getAllByRole("row")
        .filter((row) => row.hasAttribute("data-resource-id")),
    ).toHaveLength(1);
    fireEvent.click(
      within(resourceRow("Zara Doctor")).getByRole("button", {
        name: "Actions for Zara Doctor",
      }),
    );
    const link = screen.getByRole("link", { name: "Open Schedule & Slots" });
    const target = new URL(link.getAttribute("href")!, "https://localhost");
    expect(target.searchParams.get("resourceId")).toBe("doctor-b");
    expect(target.searchParams.get("returnTo")).toContain("status=PAUSED");
    expect(target.searchParams.get("returnTo")).toContain(
      "resourceId=doctor-b",
    );
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "missing" },
    });
    expect(screen.getByText("No matching resources")).toBeVisible();
    expect(router.state.location.search).toContain("q=missing");
  });

  it("validates and creates a machine with only supported fields and the fixed clinic", async () => {
    view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "+ Add resource" }));
    const form = screen.getByRole("dialog", { name: "Add resource" });
    fireEvent.click(within(form).getByRole("radio", { name: "Machine" }));
    expect(
      within(form).queryByRole("combobox", {
        name: "Assigned doctor (optional)",
      }),
    ).toBeNull();
    fireEvent.change(within(form).getByLabelText("Resource name"), {
      target: { value: "  New ECG  " },
    });
    fireEvent.change(
      within(form).getByLabelText("Average service time (minutes)"),
      { target: { value: "0" } },
    );
    fireEvent.click(
      within(form).getByRole("button", { name: "Create resource" }),
    );
    expect(writes()).toHaveLength(0);
    fireEvent.change(
      within(form).getByLabelText("Average service time (minutes)"),
      { target: { value: "25" } },
    );
    fireEvent.click(
      within(form).getByRole("button", { name: "Create resource" }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(JSON.parse(writes()[0][1].body)).toEqual({
      name: "New ECG",
      type: "MACHINE",
      status: "ONLINE",
      avgServiceMin: 25,
      clinicId: "clinic-main",
    });
    expect(resourceRow("New ECG")).toBeVisible();
  });

  it("prevents duplicate doctor choices and keeps the edited draft after an assignment conflict", async () => {
    view();
    await loaded();
    fireEvent.click(
      within(resourceRow("Zara Doctor")).getByRole("button", {
        name: "Edit service time for Zara Doctor",
      }),
    );
    const form = screen.getByRole("dialog", { name: "Edit resource" });
    await selectOption(
      within(form).getByRole("combobox", {
        name: "Assigned doctor (optional)",
      }),
      "Free Doctor",
      () => {
        expect(
          screen.queryByRole("option", { name: "Assigned Doctor" }),
        ).toBeNull();
        expect(
          screen.queryByRole("option", { name: "Clinic Admin" }),
        ).toBeNull();
      },
    );
    expect(within(form).queryByRole("radio", { name: "Doctor" })).toBeNull();
    fireEvent.click(
      within(form).getByRole("button", { name: "Review changes" }),
    );
    expect(writes()).toHaveLength(0);
    failSave = true;
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Save changes",
      }),
    );
    await screen.findByRole("alert");
    expect(
      within(form).getByRole("combobox", {
        name: "Assigned doctor (optional)",
        hidden: true,
      }),
    ).toHaveTextContent("Free Doctor");
    expect(resourceRow("Zara Doctor")).toBeInTheDocument();
    failSave = false;
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Save changes",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    const input = JSON.parse(writes()[1][1].body);
    expect(input.userId).toBe("user-b");
    expect(input).not.toHaveProperty("type");
    expect(input).not.toHaveProperty("clinicId");
  });

  it("requires confirmation to discard an unsaved form without writing", async () => {
    view();
    await loaded();
    fireEvent.click(
      within(resourceRow("ECG Machine")).getByRole("button", {
        name: "Edit service time for ECG Machine",
      }),
    );
    const form = screen.getByRole("dialog");
    fireEvent.change(within(form).getByLabelText("Resource name"), {
      target: { value: "Unsaved name" },
    });
    fireEvent.click(within(form).getByRole("button", { name: "Cancel" }));
    const confirm = screen.getByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", { name: "Keep editing" }),
    );
    expect(within(form).getByLabelText("Resource name")).toHaveValue(
      "Unsaved name",
    );
    fireEvent.click(within(form).getByRole("button", { name: "Cancel" }));
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Discard changes",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(writes()).toHaveLength(0);
  });

  it("updates status without sending duration or assignment changes", async () => {
    view();
    await loaded();
    fireEvent.click(
      within(resourceRow("Amina Doctor")).getByRole("button", {
        name: "Actions for Amina Doctor",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Change status" }));
    const form = screen.getByRole("dialog", { name: "Change resource status" });
    fireEvent.click(within(form).getByRole("button", { name: "Maintenance" }));
    expect(writes()).toHaveLength(0);
    fireEvent.click(screen.getByRole("button", { name: "Change status" }));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    expect(JSON.parse(writes()[0][1].body)).toEqual({ status: "MAINTENANCE" });
    expect(resourceRow("Amina Doctor")).toHaveTextContent("Maintenance");
  });

  it("confirms retirement, retains the resource after failure and shows the returned retired record on success", async () => {
    view();
    await loaded();
    fireEvent.click(
      within(resourceRow("ECG Machine")).getByRole("button", {
        name: "Actions for ECG Machine",
      }),
    );
    fireEvent.click(screen.getByRole("button", { name: "Retire Resource" }));
    expect(writes()).toHaveLength(0);
    failRetire = true;
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Retire Resource",
      }),
    );
    await screen.findByRole("alert");
    expect(resourceRow("ECG Machine")).toHaveTextContent("Online");
    failRetire = false;
    fireEvent.click(
      within(screen.getByRole("alertdialog")).getByRole("button", {
        name: "Retire Resource",
      }),
    );
    await waitFor(() => expect(screen.queryByRole("alertdialog")).toBeNull());
    expect(resourceRow("ECG Machine")).toHaveTextContent("Retired");
    expect(writes().every(([, options]) => options.method === "DELETE")).toBe(
      true,
    );
  });
});

it("keeps the catalog readable but disables mutations without configured resource grants", async () => {
  for (const action of ["create", "update", "delete"])
    denied.add(`${action}:resource`);
  denied.add("read:clinic_member");
  view();
  await loaded();
  expect(screen.getByRole("button", { name: "+ Add resource" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Edit service time for Zara Doctor" }),
  ).toBeDisabled();
  fireEvent.click(
    screen.getByRole("button", { name: "Actions for Zara Doctor" }),
  );
  expect(screen.getByRole("button", { name: "Edit resource" })).toBeDisabled();
  expect(screen.getByRole("button", { name: "Change status" })).toBeDisabled();
  expect(
    screen.getByRole("button", { name: "Retire Resource" }),
  ).toBeDisabled();
  expect(
    mocks.request.mock.calls.some(([path]) => path === "/clinic/members"),
  ).toBe(false);
  expect(writes()).toHaveLength(0);
});

it("disables submission if create permission disappears while a resource form is open", async () => {
  view();
  await loaded();
  fireEvent.click(screen.getByRole("button", { name: "+ Add resource" }));
  const dialog = screen.getByRole("dialog", { name: "Add resource" });
  denied.add("create:resource");
  fireEvent.change(
    within(dialog).getByRole("textbox", { name: /Resource name/ }),
    { target: { value: "Changed draft" } },
  );
  expect(
    within(dialog).getByRole("button", { name: "Create resource" }),
  ).toBeDisabled();
  expect(within(dialog).getByRole("button", { name: "Close" })).toBeEnabled();
  expect(writes()).toHaveLength(0);
});
