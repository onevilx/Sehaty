import {
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { AdminLayout } from "./AdminLayout";

const mocks = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("../../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { full_name: "Test Admin", roles: ["admin"] },
    logout: vi.fn(),
  }),
}));
vi.mock("../../notifications/NotificationProvider", () => ({
  useNotifications: () => ({
    canRead: true,
    canUpdate: true,
    items: [],
    unreadCount: 0,
    loading: false,
    error: false,
    reload: vi.fn(),
    markRead: vi.fn(),
    markAllRead: vi.fn(),
  }),
}));

function view(path = "/admin/schedules") {
  render(
    <RouterProvider
      router={createMemoryRouter(
        [
          {
            Component: AdminLayout,
            children: [
              { path: "/admin/*", element: <h1>Schedule & Slots content</h1> },
            ],
          },
        ],
        { initialEntries: [path] },
      )}
    />,
  );
}
beforeEach(async () => {
  await i18n.changeLanguage("en");
  mocks.request.mockReset().mockResolvedValue({
    id: "clinic-main",
    name: "Real Test Clinic",
    timezone: "Africa/Casablanca",
  });
});
afterEach(cleanup);

describe("Admin layout and navigation reuse", () => {
  it.each([
    ["/admin", "Overview", "Operations"],
    ["/admin/analytics", "Overview", "Analytics"],
    ["/admin/users", "Team", "Users"],
    ["/admin/roles", "Team", "Roles & Permissions"],
    ["/admin/organizations", "Team", "Clinic Staff"],
    ["/admin/resources", "Resources", "Catalog"],
    ["/admin/schedules", "Resources", "Schedule & Slots"],
  ])("highlights only the child on %s", (path, group, child) => {
    view(path);
    const nav = screen.getByRole("navigation", { name: "Administration" });
    const parent = within(nav).getByRole("link", { name: group });
    expect(parent).not.toHaveClass("active");
    expect(parent).not.toHaveAttribute("aria-current");
    expect(
      within(nav).getByRole("link", { name: child }),
    ).toHaveClass("active");
    expect(nav.querySelectorAll(".active")).toHaveLength(1);
  });

  it("loads the real clinic and links all eight destinations with correct selected child", async () => {
    view();
    await screen.findByText("Real Test Clinic");
    expect(mocks.request).toHaveBeenCalledWith("/clinic");
    const nav = screen.getByRole("navigation", { name: "Administration" });
    for (const [label, path] of [
      ["Operations", "/admin"],
      ["Analytics", "/admin/analytics"],
      ["Users", "/admin/users"],
      ["Roles & Permissions", "/admin/roles"],
      ["Clinic Staff", "/admin/organizations"],
      ["Catalog", "/admin/resources"],
      ["Schedule & Slots", "/admin/schedules"],
      ["Clinic Settings", "/admin/settings"],
    ]) {
      expect(within(nav).getByRole("link", { name: label })).toHaveAttribute(
        "href",
        path,
      );
    }
    expect(
      within(nav).getByRole("link", { name: "Schedule & Slots" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("navigation", { name: "Breadcrumb" }),
    ).toHaveTextContent("Schedule & Slots");
  });

  it("toggles groups independently and keeps their state through compact mode", () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Toggle Resources" }));
    expect(screen.queryByRole("link", { name: "Catalog" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(
      screen.getByRole("button", { name: "Resources" }),
    ).not.toHaveClass("active");
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(screen.queryByRole("link", { name: "Catalog" })).toBeNull();
    fireEvent.click(screen.getByRole("button", { name: "Toggle Resources" }));
    expect(screen.getByRole("link", { name: "Catalog" })).toBeVisible();
  });

  it("exposes child routes in a keyboard-accessible compact popup", async () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    fireEvent.click(screen.getByRole("button", { name: "Resources" }));
    const popup = await screen.findByRole("dialog", { name: "Resources" });
    expect(
      within(popup).getByRole("link", { name: "Schedule & Slots" }),
    ).toHaveAttribute("href", "/admin/schedules");
    expect(
      within(popup).getByRole("link", { name: "Schedule & Slots" }),
    ).toHaveClass("active");
  });
});
