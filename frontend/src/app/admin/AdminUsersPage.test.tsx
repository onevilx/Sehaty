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

import type { AdminUsersResponse } from "./admin-users.types";
import AdminUsersPage from "./AdminUsersPage";

const mocks = vi.hoisted(() => ({
  authenticatedRequest: vi.fn(),
}));

vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.authenticatedRequest,
}));

vi.mock("./AdminUserDetailPanel", () => ({
  default: ({ userId }: { userId: string }) => (
    <div aria-label="User details">Selected {userId}</div>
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
    vi.clearAllMocks();
    mocks.authenticatedRequest.mockResolvedValue(response);
  });

  afterEach(() => {
    cleanup();
  });

  it("loads and displays users", async () => {
    render(<AdminUsersPage />);

    expect(
      await screen.findByText("Sara Benali"),
    ).toBeInTheDocument();
    expect(screen.getByText("sara@example.com")).toBeInTheDocument();
    expect(screen.getByText("patient")).toBeInTheDocument();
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
});
