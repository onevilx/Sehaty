import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createMemoryRouter, Link, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { ApiError } from "../../api/api-client";
import AdminRolesPage from "./AdminRolesPage";
import type { AdminRolesResponse } from "./admin-roles.types";

const mocks = vi.hoisted(() => ({
  request: vi.fn(),
  hasPermission: vi.fn(),
  refreshUser: vi.fn(),
  user: { roles: ["admin"] },
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: mocks.user,
    hasPermission: mocks.hasPermission,
    refreshUser: mocks.refreshUser,
  }),
}));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
const readProfile = { id: "read-profile", action: "read", resource: "profile" };
const updateProfile = {
  id: "update-profile",
  action: "update",
  resource: "profile",
};
const readUser = { id: "read-user", action: "read", resource: "user" };
const deleteUser = { id: "delete-user", action: "delete", resource: "user" };
const permissions = [readProfile, updateProfile, readUser, deleteUser];
const response: AdminRolesResponse = {
  roles: [
    {
      id: "patient",
      name: "patient",
      permissions: [readProfile],
      permission_ids: [readProfile.id],
    },
    {
      id: "admin",
      name: "admin",
      permissions,
      permission_ids: permissions.map((p) => p.id),
    },
  ],
  permissions,
};
const checkbox = (name = "Patient: Update Profile") =>
  screen.getByRole("checkbox", { name, exact: true });
const writes = () =>
  mocks.request.mock.calls.filter(([, options]) => options?.method === "PATCH");
function mount() {
  const router = createMemoryRouter([
    {
      path: "/",
      element: (
        <>
          <AdminRolesPage />
          <Link to="/elsewhere">Leave page</Link>
        </>
      ),
    },
    { path: "/elsewhere", element: <h1>Another page</h1> },
  ]);
  render(<RouterProvider router={router} />);
  return router;
}
async function ready() {
  await screen.findByRole("checkbox", { name: "Patient: Read Profile" });
}
function review() {
  fireEvent.click(
    screen.getByRole("button", { name: "Review changes", exact: true }),
  );
}
function saveButton() {
  return within(screen.getByRole("dialog")).getByRole("button", {
    name: "Save changes",
    exact: true,
  });
}
function updated(ids: string[], name = "patient") {
  return {
    ...response.roles.find((r) => r.name === name)!,
    permission_ids: ids,
    permissions: permissions.filter((p) => ids.includes(p.id)),
  };
}

describe("AdminRolesPage", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    await i18n.changeLanguage("en");
    mocks.hasPermission.mockReturnValue(true);
    mocks.refreshUser.mockResolvedValue(undefined);
    mocks.user = { roles: ["admin"] };
    mocks.request.mockResolvedValue(response);
  });
  afterEach(cleanup);

  it("renders live grouped roles and newer User actions without inventing permissions", async () => {
    mount();
    await ready();
    expect(
      screen.getByRole("heading", { name: "Roles & Permissions" }),
    ).toBeInTheDocument();
    expect(checkbox("Patient: Read Profile")).toBeChecked();
    expect(checkbox()).not.toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: /^Users/ }));
    expect(checkbox("Patient: Read Users")).not.toBeChecked();
    expect(checkbox("Patient: Delete Users")).not.toBeChecked();
    expect(
      screen.queryByRole("checkbox", { name: /Create Users/ }),
    ).not.toBeInTheDocument();
  });

  it("edits locally, reviews additions and saves the complete set including IDs hidden by search", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(updated([readProfile.id, updateProfile.id]));
    mount();
    await ready();
    fireEvent.click(checkbox());
    expect(writes()).toHaveLength(0);
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Update" },
    });
    expect(
      screen.queryByRole("checkbox", { name: "Patient: Read Profile" }),
    ).not.toBeInTheDocument();
    review();
    expect(screen.getByRole("dialog")).toHaveTextContent("Profile · Update");
    fireEvent.click(saveButton());
    await screen.findByText("Patient permissions updated successfully.");
    expect(writes()).toEqual([
      [
        "/admin/roles/patient/permissions",
        {
          method: "PATCH",
          body: JSON.stringify({
            permission_ids: [readProfile.id, updateProfile.id],
          }),
        },
      ],
    ]);
    expect(checkbox()).toBeChecked();
  });

  it("reviews removals and saves an empty permitted non-admin selection", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(updated([]));
    mount();
    await ready();
    fireEvent.click(checkbox("Patient: Read Profile"));
    review();
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Permissions to remove",
    );
    fireEvent.click(saveButton());
    await screen.findByText("Patient permissions updated successfully.");
    expect(writes()[0][1].body).toBe(JSON.stringify({ permission_ids: [] }));
  });

  it("selects or clears a real group without clearing other hidden groups", async () => {
    mount();
    await ready();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Users" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Select all Users permissions" }),
    );
    expect(checkbox("Patient: Read Users")).toBeChecked();
    expect(checkbox("Patient: Delete Users")).toBeChecked();
    fireEvent.click(
      screen.getByRole("button", { name: "Clear Users permissions" }),
    );
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Profile" },
    });
    expect(checkbox("Patient: Read Profile")).toBeChecked();
    expect(writes()).toHaveLength(0);
  });

  it("bulk actions affect the complete group even when an action search hides some checkboxes", async () => {
    mount();
    await ready();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Delete" },
    });
    expect(
      screen.queryByRole("checkbox", { name: "Patient: Read Users" }),
    ).not.toBeInTheDocument();
    fireEvent.click(
      screen.getByRole("button", { name: "Select all Users permissions" }),
    );
    review();
    expect(screen.getByRole("dialog")).toHaveTextContent("Users · Read");
    expect(screen.getByRole("dialog")).toHaveTextContent("Users · Delete");
    expect(writes()).toHaveLength(0);
  });

  it("preserves failed drafts and retries the same permission set", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockRejectedValueOnce(new ApiError("Server unavailable", 500))
      .mockResolvedValueOnce(updated([readProfile.id, updateProfile.id]));
    mount();
    await ready();
    fireEvent.click(checkbox());
    review();
    fireEvent.click(saveButton());
    await screen.findByRole("alert");
    fireEvent.click(saveButton());
    await screen.findByText("Patient permissions updated successfully.");
    expect(writes()).toHaveLength(2);
    expect(writes()[0][1].body).toBe(writes()[1][1].body);
    expect(checkbox()).toBeChecked();
  });

  it("requires Admin confirmation then refreshes the caller's current access", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(
        updated([updateProfile.id, readUser.id, deleteUser.id], "admin"),
      );
    mocks.refreshUser.mockImplementation(async () => {
      mocks.hasPermission.mockImplementation(
        (action: string) => action === "read",
      );
    });
    mount();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Admin", exact: true }));
    fireEvent.click(checkbox("Admin: Read Profile"));
    review();
    expect(saveButton()).toBeDisabled();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "I confirm these Admin permission changes.",
      }),
    );
    fireEvent.click(saveButton());
    await waitFor(() => expect(mocks.refreshUser).toHaveBeenCalledOnce());
    await waitFor(() =>
      expect(checkbox("Admin: Update Profile")).toBeDisabled(),
    );
    expect(
      screen.getByText("Admin permissions updated successfully."),
    ).toBeInTheDocument();
  });

  it("does not refresh the caller's access when saving another role", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(updated([]));
    mount();
    await ready();
    fireEvent.click(checkbox("Patient: Read Profile"));
    review();
    fireEvent.click(saveButton());
    await screen.findByText("Patient permissions updated successfully.");
    expect(mocks.refreshUser).not.toHaveBeenCalled();
  });

  it("reports committed success separately from failed access refresh and pauses editing", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(
        updated([updateProfile.id, readUser.id, deleteUser.id], "admin"),
      );
    mocks.refreshUser.mockRejectedValue(new Error("Network unavailable"));
    mount();
    await ready();
    fireEvent.click(screen.getByRole("button", { name: "Admin", exact: true }));
    fireEvent.click(checkbox("Admin: Read Profile"));
    review();
    fireEvent.click(
      screen.getByRole("checkbox", {
        name: "I confirm these Admin permission changes.",
      }),
    );
    fireEvent.click(saveButton());
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Permissions were saved",
    );
    expect(
      screen.getByText("Admin permissions updated successfully."),
    ).toBeInTheDocument();
    expect(checkbox("Admin: Read Profile")).not.toBeChecked();
    expect(checkbox("Admin: Update Profile")).toBeDisabled();
    expect(writes()).toHaveLength(1);
  });

  it("makes the editor read-only without update role", async () => {
    mocks.hasPermission.mockImplementation(
      (action: string) => action === "read",
    );
    mount();
    await ready();
    expect(checkbox()).toBeDisabled();
    fireEvent.click(checkbox());
    expect(writes()).toHaveLength(0);
    expect(screen.getByRole("note")).toHaveTextContent(
      "Editing requires permission",
    );
  });

  it.each(["role", "permission"])(
    "denies access without read %s without fetching the catalog",
    (resource) => {
      mocks.hasPermission.mockImplementation(
        (action: string, target: string) =>
          !(action === "read" && target === resource),
      );
      mount();
      expect(screen.getByText("Access denied")).toBeInTheDocument();
      expect(mocks.request).not.toHaveBeenCalled();
    },
  );

  it("asks before dirty role switches and preserves edits when staying", async () => {
    mount();
    await ready();
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("button", { name: "Admin", exact: true }));
    expect(screen.getByRole("dialog")).toHaveTextContent(
      "Save changes before switching?",
    );
    fireEvent.click(screen.getByRole("button", { name: "Stay" }));
    expect(checkbox()).toBeChecked();
    fireEvent.click(screen.getByRole("button", { name: "Admin", exact: true }));
    fireEvent.click(
      screen.getByRole("button", { name: "Discard changes", exact: true }),
    );
    expect(
      screen.getByRole("heading", { name: "Admin", exact: true }),
    ).toBeInTheDocument();
    expect(writes()).toHaveLength(0);
  });

  it("saves the current role before completing a requested switch", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(updated([readProfile.id, updateProfile.id]));
    mount();
    await ready();
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("button", { name: "Admin", exact: true }));
    fireEvent.click(
      screen.getByRole("button", { name: "Save changes", exact: true }),
    );
    fireEvent.click(saveButton());
    await screen.findByRole("heading", { name: "Admin", exact: true });
    expect(writes()[0][0]).toBe("/admin/roles/patient/permissions");
  });

  it("discards only after confirmation and restores the last saved set", async () => {
    mount();
    await ready();
    fireEvent.click(checkbox());
    fireEvent.click(
      screen.getByRole("button", { name: "Discard", exact: true }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Cancel", exact: true }),
    );
    expect(checkbox()).toBeChecked();
    fireEvent.click(
      screen.getByRole("button", { name: "Discard", exact: true }),
    );
    fireEvent.click(
      screen.getByRole("button", { name: "Discard changes", exact: true }),
    );
    expect(checkbox()).not.toBeChecked();
    expect(writes()).toHaveLength(0);
  });

  it("guards in-app navigation and continues after discarding", async () => {
    const router = mount();
    await ready();
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("link", { name: "Leave page" }));
    expect(await screen.findByRole("dialog")).toHaveTextContent(
      "Save changes before leaving?",
    );
    expect(router.state.location.pathname).toBe("/");
    fireEvent.click(
      screen.getByRole("button", { name: "Discard changes", exact: true }),
    );
    await screen.findByText("Another page");
    expect(writes()).toHaveLength(0);
  });

  it("saves before completing blocked navigation", async () => {
    mocks.request
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce(updated([readProfile.id, updateProfile.id]));
    mount();
    await ready();
    fireEvent.click(checkbox());
    fireEvent.click(screen.getByRole("link", { name: "Leave page" }));
    await screen.findByRole("dialog");
    fireEvent.click(
      screen.getByRole("button", { name: "Save changes", exact: true }),
    );
    fireEvent.click(saveButton());
    await screen.findByText("Another page");
    expect(writes()).toHaveLength(1);
  });

  it("locks duplicate saves and modal dismissal while a write is pending", async () => {
    let finish!: (value: unknown) => void;
    mocks.request.mockResolvedValueOnce(response).mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    mount();
    await ready();
    fireEvent.click(checkbox());
    review();
    const button = saveButton();
    fireEvent.click(button);
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(writes()).toHaveLength(1);
    fireEvent.keyDown(screen.getByRole("dialog"), { key: "Escape" });
    expect(screen.getByRole("dialog")).toBeInTheDocument();
    finish(updated([readProfile.id, updateProfile.id]));
    await screen.findByText("Patient permissions updated successfully.");
  });

  it("retries a failed load and displays genuine empty roles", async () => {
    mocks.request
      .mockRejectedValueOnce(new Error("Offline"))
      .mockResolvedValueOnce({ roles: [], permissions: [] });
    mount();
    fireEvent.click(
      await screen.findByRole("button", { name: "Retry", exact: true }),
    );
    await screen.findByText("No roles or permissions available");
    expect(mocks.request).toHaveBeenCalledTimes(2);
  });

  it("clears an empty search without changing permissions", async () => {
    mount();
    await ready();
    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "nonexistent-module" },
    });
    expect(screen.getByText("No matching permissions")).toBeInTheDocument();
    fireEvent.click(
      screen
        .getAllByRole("button", { name: "Clear search", exact: true })
        .at(-1)!,
    );
    expect(checkbox("Patient: Read Profile")).toBeChecked();
    expect(writes()).toHaveLength(0);
  });
});
