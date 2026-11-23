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
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  expect,
  it,
  vi,
} from "vitest";
import { ApiError } from "../../../api/api-client";
import i18n from "../../../i18n";
import type { ClinicMember, Resource } from "../shared/clinic.types";
import ClinicStaffPage from "./ClinicStaffPage";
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
    data: { id: "clinic-main", name: "Sehaty" },
    loading: false,
    error: false,
  }),
}));
let members: ClinicMember[], resources: Resource[];
let failMembers = false,
  failResources = false,
  failAfterWrite = false;
let failWrite: ApiError | null, gate: Promise<void> | undefined;
const member = (id: string, staffRole: string): ClinicMember => ({
  id: `membership-${id}`,
  staffRole,
  user: {
    id,
    fullName:
      id === "doctor"
        ? "Leila Amrani"
        : id === "admin"
          ? "Clinic Admin"
          : "Sara Benali",
    email: `${id}@example.test`,
  },
});
const patient = {
  id: "patient",
  full_name: "Sara Benali",
  email: "patient@example.test",
};
const view = () => {
  const router = createMemoryRouter(
    [
      { path: "/admin/organizations", Component: ClinicStaffPage },
      { path: "/admin/roles", element: <h1>Permissions destination</h1> },
    ],
    { initialEntries: ["/admin/organizations"] },
  );
  render(<RouterProvider router={router} />);
  return router;
};
const loaded = () =>
  screen.findByRole("region", { name: "Clinic staff directory" });
const writes = () => mocks.request.mock.calls.filter(([, o]) => o?.method);
const oldScroll = HTMLElement.prototype.scrollIntoView;
beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterAll(() => {
  HTMLElement.prototype.scrollIntoView = oldScroll;
});
afterEach(cleanup);
beforeEach(async () => {
  denied.clear();
  await i18n.changeLanguage("en");
  members = [member("admin", "ADMIN"), member("doctor", "DOCTOR")];
  resources = [
    {
      id: "doctor-resource",
      clinicId: "clinic-main",
      userId: "doctor",
      name: "Consultation",
      type: "DOCTOR",
      status: "ONLINE",
      avgServiceMin: 15,
    },
  ];
  failMembers = false;
  failResources = false;
  failAfterWrite = false;
  failWrite = null;
  gate = undefined;
  mocks.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (options?.method) {
        if (gate) await gate;
        if (failWrite) throw failWrite;
        const body = options.body ? JSON.parse(String(options.body)) : {};
        if (options.method === "POST") {
          expect(path).toBe("/clinic/members");
          expect(body.email).toBe(patient.email);
          members.push(member("patient", body.staffRole));
        } else {
          const found = members.find((m) => path === `/clinic/members/${m.id}`);
          if (!found) throw Error("Membership ID required");
          if (options.method === "DELETE")
            members = members.filter((m) => m.id !== found.id);
          else found.staffRole = body.staffRole;
        }
        if (failAfterWrite) failMembers = true;
        return {};
      }
      if (path === "/clinic/members") {
        if (failMembers) throw new ApiError("Unavailable", 503);
        return structuredClone(members);
      }
      const q = new URLSearchParams(path.split("?")[1]);
      const page = Number(q.get("page"));
      if (path.startsWith("/resources?")) {
        if (failResources) throw Error("Resource failure");
        const all = resources.filter((r) =>
          q.get("status") === "RETIRED"
            ? r.status === "RETIRED"
            : r.status !== "RETIRED",
        );
        return {
          items: all.slice(page - 1, page),
          total: all.length,
          page,
          pageSize: 1,
        };
      }
      if (path.startsWith("/admin/users?")) {
        const all = [
          patient,
          ...members.map((m) => ({
            id: m.user.id,
            full_name: m.user.fullName,
            email: m.user.email,
          })),
        ].filter((u) => u.email === q.get("q"));
        return { items: all, total: all.length, page, pageSize: 100 };
      }
      throw Error(path);
    });
});
async function select(label: string, option: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), {
    key: "ArrowDown",
  });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}
async function open(name = "Leila Amrani") {
  fireEvent.click(
    screen.getByRole("button", { name: `View staff details for ${name}` }),
  );
  return screen.findByRole("dialog", { name: "Staff details" });
}
async function edit(name = "Leila Amrani") {
  const drawer = await open(name);
  fireEvent.click(
    within(drawer).getByRole("button", { name: "Change Clinic Role" }),
  );
  const editor = await screen.findByRole("dialog", {
    name: "Change clinic role",
  });
  fireEvent.click(within(editor).getByRole("radio", { name: /^Receptionist/ }));
  fireEvent.click(
    within(editor).getByRole("button", { name: "Review change" }),
  );
  return editor;
}
async function lookup(email = "patient@example.test") {
  fireEvent.click(screen.getByRole("button", { name: "+ Add Staff" }));
  const drawer = await screen.findByRole("dialog", {
    name: "Add Clinic Staff",
  });
  fireEvent.change(
    within(drawer).getByRole("textbox", { name: "Account Email" }),
    { target: { value: email } },
  );
  fireEvent.click(within(drawer).getByRole("button", { name: "Find account" }));
  return drawer;
}
it("reads all resource pages and retired links, scopes clinic and filters the complete roster", async () => {
  resources.push(
    { ...resources[0], id: "foreign", clinicId: "foreign", userId: "admin" },
    { ...resources[0], id: "retired", userId: "admin", status: "RETIRED" },
  );
  view();
  await loaded();
  expect(mocks.request.mock.calls.some(([p]) => p.includes("page=2"))).toBe(
    true,
  );
  await select("Resource assignment", "Assigned");
  expect(screen.getByText("Clinic Admin")).toBeVisible();
  await select("Clinic role", "Administrator");
  expect(screen.queryByText("Leila Amrani")).toBeNull();
  expect(writes()).toHaveLength(0);
});
it("shows first-admin bootstrap and empty search without invented records", async () => {
  members = members.slice(0, 1);
  view();
  await loaded();
  expect(screen.getByText("Your clinic team starts here.")).toBeVisible();
  fireEvent.change(screen.getByRole("searchbox"), {
    target: { value: "missing" },
  });
  await screen.findByText("No staff match your filters");
  fireEvent.click(screen.getByRole("button", { name: "Clear filters" }));
  await loaded();
});
it("shows unknown assignments after resource failure and blocks unsafe removal", async () => {
  failResources = true;
  view();
  await loaded();
  expect(screen.getAllByText("Unavailable")).toHaveLength(2);
  expect(
    screen.getByRole("combobox", { name: "Resource assignment" }),
  ).toBeDisabled();
  const drawer = await open();
  fireEvent.click(
    within(drawer).getByRole("button", { name: "Remove from Clinic" }),
  );
  await screen.findByRole("alertdialog", { name: "Changes weren’t saved" });
  expect(writes()).toHaveLength(0);
});
it("retries membership read failure", async () => {
  failMembers = true;
  view();
  await screen.findByText("Couldn’t load clinic staff");
  expect(screen.queryByText("Leila Amrani")).toBeNull();
  failMembers = false;
  fireEvent.click(screen.getByRole("button", { name: "Retry" }));
  await loaded();
});
it("links existing Users and Roles pages and the assigned resource", async () => {
  view();
  await loaded();
  const d = await open();
  expect(
    within(d).getByRole("link", { name: "Open Users directory" }),
  ).toHaveAttribute("href", "/admin/users");
  expect(
    within(d).getByRole("link", { name: "View role permissions" }),
  ).toHaveAttribute("href", "/admin/roles");
  expect(
    within(d).getByRole("link", { name: "Open Resources Catalog" }),
  ).toHaveAttribute(
    "href",
    "/admin/resources?type=DOCTOR&status=ONLINE&resourceId=doctor-resource",
  );
});
it("finds an existing account, validates its role and POSTs membership only", async () => {
  view();
  await loaded();
  const d = await lookup(" PATIENT@EXAMPLE.TEST ");
  await within(d).findByText("Sara Benali");
  fireEvent.click(within(d).getByRole("button", { name: "Add Staff" }));
  await within(d).findByText("Choose a clinic role.");
  fireEvent.click(within(d).getByRole("radio", { name: /^Doctor/ }));
  fireEvent.click(within(d).getByRole("button", { name: "Add Staff" }));
  await screen.findByText("Staff member added.");
  expect(writes()).toEqual([
    [
      "/clinic/members",
      {
        method: "POST",
        body: JSON.stringify({ email: patient.email, staffRole: "DOCTOR" }),
      },
    ],
  ]);
});
it("shows account-not-found without creating an account", async () => {
  view();
  await loaded();
  await lookup("missing@example.test");
  await screen.findByRole("alertdialog", { name: "Account not found" });
  expect(writes()).toHaveLength(0);
});
it("detects duplicate membership and opens the existing member", async () => {
  view();
  await loaded();
  await lookup("doctor@example.test");
  const warning = await screen.findByRole("alertdialog", {
    name: "Already a clinic member",
  });
  fireEvent.click(
    within(warning).getByRole("button", { name: "Staff details" }),
  );
  await screen.findByRole("dialog", { name: "Staff details" });
  expect(writes()).toHaveLength(0);
});
it("PATCHes the membership ID after confirmation", async () => {
  resources = [];
  view();
  await loaded();
  await edit();
  const confirmation = await screen.findByRole("alertdialog", {
    name: "Confirm role change",
  });
  expect(writes()).toHaveLength(0);
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Save Changes" }),
  );
  await screen.findByText("Clinic role updated.");
  expect(writes()).toEqual([
    [
      "/clinic/members/membership-doctor",
      { method: "PATCH", body: JSON.stringify({ staffRole: "RECEPTIONIST" }) },
    ],
  ]);
});
it("cancels then removes membership without deleting an account or resource", async () => {
  resources = [];
  view();
  await loaded();
  const d = await open();
  fireEvent.click(
    within(d).getByRole("button", { name: "Remove from Clinic" }),
  );
  let warning = await screen.findByRole("alertdialog", {
    name: "Remove from clinic?",
  });
  fireEvent.click(within(warning).getByRole("button", { name: "Cancel" }));
  expect(writes()).toHaveLength(0);
  fireEvent.click(
    within(d).getByRole("button", { name: "Remove from Clinic" }),
  );
  warning = await screen.findByRole("alertdialog");
  fireEvent.click(
    within(warning).getByRole("button", { name: "Remove Member" }),
  );
  await screen.findByText(
    "Membership removed. The account remains as Patient.",
  );
  expect(writes()).toEqual([
    ["/clinic/members/membership-doctor", { method: "DELETE" }],
  ]);
});
it.each(["role", "remove"])(
  "protects assigned doctors from %s including retired resources",
  async (kind) => {
    resources[0].status = "RETIRED";
    view();
    await loaded();
    if (kind === "role") await edit();
    else {
      const d = await open();
      fireEvent.click(
        within(d).getByRole("button", { name: "Remove from Clinic" }),
      );
    }
    const warning = await screen.findByRole("alertdialog", {
      name: "Review the assigned resource",
    });
    expect(
      within(warning).getByRole("link", { name: "Open Resource" }),
    ).toHaveAttribute("href", expect.stringContaining("status=RETIRED"));
    expect(writes()).toHaveLength(0);
  },
);
it.each(["role", "remove"])(
  "protects the final administrator from %s",
  async (kind) => {
    view();
    await loaded();
    if (kind === "role") await edit("Clinic Admin");
    else {
      const d = await open("Clinic Admin");
      fireEvent.click(
        within(d).getByRole("button", { name: "Remove from Clinic" }),
      );
    }
    await screen.findByRole("alertdialog", {
      name: "Keep one clinic Administrator",
    });
    expect(writes()).toHaveLength(0);
  },
);
it("rechecks assignments before committing a reviewed role change", async () => {
  const r = resources[0];
  resources = [];
  view();
  await loaded();
  await edit();
  const confirmation = await screen.findByRole("alertdialog", {
    name: "Confirm role change",
  });
  resources = [r];
  fireEvent.click(
    within(confirmation).getByRole("button", { name: "Save Changes" }),
  );
  await screen.findByRole("alertdialog", {
    name: "Review the assigned resource",
  });
  expect(writes()).toHaveLength(0);
});
it("preserves role drafts and surfaces permission denial", async () => {
  resources = [];
  failWrite = new ApiError("Forbidden", 403);
  view();
  await loaded();
  const editor = await edit();
  fireEvent.click(
    within(await screen.findByRole("alertdialog")).getByRole("button", {
      name: "Save Changes",
    }),
  );
  const warning = await screen.findByRole("alertdialog", {
    name: "You can’t make this change",
  });
  fireEvent.click(within(warning).getByRole("button", { name: "Cancel" }));
  expect(
    within(editor).getByRole("radio", { name: /^Receptionist/ }),
  ).toBeChecked();
  expect(writes()).toHaveLength(1);
});
it("requires successful refresh after commit without repeating POST", async () => {
  view();
  await loaded();
  const d = await lookup();
  await within(d).findByText("Sara Benali");
  fireEvent.click(within(d).getByRole("radio", { name: /^Doctor/ }));
  failAfterWrite = true;
  fireEvent.click(within(d).getByRole("button", { name: "Add Staff" }));
  const warning = await screen.findByRole("alertdialog", {
    name: "Couldn’t load clinic staff",
  });
  expect(writes()).toHaveLength(1);
  failMembers = false;
  fireEvent.click(within(warning).getByRole("button", { name: "Retry" }));
  await screen.findByText("Staff member added.");
  expect(writes()).toHaveLength(1);
});
it("guards drafts on close and navigation", async () => {
  resources = [];
  const router = view();
  await loaded();
  const d = await open();
  fireEvent.click(
    within(d).getByRole("button", { name: "Change Clinic Role" }),
  );
  const editor = await screen.findByRole("dialog", {
    name: "Change clinic role",
  });
  fireEvent.click(within(editor).getByRole("radio", { name: /^Receptionist/ }));
  fireEvent.click(within(editor).getByRole("button", { name: "Close" }));
  let warning = await screen.findByRole("alertdialog", {
    name: "Discard staff changes?",
  });
  fireEvent.click(
    within(warning).getByRole("button", { name: "Keep editing" }),
  );
  await act(async () => {
    void router.navigate("/admin/roles");
  });
  warning = await screen.findByRole("alertdialog", {
    name: "Discard staff changes?",
  });
  fireEvent.click(
    within(warning).getByRole("button", { name: "Discard changes" }),
  );
  await screen.findByRole("heading", { name: "Permissions destination" });
  expect(writes()).toHaveLength(0);
});
it("locks duplicate saves and closing during requests", async () => {
  view();
  await loaded();
  const d = await lookup();
  await within(d).findByText("Sara Benali");
  fireEvent.click(within(d).getByRole("radio", { name: /^Doctor/ }));
  let release!: () => void;
  gate = new Promise((resolve) => {
    release = resolve;
  });
  const button = within(d).getByRole("button", { name: "Add Staff" });
  fireEvent.click(button);
  fireEvent.click(button);
  await waitFor(() => expect(writes()).toHaveLength(1));
  expect(within(d).getByRole("button", { name: "Close" })).toBeDisabled();
  await act(async () => release());
  await screen.findByText("Staff member added.");
  expect(writes()).toHaveLength(1);
});

it("keeps member details available while disabling staff create/update/delete without grants", async () => {
  for (const action of ["create", "update", "delete"])
    denied.add(`${action}:clinic_member`);
  view();
  await loaded();
  expect(screen.getByRole("button", { name: "+ Add Staff" })).toBeDisabled();
  const drawer = await open();
  expect(
    within(drawer).getByRole("button", { name: "Change Clinic Role" }),
  ).toBeDisabled();
  expect(
    within(drawer).getByRole("button", { name: "Remove from Clinic" }),
  ).toBeDisabled();
  expect(writes()).toHaveLength(0);
});
