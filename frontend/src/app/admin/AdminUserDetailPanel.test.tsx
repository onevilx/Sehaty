import { cleanup, fireEvent, render, screen } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminUserDetail } from "./admin-users.types";
import AdminUserDetailPanel from "./AdminUserDetailPanel";

const mocks = vi.hoisted(() => ({
  authenticatedRequest: vi.fn(),
  onClose: vi.fn(),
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
    <AdminUserDetailPanel userId="user-1" onClose={mocks.onClose} />,
  );
}

describe("AdminUserDetailPanel", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("shows account roles and clinic membership without editing controls", async () => {
    mocks.authenticatedRequest.mockResolvedValueOnce(receptionist);

    renderPanel();

    expect(await screen.findByText("sara@example.com")).toBeInTheDocument();
    expect(screen.getByText("Roles").nextElementSibling).toHaveTextContent(
      "receptionist",
    );
    expect(
      screen.getByText("Clinic membership").nextElementSibling,
    ).toHaveTextContent("Sehaty — Maârif, Casablanca — RECEPTIONIST");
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
});
