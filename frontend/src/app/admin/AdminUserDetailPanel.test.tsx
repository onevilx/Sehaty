import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vitest";

import { ApiError } from "../../api/api-client";
import type { AdminUserDetail } from "./admin-users.types";
import AdminUserDetailPanel from "./AdminUserDetailPanel";

const mocks = vi.hoisted(() => ({
  authenticatedRequest: vi.fn(),
  onClose: vi.fn(),
  onUserChanged: vi.fn(),
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

const patient: AdminUserDetail = {
  id: "user-1",
  email: "sara@example.com",
  full_name: "Sara Benali",
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  roles: ["patient"],
  created_at: "2026-11-01T10:00:00.000Z",
  connected_accounts: [],
  clinic_memberships: [],
};

const doctor: AdminUserDetail = {
  ...patient,
  roles: ["doctor"],
  clinic_memberships: [
    {
      id: "membership-1",
      staff_role: "DOCTOR",
      clinic: {
        id: "clinic-main",
        name: "Sehaty Clinic",
      },
    },
  ],
};

const receptionist: AdminUserDetail = {
  ...doctor,
  roles: ["receptionist"],
  clinic_memberships: [
    {
      ...doctor.clinic_memberships[0],
      staff_role: "RECEPTIONIST",
    },
  ],
};

function renderPanel() {
  return render(
    <AdminUserDetailPanel
      userId="user-1"
      onClose={mocks.onClose}
      onUserChanged={mocks.onUserChanged}
    />,
  );
}

describe("AdminUserDetailPanel role management", () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    cleanup();
  });

  it("promotes a patient to doctor and refreshes the user", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(patient)
      .mockResolvedValueOnce({ id: "membership-1" })
      .mockResolvedValueOnce(doctor);

    renderPanel();

    const roleSelect = await screen.findByLabelText("Staff role");
    fireEvent.change(roleSelect, {
      target: { value: "DOCTOR" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save role" }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/clinic/members",
        {
          method: "POST",
          body: JSON.stringify({
            email: "sara@example.com",
            staffRole: "DOCTOR",
          }),
        },
      );
    });

    expect(mocks.authenticatedRequest).toHaveBeenLastCalledWith(
      "/admin/users/user-1",
    );
    expect(mocks.onUserChanged).toHaveBeenCalledTimes(1);
    expect(await screen.findByRole("status")).toHaveTextContent(
      "User role updated successfully.",
    );
    expect(roleSelect).toHaveValue("DOCTOR");
  });

  it("changes an existing staff membership role", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(doctor)
      .mockResolvedValueOnce({ id: "membership-1" })
      .mockResolvedValueOnce(receptionist);

    renderPanel();

    const roleSelect = await screen.findByLabelText("Staff role");
    fireEvent.change(roleSelect, {
      target: { value: "RECEPTIONIST" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save role" }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/clinic/members/membership-1",
        {
          method: "PATCH",
          body: JSON.stringify({
            staffRole: "RECEPTIONIST",
          }),
        },
      );
    });

    expect(mocks.onUserChanged).toHaveBeenCalledTimes(1);
    expect(roleSelect).toHaveValue("RECEPTIONIST");
  });

  it("demotes a staff member back to patient", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(receptionist)
      .mockResolvedValueOnce({ removed: true })
      .mockResolvedValueOnce(patient);

    renderPanel();

    const roleSelect = await screen.findByLabelText("Staff role");
    fireEvent.change(roleSelect, {
      target: { value: "PATIENT" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save role" }),
    );

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/clinic/members/membership-1",
        { method: "DELETE" },
      );
    });

    expect(mocks.onUserChanged).toHaveBeenCalledTimes(1);
    expect(roleSelect).toHaveValue("PATIENT");
  });

  it("shows final-admin protection errors without refreshing", async () => {
    const admin: AdminUserDetail = {
      ...doctor,
      email: "admin@sehaty.test",
      roles: ["admin"],
      clinic_memberships: [
        {
          ...doctor.clinic_memberships[0],
          staff_role: "ADMIN",
        },
      ],
    };

    mocks.authenticatedRequest
      .mockResolvedValueOnce(admin)
      .mockRejectedValueOnce(
        new ApiError(
          "Cannot remove or demote the final clinic admin",
          409,
        ),
      );

    renderPanel();

    const roleSelect = await screen.findByLabelText("Staff role");
    fireEvent.change(roleSelect, {
      target: { value: "DOCTOR" },
    });
    fireEvent.click(
      screen.getByRole("button", { name: "Save role" }),
    );

    expect(
      await screen.findByText(
        "Cannot remove or demote the final clinic admin",
      ),
    ).toBeInTheDocument();
    expect(mocks.onUserChanged).not.toHaveBeenCalled();
  });
});
