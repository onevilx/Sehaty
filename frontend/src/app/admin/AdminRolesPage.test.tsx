import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { ApiError } from "../../api/api-client";
import AdminRolesPage from "./AdminRolesPage";
import type { AdminRolesResponse } from "./admin-roles.types";

const mocks = vi.hoisted(() => ({
  authenticatedRequest: vi.fn(),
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
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

const readProfile = {
  id: "permission-read-profile",
  action: "read",
  resource: "profile",
};

const updateProfile = {
  id: "permission-update-profile",
  action: "update",
  resource: "profile",
};

const response: AdminRolesResponse = {
  roles: [
    {
      id: "role-patient",
      name: "patient",
      permissions: [readProfile],
      permission_ids: [readProfile.id],
    },
    {
      id: "role-admin",
      name: "admin",
      permissions: [readProfile, updateProfile],
      permission_ids: [readProfile.id, updateProfile.id],
    },
  ],
  permissions: [readProfile, updateProfile],
};

describe("AdminRolesPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.hasPermission.mockReturnValue(true);
    mocks.refreshUser.mockResolvedValue(undefined);
    mocks.user = { roles: ["admin"] };
    mocks.authenticatedRequest.mockResolvedValue(response);
  });

  afterEach(() => {
    cleanup();
  });

  it("loads and displays the role-permission matrix", async () => {
    render(<AdminRolesPage />);

    expect(
      await screen.findByRole("heading", {
        name: "Roles and permissions",
      }),
    ).toBeInTheDocument();
    expect(screen.getByText("Patient")).toBeInTheDocument();
    expect(screen.getByText("Administrator")).toBeInTheDocument();

    expect(
      screen.getByRole("checkbox", {
        name: "Patient: Read Profile",
      }),
    ).toBeChecked();
    expect(
      screen.getByRole("checkbox", {
        name: "Patient: Update Profile",
      }),
    ).not.toBeChecked();
  });

  it("enables a permission and uses the updated server response", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({
        ...response.roles[0],
        permissions: [readProfile, updateProfile],
        permission_ids: [readProfile.id, updateProfile.id],
      });

    render(<AdminRolesPage />);

    const checkbox = await screen.findByRole("checkbox", {
      name: "Patient: Update Profile",
    });

    fireEvent.click(checkbox);

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/admin/roles/role-patient/permissions",
        {
          method: "PATCH",
          body: JSON.stringify({
            permission_ids: [readProfile.id, updateProfile.id],
          }),
        },
      );
    });

    expect(
      await screen.findByText(/permissions updated successfully/i),
    ).toBeInTheDocument();
    expect(checkbox).toBeChecked();
  });

  it("disables an assigned permission", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({
        ...response.roles[0],
        permissions: [],
        permission_ids: [],
      });

    render(<AdminRolesPage />);

    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "Patient: Read Profile",
      }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/admin/roles/role-patient/permissions",
        expect.objectContaining({
          body: JSON.stringify({
            permission_ids: [],
          }),
        }),
      );
    });
  });

  it("keeps the matrix unchanged and displays backend errors", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(response)
      .mockRejectedValueOnce(new ApiError("Unknown permission IDs", 400));

    render(<AdminRolesPage />);

    const checkbox = await screen.findByRole("checkbox", {
      name: "Patient: Update Profile",
    });

    fireEvent.click(checkbox);

    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unknown permission IDs",
    );
    expect(checkbox).not.toBeChecked();
  });

  it("keeps the matrix read-only without update role", async () => {
    mocks.hasPermission.mockImplementation(
      (action: string) => action === "read",
    );
    render(<AdminRolesPage />);
    const checkbox = await screen.findByRole("checkbox", {
      name: "Patient: Update Profile",
    });
    expect(checkbox).toBeDisabled();
    fireEvent.click(checkbox);
    expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(1);
  });

  it.each(["role", "permission"])(
    "denies catalog access without read %s and makes no request",
    async (resource) => {
      mocks.hasPermission.mockImplementation(
        (action: string, target: string) =>
          !(action === "read" && target === resource),
      );
      render(<AdminRolesPage />);
      expect(screen.getByText("Access denied")).toBeInTheDocument();
      expect(mocks.authenticatedRequest).not.toHaveBeenCalled();
    },
  );

  it("reloads the caller's permissions after editing their own role and disables revoked editing", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({
        ...response.roles[1],
        permissions: [],
        permission_ids: [],
      });
    mocks.refreshUser.mockImplementation(async () => {
      mocks.hasPermission.mockImplementation(
        (action: string) => action === "read",
      );
    });
    render(<AdminRolesPage />);
    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "Administrator: Read Profile",
      }),
    );
    await waitFor(() => expect(mocks.refreshUser).toHaveBeenCalledTimes(1));
    await waitFor(() =>
      expect(
        screen.getByRole("checkbox", { name: "Patient: Read Profile" }),
      ).toBeDisabled(),
    );
    expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(2);
    expect(screen.getByRole("status")).toHaveTextContent(
      "permissions updated successfully",
    );
  });

  it("does not reload the caller's permissions when editing another role", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({
        ...response.roles[0],
        permissions: [],
        permission_ids: [],
      });
    render(<AdminRolesPage />);
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Patient: Read Profile" }),
    );
    await screen.findByRole("status");
    expect(mocks.refreshUser).not.toHaveBeenCalled();
  });

  it("reports a successful save separately from a failed access reload and pauses editing", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({
        ...response.roles[1],
        permissions: [],
        permission_ids: [],
      });
    mocks.refreshUser.mockRejectedValue(new Error("Network unavailable"));
    render(<AdminRolesPage />);
    fireEvent.click(
      await screen.findByRole("checkbox", {
        name: "Administrator: Read Profile",
      }),
    );
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Permissions were saved, but your access information could not be refreshed.",
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "permissions updated successfully",
    );
    expect(
      screen.getByRole("checkbox", { name: "Administrator: Read Profile" }),
    ).not.toBeChecked();
    expect(
      screen.getByRole("checkbox", { name: "Patient: Read Profile" }),
    ).toBeDisabled();
    expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(2);
  });
});
