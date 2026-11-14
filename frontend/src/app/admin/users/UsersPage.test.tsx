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
import { ApiError } from "../../../api/api-client";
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
import UsersPage from "./UsersPage";
import type { StaffRole } from "../shared/clinic.types";
import type { AdminUserListItem } from "./users.types";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../../components/layout/AdminLayout", () => ({
  useAdminClinic: () => ({ data: { id: "clinic-main" } }),
}));
const makeUser = (
  id: string,
  name: string,
  roles: AdminUserListItem["roles"] = ["patient"],
): AdminUserListItem => ({
  id,
  full_name: name,
  email: `${id}@example.test`,
  roles,
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  created_at: "2026-11-01T10:00:00Z",
});
let records: AdminUserListItem[];
let failMembers = false;
let failPage = 0;
let apiPageSize = 100;
let clinicRoles: Map<string, StaffRole>;
let failWrite: ApiError | null;
let failDetail = false;
let writeGate: Promise<void> | undefined;
const view = () => {
  const router = createMemoryRouter(
    [
      { path: "/admin/users", Component: UsersPage },
      { path: "/admin/roles", element: <h1>Role permissions destination</h1> },
      {
        path: "/admin/resources",
        element: <h1>Resource catalog destination</h1>,
      },
    ],
    { initialEntries: ["/admin/users"] },
  );
  render(<RouterProvider router={router} />);
  return router;
};
const loaded = () => screen.findByRole("region", { name: "People directory" });
const writes = () =>
  mocks.request.mock.calls.filter(
    ([, options]) => options?.method && options.method !== "GET",
  );
const oldScroll = HTMLElement.prototype.scrollIntoView;
beforeAll(() => {
  HTMLElement.prototype.scrollIntoView = vi.fn();
});
afterAll(() => {
  HTMLElement.prototype.scrollIntoView = oldScroll;
});
afterEach(cleanup);
beforeEach(async () => {
  await i18n.changeLanguage("en");
  records = [
    makeUser("sara", "Sara Benali"),
    makeUser("leila", "Leila Amrani", ["doctor", "admin"]),
    makeUser("nadia", "Nadia Bennani", ["receptionist"]),
  ];
  failMembers = false;
  failPage = 0;
  apiPageSize = 100;
  clinicRoles = new Map([["leila", "DOCTOR"]]);
  failWrite = null;
  failDetail = false;
  writeGate = undefined;
  const member = (id: string, staffRole: StaffRole) => ({
    id: `member-${id}`,
    staffRole,
    user: { id, fullName: records.find((user) => user.id === id)!.full_name },
  });
  mocks.request
    .mockReset()
    .mockImplementation(async (path: string, options?: RequestInit) => {
      if (options?.method) {
        if (writeGate) await writeGate;
        if (failWrite) throw failWrite;
        const body = options.body ? JSON.parse(String(options.body)) : {};
        if (path === "/clinic/members" && options.method === "POST") {
          const user = records.find((item) => item.email === body.email)!;
          clinicRoles.set(user.id, body.staffRole);
          user.roles = [body.staffRole.toLowerCase()];
          return member(user.id, body.staffRole);
        }
        const user = records.find(
          (item) => path === `/clinic/members/member-${item.id}`,
        );
        if (!user) throw new Error("Expected membership ID, not user ID");
        if (options.method === "DELETE") {
          clinicRoles.delete(user.id);
          user.roles = ["patient"];
          return { id: `member-${user.id}`, removed: true };
        }
        clinicRoles.set(user.id, body.staffRole);
        user.roles = [body.staffRole.toLowerCase()];
        return member(user.id, body.staffRole);
      }
      if (path === "/clinic/members") {
        if (failMembers) throw new Error("Members unavailable");
        return [...clinicRoles].map(([id, role]) => member(id, role));
      }
      if (path.startsWith("/admin/users?")) {
        const page = Number(
          new URLSearchParams(path.split("?")[1]).get("page"),
        );
        if (page === failPage) throw new Error("Failed page");
        return {
          items: records
            .slice((page - 1) * apiPageSize, page * apiPageSize)
            .map((user) => ({ ...user })),
          total: records.length,
          page,
          pageSize: apiPageSize,
        };
      }
      const user = records.find((item) => path === `/admin/users/${item.id}`);
      if (user) {
        if (failDetail) throw new Error("Details unavailable");
        return {
          ...user,
          connected_accounts: [],
          clinic_memberships: [
            {
              id: "foreign-membership",
              staff_role: "ADMIN",
              clinic: { id: "other-clinic", name: "Other clinic" },
            },
            ...(clinicRoles.has(user.id)
              ? [
                  {
                    id: `member-${user.id}`,
                    staff_role: clinicRoles.get(user.id),
                    clinic: { id: "clinic-main", name: "Current clinic" },
                  },
                ]
              : []),
          ],
        };
      }
      throw new Error(`Unexpected ${path}`);
    });
});
async function select(label: string, option: string) {
  fireEvent.keyDown(screen.getByRole("combobox", { name: label }), {
    key: "ArrowDown",
  });
  fireEvent.click(await screen.findByRole("option", { name: option }));
}
describe("Admin Users Figma directory", () => {
  it("reads every API page and filters across the complete directory", async () => {
    apiPageSize = 2;
    view();
    await loaded();
    expect(mocks.request).toHaveBeenCalledWith(
      "/admin/users?page=2&pageSize=100",
      expect.any(Object),
    );
    expect(screen.getByText("3 users")).toBeVisible();
    await select("Application roles", "Receptionist");
    expect(screen.getByText("Nadia Bennani")).toBeVisible();
    expect(screen.queryByText("Sara Benali")).toBeNull();
    expect(screen.getByText("1 user")).toBeVisible();
    expect(writes()).toHaveLength(0);
  });
  it("searches by name or email and sorts the full results", async () => {
    view();
    await loaded();
    const names = () =>
      within(screen.getByRole("table"))
        .getAllByRole("button", { name: /^View details/ })
        .map((button) => button.textContent);
    expect(names()[0]).toContain("Leila Amrani");
    await select("Sort users", "Name Z–A");
    expect(names()[0]).toContain("Sara Benali");
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "  leila@  " },
    });
    expect(names()).toHaveLength(1);
    expect(names()[0]).toContain("Leila Amrani");
    expect(writes()).toHaveLength(0);
  });
  it("filters membership from clinic members, independently of application roles", async () => {
    view();
    await loaded();
    await select("Clinic membership", "Clinic members");
    expect(screen.getByText("Leila Amrani")).toBeVisible();
    expect(screen.queryByText("Nadia Bennani")).toBeNull();
    await select("Clinic membership", "Not a member");
    expect(screen.getByText("Nadia Bennani")).toBeVisible();
    expect(screen.queryByText("Leila Amrani")).toBeNull();
  });
  it("shows unknown membership after a member read failure without hiding accounts", async () => {
    failMembers = true;
    view();
    await loaded();
    await screen.findByText("Clinic membership is unavailable.");
    expect(
      screen.getByRole("combobox", { name: "Clinic membership" }),
    ).toBeDisabled();
    expect(screen.getAllByText("Unavailable")).toHaveLength(3);
    expect(screen.queryByText("Not a member")).toBeNull();
  });
  it("does not publish a partial directory when a later API page fails and supports retry", async () => {
    apiPageSize = 2;
    failPage = 2;
    view();
    await screen.findByText("Could not load users");
    expect(screen.queryByText("Sara Benali")).toBeNull();
    failPage = 0;
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await loaded();
    expect(screen.getByText("3 users")).toBeVisible();
  });
  it("opens the details drawer with current clinic membership and links role permissions and doctor resources", async () => {
    view();
    await loaded();
    const origin = screen.getByRole("button", {
      name: "View details for Leila Amrani",
    });
    origin.focus();
    fireEvent.click(origin);
    const drawer = await screen.findByRole("dialog", { name: "User details" });
    await within(drawer).findByText("Member");
    expect(
      within(drawer).getByText("Doctor", { selector: "dd" }),
    ).toBeVisible();
    expect(
      within(drawer).getByRole("button", { name: "Manage clinic role" }),
    ).toBeEnabled();
    expect(
      within(drawer).getByRole("button", { name: "Edit user" }),
    ).toBeDisabled();
    expect(
      within(drawer).getByRole("link", { name: "Role permissions" }),
    ).toHaveAttribute("href", "/admin/roles");
    expect(
      within(drawer).getByRole("link", { name: "Doctor resources" }),
    ).toHaveAttribute("href", "/admin/resources?type=DOCTOR");
    expect(screen.queryByRole("button", { name: "+ Add user" })).toBeNull();
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Close details" }),
    );
    await waitFor(() => expect(origin).toHaveFocus());
    expect(writes()).toHaveLength(0);
  });
  it("paginates the complete filtered directory without fetching or dropping accounts", async () => {
    records = Array.from({ length: 21 }, (_, i) =>
      makeUser(`user-${i}`, `User ${String(i).padStart(2, "0")}`),
    );
    clinicRoles.clear();
    view();
    await loaded();
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    expect(screen.getByText("User 20")).toBeVisible();
    expect(screen.queryByText("User 00")).toBeNull();
    expect(screen.getByRole("button", { name: "Next" })).toBeDisabled();
    expect(
      mocks.request.mock.calls.filter(([url]) =>
        url.startsWith("/admin/users?"),
      ),
    ).toHaveLength(1);
  });
});

async function openAccount(name: string) {
  fireEvent.click(
    screen.getByRole("button", { name: `View details for ${name}` }),
  );
  const drawer = await screen.findByRole("dialog", { name: "User details" });
  await within(drawer).findByText(name);
  await waitFor(() =>
    expect(
      within(drawer).getByRole("button", {
        name: /^(Manage|Assign) clinic role$/,
      }),
    ).toBeEnabled(),
  );
  return drawer;
}
async function editClinicRole(name: string, role: string) {
  const drawer = await openAccount(name);
  fireEvent.click(
    within(drawer).getByRole("button", {
      name: /^(Manage|Assign) clinic role$/,
    }),
  );
  if (role !== "Doctor") await select("Clinic role", role);
  return drawer;
}
describe("Registered account clinic role workflow", () => {
  it("assigns an existing registered account to the clinic and refreshes its application role", async () => {
    view();
    await loaded();
    const drawer = await editClinicRole("Sara Benali", "Doctor");
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Save clinic role" }),
    );
    await screen.findByText("Clinic role saved. Application access updated.");
    expect(writes()).toEqual([
      [
        "/clinic/members",
        {
          method: "POST",
          body: JSON.stringify({
            email: "sara@example.test",
            staffRole: "DOCTOR",
          }),
        },
      ],
    ]);
    expect(
      within(drawer).getByText("Doctor", { selector: "dd" }),
    ).toBeVisible();
    expect(
      within(drawer).getByRole("button", { name: "Remove from clinic" }),
    ).toBeEnabled();
    expect(
      within(drawer).getByRole("link", { name: "Doctor resources" }),
    ).toBeVisible();
    expect(records.find((user) => user.id === "sara")!.roles).toEqual([
      "doctor",
    ]);
  });
  it("changes staff and application role through the membership ID", async () => {
    view();
    await loaded();
    const drawer = await editClinicRole("Leila Amrani", "Receptionist");
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Save clinic role" }),
    );
    await screen.findByText("Clinic role saved. Application access updated.");
    expect(writes()[0]).toEqual([
      "/clinic/members/member-leila",
      { method: "PATCH", body: JSON.stringify({ staffRole: "RECEPTIONIST" }) },
    ]);
    expect(
      within(drawer).getByText("Receptionist", { selector: "dd" }),
    ).toBeVisible();
    expect(records.find((user) => user.id === "leila")!.roles).toEqual([
      "receptionist",
    ]);
    expect(
      within(drawer).queryByRole("link", { name: "Doctor resources" }),
    ).toBeNull();
  });
  it("cancels removal without writing, then removes membership while retaining the account", async () => {
    view();
    await loaded();
    const drawer = await openAccount("Leila Amrani");
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Remove from clinic" }),
    );
    let confirm = await screen.findByRole("alertdialog");
    expect(confirm).toHaveTextContent(
      "Their account stays and becomes Patient",
    );
    fireEvent.click(within(confirm).getByRole("button", { name: "Cancel" }));
    expect(writes()).toHaveLength(0);
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Remove from clinic" }),
    );
    confirm = await screen.findByRole("alertdialog");
    fireEvent.click(
      within(confirm).getByRole("button", { name: "Remove from clinic" }),
    );
    await screen.findByText(
      "Membership removed. The account remains as Patient.",
    );
    expect(writes()).toEqual([
      ["/clinic/members/member-leila", { method: "DELETE" }],
    ]);
    expect(within(drawer).getByText("Not a member")).toBeVisible();
    expect(records.find((user) => user.id === "leila")!.roles).toEqual([
      "patient",
    ]);
    expect(records).toHaveLength(3);
  });
  it.each(["role", "remove"])(
    "retains the backend final-admin protection for %s changes",
    async (kind) => {
      clinicRoles.set("leila", "ADMIN");
      records.find((user) => user.id === "leila")!.roles = ["admin"];
      failWrite = new ApiError(
        "Cannot remove or demote the final clinic admin",
        409,
      );
      view();
      await loaded();
      const drawer =
        kind === "role"
          ? await editClinicRole("Leila Amrani", "Receptionist")
          : await openAccount("Leila Amrani");
      fireEvent.click(
        within(drawer).getByRole("button", {
          name: kind === "role" ? "Save clinic role" : "Remove from clinic",
        }),
      );
      const review = await screen.findByRole("alertdialog");
      fireEvent.click(
        within(review).getByRole("button", {
          name: kind === "role" ? "Confirm role change" : "Remove from clinic",
        }),
      );
      await screen.findByText("Cannot remove or demote the final clinic admin");
      await waitFor(() => expect(drawer).toHaveAttribute("aria-describedby"));
      expect(records.find((user) => user.id === "leila")!.roles).toEqual([
        "admin",
      ]);
      if (kind === "role")
        expect(
          within(drawer).getByRole("combobox", { name: "Clinic role" }),
        ).toHaveTextContent("Receptionist");
      expect(
        screen.queryByText("Clinic role saved. Application access updated."),
      ).toBeNull();
    },
  );
  it("protects a draft when closing or navigating to role permissions", async () => {
    const router = view();
    await loaded();
    const drawer = await editClinicRole("Leila Amrani", "Receptionist");
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Close details" }),
    );
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Stay here",
      }),
    );
    expect(
      within(drawer).getByRole("combobox", { name: "Clinic role" }),
    ).toHaveTextContent("Receptionist");
    fireEvent.click(
      within(drawer).getByRole("link", { name: "Role permissions" }),
    );
    expect(router.state.location.pathname).toBe("/admin/users");
    fireEvent.click(
      within(await screen.findByRole("alertdialog")).getByRole("button", {
        name: "Discard and continue",
      }),
    );
    await screen.findByRole("heading", {
      name: "Role permissions destination",
    });
    expect(writes()).toHaveLength(0);
  });
  it("requires a successful refresh after a committed assignment whose detail read fails", async () => {
    view();
    await loaded();
    const drawer = await editClinicRole("Sara Benali", "Doctor");
    failDetail = true;
    fireEvent.click(
      within(drawer).getByRole("button", { name: "Save clinic role" }),
    );
    await screen.findByText("Could not load this account");
    await waitFor(() =>
      expect(
        within(drawer).getByRole("button", { name: "Assign clinic role" }),
      ).toBeDisabled(),
    );
    expect(writes()).toHaveLength(1);
    failDetail = false;
    fireEvent.click(within(drawer).getByRole("button", { name: "Retry" }));
    await waitFor(() =>
      expect(
        within(drawer).getByRole("button", { name: "Manage clinic role" }),
      ).toBeEnabled(),
    );
    expect(writes()).toHaveLength(1);
  });
});

it("prevents duplicate staff saves and closing during a request", async () => {
  view();
  await loaded();
  const drawer = await editClinicRole("Sara Benali", "Doctor");
  let release!: () => void;
  writeGate = new Promise((resolve) => {
    release = resolve;
  });
  const form = within(drawer).getByRole("form", { name: "Manage clinic role" });
  fireEvent.submit(form);
  fireEvent.submit(form);
  expect(writes()).toHaveLength(1);
  expect(
    within(drawer).getByRole("button", { name: "Close details" }),
  ).toBeDisabled();
  await act(async () => release());
  await screen.findByText("Clinic role saved. Application access updated.");
  expect(writes()).toHaveLength(1);
});
