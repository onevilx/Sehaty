import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { useState } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../../api/api-client";
import i18n from "../../i18n";
import type { AppRole } from "../../auth/types";
import type { AdminRolesResponse } from "./admin-roles.types";
import type { AdminUserDetail } from "./admin-users.types";
import AdminUserRolesEditor from "./AdminUserRolesEditor";

const mocks = vi.hoisted(() => ({ request: vi.fn(), onSaved: vi.fn() }));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));

const catalog: AdminRolesResponse = {
  roles: ["patient", "doctor", "admin", "receptionist"].map((name, index) => ({
    id: `00000000-0000-4000-8000-00000000000${index + 1}`,
    name,
    permissions: [],
    permission_ids: [],
  })),
  permissions: [],
};

function account(roles: AppRole[] = ["patient"]): AdminUserDetail {
  return {
    id: "user-1",
    email: "patient@example.test",
    full_name: "Test Patient",
    avatar_url: null,
    locale: "en",
    twofa_enabled: false,
    roles,
    created_at: "2026-11-01T10:00:00.000Z",
    connected_accounts: [],
    clinic_memberships: [],
  };
}

function Harness({
  initialUser = account(),
}: {
  initialUser?: AdminUserDetail;
}) {
  const [user, setUser] = useState(initialUser);
  return (
    <AdminUserRolesEditor
      user={user}
      onSaved={(updated) => {
        mocks.onSaved(updated);
        setUser(updated);
      }}
    />
  );
}

describe("AdminUserRolesEditor", () => {
  beforeEach(async () => {
    vi.resetAllMocks();
    await i18n.changeLanguage("en");
    mocks.request.mockResolvedValue(catalog);
  });
  afterEach(async () => {
    cleanup();
    await i18n.changeLanguage("en");
  });

  it("loads available roles, selects existing roles, and disables unchanged saves", async () => {
    render(<Harness />);
    expect(
      await screen.findByRole("checkbox", { name: "Patient" }),
    ).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Doctor" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Save roles" })).toBeDisabled();
    expect(mocks.request).toHaveBeenCalledWith("/admin/roles");
  });

  it("supports multiple roles, submits IDs, and uses the server response as the saved state", async () => {
    const updated = account(["doctor"]);
    mocks.request.mockResolvedValueOnce(catalog).mockResolvedValueOnce(updated);
    render(<Harness />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Doctor" }));
    fireEvent.click(screen.getByRole("button", { name: "Save roles" }));
    await waitFor(() => expect(mocks.onSaved).toHaveBeenCalledWith(updated));
    expect(mocks.request).toHaveBeenLastCalledWith(
      "/admin/users/user-1/roles",
      {
        method: "PATCH",
        body: JSON.stringify({
          role_ids: [catalog.roles[0].id, catalog.roles[1].id],
        }),
      },
    );
    expect(screen.getByRole("status")).toHaveTextContent(
      "User roles updated successfully.",
    );
    expect(screen.getByRole("checkbox", { name: "Doctor" })).toBeChecked();
    expect(screen.getByRole("checkbox", { name: "Patient" })).not.toBeChecked();
    expect(screen.getByRole("button", { name: "Save roles" })).toBeDisabled();
  });

  it("prevents empty role submissions even when the form is submitted directly", async () => {
    render(<Harness />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Patient" }));
    expect(screen.getByRole("alert")).toHaveTextContent(
      "Select at least one role.",
    );
    const button = screen.getByRole("button", { name: "Save roles" });
    expect(button).toBeDisabled();
    fireEvent.submit(button.closest("form")!);
    expect(mocks.request).toHaveBeenCalledTimes(1);
    expect(mocks.onSaved).not.toHaveBeenCalled();
  });

  it("disables controls and prevents duplicate requests while saving", async () => {
    let complete!: (user: AdminUserDetail) => void;
    const pending = new Promise<AdminUserDetail>((resolve) => {
      complete = resolve;
    });
    mocks.request.mockResolvedValueOnce(catalog).mockReturnValueOnce(pending);
    render(<Harness />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Doctor" }));
    const button = screen.getByRole("button", { name: "Save roles" });
    fireEvent.click(button);
    expect(button).toBeDisabled();
    expect(button).toHaveAttribute("aria-busy", "true");
    expect(screen.getByRole("checkbox", { name: "Patient" })).toBeDisabled();
    fireEvent.submit(button.closest("form")!);
    expect(mocks.request).toHaveBeenCalledTimes(2);
    await act(async () => complete(account(["patient", "doctor"])));
    expect(mocks.onSaved).toHaveBeenCalledTimes(1);
  });

  it("displays last-admin protection without claiming the change was saved", async () => {
    mocks.request
      .mockResolvedValueOnce(catalog)
      .mockRejectedValueOnce(
        new ApiError("Cannot remove the final application admin", 409),
      );
    render(<Harness initialUser={account(["admin"])} />);
    fireEvent.click(
      await screen.findByRole("checkbox", { name: "Administrator" }),
    );
    fireEvent.click(screen.getByRole("checkbox", { name: "Patient" }));
    fireEvent.click(screen.getByRole("button", { name: "Save roles" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You cannot remove the final application administrator.",
    );
    expect(mocks.onSaved).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Save roles" })).toBeEnabled();
  });

  it("shows access removal errors and clears them when the selection changes", async () => {
    mocks.request
      .mockResolvedValueOnce(catalog)
      .mockRejectedValueOnce(
        new ApiError("You do not have the required permissions", 403),
      );
    render(<Harness />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Doctor" }));
    fireEvent.click(screen.getByRole("button", { name: "Save roles" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "You do not have permission to perform this action.",
    );
    expect(mocks.onSaved).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole("checkbox", { name: "Doctor" }));
    expect(screen.queryByRole("alert")).not.toBeInTheDocument();
  });

  it("reports network save failures without updating the displayed account", async () => {
    mocks.request
      .mockResolvedValueOnce(catalog)
      .mockRejectedValueOnce(new Error("Network unavailable"));
    render(<Harness />);
    fireEvent.click(await screen.findByRole("checkbox", { name: "Doctor" }));
    fireEvent.click(screen.getByRole("button", { name: "Save roles" }));
    expect(await screen.findByRole("alert")).toHaveTextContent(
      "Unable to update this user's roles.",
    );
    expect(mocks.onSaved).not.toHaveBeenCalled();
    expect(screen.queryByRole("status")).not.toBeInTheDocument();
  });

  it("shows a catalog loading error instead of offering incomplete role choices", async () => {
    mocks.request.mockRejectedValue(new Error("Network unavailable"));
    render(<Harness />);
    expect(
      await screen.findByText("Unable to load roles."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
    expect(
      screen.queryByRole("button", { name: "Save roles" }),
    ).not.toBeInTheDocument();
  });

  it("handles an empty role catalog", async () => {
    mocks.request.mockResolvedValue({ roles: [], permissions: [] });
    render(<Harness />);
    expect(
      await screen.findByText("No roles are available."),
    ).toBeInTheDocument();
    expect(screen.queryByRole("checkbox")).not.toBeInTheDocument();
  });

  it.each(["fr", "ar"])("renders the role editor in %s", async (language) => {
    await i18n.changeLanguage(language);
    render(<Harness />);
    expect(
      await screen.findByRole("group", {
        name: i18n.t("interface.userRoleEditor.title"),
      }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", {
        name: i18n.t("interface.userRoleEditor.save"),
      }),
    ).toBeDisabled();
    expect(
      screen.getByRole("checkbox", { name: i18n.t("shell.roles.patient") }),
    ).toBeChecked();
  });
});
