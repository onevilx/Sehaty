import {
  cleanup,
  act,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { AdminUserDetail, AdminUsersResponse } from "./admin-users.types";
import AdminUsersPage from "./AdminUsersPage";

const mocks = vi.hoisted(() => ({
  authenticatedRequest: vi.fn(),
  finishDeletion: undefined as (() => void) | undefined,
  allowed: true,
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ hasPermission: () => mocks.allowed }),
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

vi.mock("./AdminUserDetailPanel", () => ({
  default: ({
    userId,
    onUserUpdated,
    onUserDeleted,
  }: {
    userId: string;
    onUserUpdated?: (user: AdminUserDetail) => void;
    onUserDeleted?: (userId: string) => void;
  }) => (
    <div aria-label="User details">
      Selected {userId}
      <button
        type="button"
        onClick={() =>
          onUserUpdated?.({
            id: userId,
            email: "sara@example.com",
            full_name: "Sara Benali",
            avatar_url: null,
            locale: "en",
            twofa_enabled: false,
            roles: ["doctor"],
            created_at: "2026-11-01T10:00:00.000Z",
            connected_accounts: [],
            clinic_memberships: [],
          })
        }
      >
        Apply role update
      </button>
      <button
        type="button"
        onClick={() =>
          onUserUpdated?.({
            id: userId,
            email: "sara@example.com",
            full_name: "Sara Updated",
            avatar_url: null,
            locale: "fr",
            twofa_enabled: false,
            roles: ["patient"],
            created_at: "2026-11-01T10:00:00.000Z",
            connected_accounts: [],
            clinic_memberships: [],
          })
        }
      >
        Apply profile update
      </button>
      <button type="button" onClick={() => onUserDeleted?.(userId)}>
        Apply deletion
      </button>
      <button
        type="button"
        onClick={() => {
          mocks.finishDeletion = () => onUserDeleted?.(userId);
        }}
      >
        Start deferred deletion
      </button>
    </div>
  ),
}));

const response: AdminUsersResponse = {
  items: [
    {
      id: "user-1",
      email: "sara@example.com",
      full_name: "Sara Benali",
      avatar_url: null,
      locale: "en",
      twofa_enabled: false,
      roles: ["patient"],
      created_at: "2026-11-01T10:00:00.000Z",
    },
  ],
  total: 1,
  page: 1,
  pageSize: 20,
};

describe("AdminUsersPage", () => {
  beforeEach(() => {
    vi.resetAllMocks();
    mocks.finishDeletion = undefined;
    mocks.allowed = true;
    mocks.authenticatedRequest.mockResolvedValue(response);
  });

  afterEach(() => {
    cleanup();
  });

  it("does not request or display user data without read user", () => {
    mocks.allowed = false;
    render(<AdminUsersPage />);
    expect(screen.getByText("Access denied")).toBeInTheDocument();
    expect(mocks.authenticatedRequest).not.toHaveBeenCalled();
  });

  it("hides previously loaded data when read user is revoked", async () => {
    const view = render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");
    mocks.allowed = false;
    view.rerender(<AdminUsersPage />);
    expect(screen.getByText("Access denied")).toBeInTheDocument();
    expect(screen.queryByText("Sara Benali")).not.toBeInTheDocument();
    expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(1);
  });

  it("closes deleted details, refreshes the list, and displays success", async () => {
    mocks.authenticatedRequest
      .mockResolvedValueOnce(response)
      .mockResolvedValueOnce({ ...response, items: [], total: 0 });
    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply deletion" }));
    expect(await screen.findByText("No users found")).toBeInTheDocument();
    expect(screen.queryByText("Sara Benali")).not.toBeInTheDocument();
    expect(screen.queryByLabelText("User details")).not.toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent(
      "User account deleted.",
    );
    await waitFor(() =>
      expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(2),
    );
  });

  it("returns to the preceding page after its final entry is deleted", async () => {
    const firstPage = {
      ...response,
      items: [{ ...response.items[0], full_name: "First Patient" }],
      total: 21,
    };
    const last = {
      ...response.items[0],
      id: "last-user",
      full_name: "Last Patient",
    };
    let deleted = false;
    mocks.authenticatedRequest.mockImplementation(async (path: string) =>
      path.includes("page=2")
        ? {
            ...response,
            items: deleted ? [] : [last],
            total: deleted ? 20 : 21,
            page: 2,
          }
        : { ...firstPage, total: deleted ? 20 : 21 },
    );
    render(<AdminUsersPage />);
    await screen.findByText("First Patient");
    fireEvent.click(screen.getByRole("button", { name: "Next" }));
    await screen.findByText("Last Patient");
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    deleted = true;
    fireEvent.click(screen.getByRole("button", { name: "Apply deletion" }));
    await screen.findByText("First Patient");
    expect(screen.queryByText("Last Patient")).not.toBeInTheDocument();
    expect(screen.getByRole("button", { name: "Previous" })).toBeDisabled();
    expect(mocks.authenticatedRequest.mock.calls.map(([path]) => path)).toEqual(
      [
        "/admin/users?page=1&pageSize=20",
        "/admin/users?page=2&pageSize=20",
        "/admin/users?page=2&pageSize=20",
        "/admin/users?page=1&pageSize=20",
      ],
    );
  });

  it("retains the active search filter when refreshing after deletion", async () => {
    let deleted = false;
    mocks.authenticatedRequest.mockImplementation(async () =>
      deleted ? { ...response, items: [], total: 0 } : response,
    );
    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");
    fireEvent.change(screen.getByLabelText("Search users"), {
      target: { value: "sara" },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));
    await waitFor(() =>
      expect(mocks.authenticatedRequest).toHaveBeenLastCalledWith(
        "/admin/users?page=1&pageSize=20&q=sara",
      ),
    );
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    deleted = true;
    fireEvent.click(screen.getByRole("button", { name: "Apply deletion" }));
    await screen.findByText("No users found");
    expect(mocks.authenticatedRequest).toHaveBeenLastCalledWith(
      "/admin/users?page=1&pageSize=20&q=sara",
    );
    expect(screen.getByLabelText("Search users")).toHaveValue("sara");
  });

  it("keeps another user's selected panel open when an earlier deletion finishes", async () => {
    const second = {
      ...response.items[0],
      id: "user-2",
      full_name: "Second Patient",
    };
    mocks.authenticatedRequest.mockResolvedValue({
      ...response,
      items: [response.items[0], second],
      total: 2,
    });
    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Start deferred deletion" }),
    );
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[1]);
    mocks.authenticatedRequest.mockResolvedValue({
      ...response,
      items: [second],
      total: 1,
    });
    act(() => mocks.finishDeletion?.());
    await waitFor(() =>
      expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(2),
    );
    expect(screen.getByLabelText("User details")).toHaveTextContent(
      "Selected user-2",
    );
    expect(screen.queryByText("Sara Benali")).not.toBeInTheDocument();
    expect(screen.getByText("Second Patient")).toBeInTheDocument();
  });

  it("updates the selected user's name and locale while preserving other table rows", async () => {
    mocks.authenticatedRequest.mockResolvedValue({
      ...response,
      total: 2,
      items: [
        response.items[0],
        {
          ...response.items[0],
          id: "user-2",
          full_name: "Other Patient",
          email: "other@example.test",
          locale: "ar",
        },
      ],
    });
    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");
    fireEvent.click(screen.getAllByRole("button", { name: "View" })[0]);
    fireEvent.click(
      screen.getByRole("button", { name: "Apply profile update" }),
    );
    const editedRow = screen.getByText("Sara Updated").closest("tr")!;
    const otherRow = screen.getByText("Other Patient").closest("tr")!;
    expect(within(editedRow).getByText("FR")).toBeInTheDocument();
    expect(within(otherRow).getByText("AR")).toBeInTheDocument();
    expect(
      within(otherRow).getByText("other@example.test"),
    ).toBeInTheDocument();
    expect(screen.queryByText("Sara Benali")).not.toBeInTheDocument();
    expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(1);
  });

  it("loads and displays users", async () => {
    render(<AdminUsersPage />);

    expect(await screen.findByText("Sara Benali")).toBeInTheDocument();
    expect(screen.getByText("sara@example.com")).toBeInTheDocument();
    expect(screen.getByText("Patient")).toBeInTheDocument();
    expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
      "/admin/users?page=1&pageSize=20",
    );
  });

  it("searches by name or email", async () => {
    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");

    fireEvent.change(screen.getByLabelText("Search users"), {
      target: { value: "  sara  " },
    });
    fireEvent.click(screen.getByRole("button", { name: "Search" }));

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/admin/users?page=1&pageSize=20&q=sara",
      );
    });
  });

  it("opens the selected user's detail panel", async () => {
    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");

    fireEvent.click(screen.getByRole("button", { name: "View" }));

    expect(screen.getByLabelText("User details")).toHaveTextContent(
      "Selected user-1",
    );
  });

  it("loads the next page", async () => {
    mocks.authenticatedRequest.mockResolvedValue({
      ...response,
      total: 21,
    });

    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");

    fireEvent.click(screen.getByRole("button", { name: "Next" }));

    await waitFor(() => {
      expect(mocks.authenticatedRequest).toHaveBeenCalledWith(
        "/admin/users?page=2&pageSize=20",
      );
    });
  });

  it("updates the matching table row when roles are saved in the detail panel", async () => {
    render(<AdminUsersPage />);
    await screen.findByText("Sara Benali");
    expect(screen.getByText("Patient")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "View" }));
    fireEvent.click(screen.getByRole("button", { name: "Apply role update" }));
    expect(screen.getByText("Doctor")).toBeInTheDocument();
    expect(screen.queryByText("Patient")).not.toBeInTheDocument();
    expect(mocks.authenticatedRequest).toHaveBeenCalledTimes(1);
  });
});
