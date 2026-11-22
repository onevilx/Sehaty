import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminUserDetail } from "./admin-users.types";
import AdminUserDetailPanel from "./AdminUserDetailPanel";
import i18n from "../../i18n";

const mocks = vi.hoisted(() => ({
  authenticatedRequest: vi.fn(),
  onClose: vi.fn(),
  onUserUpdated: vi.fn(),
  onUserDeleted: vi.fn(),
  hasPermission: vi.fn(),
  refreshUser: vi.fn(),
  currentUserId: "admin-actor",
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: mocks.currentUserId, locale: "en" },
    hasPermission: mocks.hasPermission,
    refreshUser: mocks.refreshUser,
  }),
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

const receptionist: AdminUserDetail = {
  id: "user-1",
  email: "sara@example.com",
  full_name: "Sara Benali",
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  roles: ["receptionist"],
  created_at: "2026-11-01T10:00:00.000Z",
  connected_accounts: ["google"],
  clinic_memberships: [
    {
      id: "member-1",
      staff_role: "RECEPTIONIST",
      clinic: {
        id: "clinic-main",
        name: "Sehaty — Maârif, Casablanca",
      },
    },
  ],
};

function renderPanel() {
  return render(
    <AdminUserDetailPanel
      userId="user-1"
      onClose={mocks.onClose}
      onUserUpdated={mocks.onUserUpdated}
      onUserDeleted={mocks.onUserDeleted}
    />,
  );
}

describe("AdminUserDetailPanel", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    await i18n.changeLanguage("en");
    mocks.currentUserId = "admin-actor";
    mocks.hasPermission.mockReturnValue(false);
    mocks.refreshUser.mockResolvedValue(undefined);
  });

  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
  });

  it("shows account roles and clinic membership without editing controls", async () => {
    mocks.authenticatedRequest.mockResolvedValueOnce(receptionist);

    renderPanel();

    expect(await screen.findByText("sara@example.com")).toBeInTheDocument();
    expect(screen.getByText("Roles").nextElementSibling).toHaveTextContent(
      "Reception",
    );
    expect(
      screen.getByText("Clinic membership").nextElementSibling,
    ).toHaveTextContent("Sehaty — Maârif, Casablanca — Reception");
    expect(screen.queryByLabelText("Staff role")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save role" }),
    ).not.toBeInTheDocument();
    expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(1);
    expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
      "/admin/users/user-1",
    );
  });

  it("closes the read-only details panel", async () => {
    mocks.authenticatedRequest.mockResolvedValueOnce(receptionist);

    renderPanel();

    fireEvent.click(await screen.findByRole("button", { name: "Close" }));

    expect(mocks.onClose).toHaveBeenCalledTimes(1);
  });

  it("forwards successful deletion to the parent without treating it as a profile update", async () => {
    mocks.hasPermission.mockImplementation(
      (action: string, resource: string) =>
        action === "delete" && resource === "user",
    );
    mocks.authenticatedRequest
      .mockResolvedValueOnce({
        ...receptionist,
        roles: ["patient"],
        clinic_memberships: [],
      })
      .mockResolvedValueOnce(undefined);
    renderPanel();
    fireEvent.click(
      await screen.findByRole("button", { name: "Delete account" }),
    );
    const dialog = await screen.findByRole("alertdialog");
    fireEvent.click(within(dialog).getByRole("button", { name: "Delete account" }));
    await waitFor(() =>
      expect(mocks.onUserDeleted).toHaveBeenCalledWith(receptionist.id),
    );
    expect(mocks.onUserUpdated).not.toHaveBeenCalled();
    expect(mocks.refreshUser).not.toHaveBeenCalled();
  });

  it("hides account deletion when viewing the caller's own account", async () => {
    mocks.currentUserId = receptionist.id;
    mocks.hasPermission.mockImplementation(
      (action: string, resource: string) =>
        action === "delete" && resource === "user",
    );
    mocks.authenticatedRequest.mockResolvedValueOnce(receptionist);
    renderPanel();
    await screen.findByText("sara@example.com");
    expect(
      screen.queryByRole("button", { name: "Delete account" }),
    ).not.toBeInTheDocument();
  });

  it.each(["read:role", "read:permission", "update:user", "update:role"])(
    "hides the role editor without %s",
    async (missing) => {
      mocks.hasPermission.mockImplementation(
        (action: string, resource: string) =>
          `${action}:${resource}` !== missing,
      );
      mocks.authenticatedRequest.mockResolvedValueOnce(receptionist);
      renderPanel();
      await screen.findByText("sara@example.com");
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
      if (missing === "update:user") {
        expect(
          screen.queryByRole("form", { name: "Edit user profile" }),
        ).not.toBeInTheDocument();
      } else {
        expect(
          screen.getByRole("form", { name: "Edit user profile" }),
        ).toBeInTheDocument();
      }
      expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(1);
    },
  );

  it.each([false, true])(
    "updates details and the parent after saving (editing own account: %s)",
    async (self) => {
      mocks.hasPermission.mockReturnValue(true);
      mocks.currentUserId = self ? receptionist.id : "admin-actor";
      const updated: AdminUserDetail = {
        ...receptionist,
        roles: ["receptionist", "doctor"],
      };
      mocks.authenticatedRequest
        .mockResolvedValueOnce(receptionist)
        .mockResolvedValueOnce({
          roles: [
            {
              id: "role-receptionist",
              name: "receptionist",
              permissions: [],
              permission_ids: [],
            },
            {
              id: "role-doctor",
              name: "doctor",
              permissions: [],
              permission_ids: [],
            },
          ],
          permissions: [],
        })
        .mockResolvedValueOnce(updated);
      renderPanel();
      fireEvent.click(await screen.findByRole("checkbox", { name: "Doctor" }));
      fireEvent.click(screen.getByRole("button", { name: "Save roles" }));
      await waitFor(() =>
        expect(mocks.onUserUpdated).toHaveBeenCalledWith(updated),
      );
      expect(screen.getByText("Roles").nextElementSibling).toHaveTextContent(
        "Reception, Doctor",
      );
      expect(mocks.refreshUser).toHaveBeenCalledTimes(self ? 1 : 0);
      expect(screen.getByRole("status")).toHaveTextContent(
        "User roles updated successfully.",
      );
    },
  );

  it.each([false, true])(
    "updates the profile and parent, applying language only to the caller's own account (self: %s)",
    async (self) => {
      mocks.currentUserId = self ? receptionist.id : "admin-actor";
      mocks.hasPermission.mockImplementation(
        (action: string, resource: string) =>
          action === "update" && resource === "user",
      );
      const updated: AdminUserDetail = {
        ...receptionist,
        full_name: "Sara Updated",
        locale: "fr",
      };
      mocks.authenticatedRequest
        .mockResolvedValueOnce(receptionist)
        .mockResolvedValueOnce(updated);
      renderPanel();
      fireEvent.change(
        await screen.findByRole("textbox", { name: "Full name" }),
        { target: { value: "Sara Updated" } },
      );
      fireEvent.change(
        screen.getByRole("combobox", { name: "Preferred language" }),
        { target: { value: "fr" } },
      );
      fireEvent.click(screen.getByRole("button", { name: "Save changes" }));
      await waitFor(() =>
        expect(mocks.onUserUpdated).toHaveBeenCalledWith(updated),
      );
      expect(screen.getByText("Sara Updated")).toBeInTheDocument();
      expect(mocks.refreshUser).toHaveBeenCalledTimes(self ? 1 : 0);
      expect(i18n.resolvedLanguage).toBe(self ? "fr" : "en");
      expect(screen.getByRole("status")).toHaveTextContent(
        i18n.t("interface.userProfileEditor.saved"),
      );
      expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    },
  );
});
