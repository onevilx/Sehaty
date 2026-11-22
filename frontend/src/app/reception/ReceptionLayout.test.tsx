import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { createMemoryRouter, RouterProvider } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";

const mocks = vi.hoisted(() => ({ logout: vi.fn() }));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      id: "receptionist",
      full_name: "Development Receptionist",
      roles: ["receptionist"],
      avatar_url: null,
    },
    logout: mocks.logout,
  }),
}));
vi.mock("../../hooks/useLoad", () => ({
  useLoad: () => ({
    data: {
      id: "clinic-main",
      name: "Configured Clinic",
      timezone: "Africa/Casablanca",
    },
    loading: false,
    error: false,
  }),
}));
vi.mock("../../notifications/NotificationProvider", () => ({
  useNotifications: () => ({
    canRead: true,
    canUpdate: true,
    unreadCount: 7,
    items: [],
    loading: false,
    error: false,
    reload: vi.fn(),
    markAllRead: vi.fn(),
  }),
}));

import { ReceptionLayout } from "./ReceptionLayout";

function view(path = "/reception") {
  return render(
    <RouterProvider
      router={createMemoryRouter(
        [
          {
            Component: ReceptionLayout,
            children: [
              {
                path: "/reception/*",
                element: <h1>Reception page content</h1>,
              },
              { path: "/profile", element: <h1>Actual profile page</h1> },
              { path: "/settings", element: <h1>Actual account settings</h1> },
              {
                path: "/notifications",
                element: <h1>Actual notifications</h1>,
              },
            ],
          },
          { path: "/login", element: <h1>Sign in page</h1> },
        ],
        { initialEntries: [path] },
      )}
    />,
  );
}

afterEach(cleanup);
beforeEach(async () => {
  vi.clearAllMocks();
  mocks.logout.mockResolvedValue(undefined);
  await i18n.changeLanguage("en");
});

describe("Reception reuses the global Admin shell", () => {
  it("uses the shared header, navigation and controls around Reception content", () => {
    const { container } = view();
    expect(
      container.querySelector(".shared-shell.shell-role-receptionist"),
    ).toBeInTheDocument();
    expect(container.querySelector(".shell-header")).toHaveTextContent(
      "Configured Clinic",
    );
    expect(
      container.querySelector(".reception-sidebar"),
    ).not.toBeInTheDocument();
    expect(container.querySelector("main")).toHaveClass(
      "admin-controls",
      "reception-controls",
    );
    expect(
      screen.getByRole("heading", { name: "Reception page content" }),
    ).toBeVisible();
    expect(screen.getByRole("link", { name: "Today" })).toHaveAttribute(
      "href",
      "/reception",
    );
    expect(screen.getByRole("link", { name: "Live Queue" })).toHaveAttribute(
      "href",
      "/reception/queue",
    );
    expect(
      screen.queryByRole("link", { name: "Users" }),
    ).not.toBeInTheDocument();
  });

  it("uses the global collapse/expand behavior", () => {
    const { container } = view();
    fireEvent.click(screen.getByRole("button", { name: "Collapse sidebar" }));
    expect(container.querySelector(".shared-shell")).toHaveClass(
      "doctor-shell-collapsed",
    );
    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(container.querySelector(".shared-shell")).not.toHaveClass(
      "doctor-shell-collapsed",
    );
  });

  it("uses the shared notification badge and full notification link", () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Notifications (7)" }));
    const dialog = screen.getByRole("dialog", { name: "Notifications" });
    expect(within(dialog).getByText("7")).toBeVisible();
    expect(
      within(dialog).getByRole("link", { name: "View all notifications" }),
    ).toHaveAttribute("href", "/notifications");
  });

  it("offers French and Arabic in the Reception language menu", async () => {
    view("/reception/messages");
    fireEvent.click(screen.getByRole("button", { name: "Language" }));
    expect(screen.getByRole("radiogroup", { name: "Language" })).toBeVisible();
    fireEvent.click(screen.getByRole("radio", { name: /Français.*FR/ }));
    await waitFor(() => expect(document.documentElement.lang).toBe("fr"));
    expect(document.documentElement.dir).toBe("ltr");
    expect(screen.getByRole("link", { name: "Messages" })).toHaveAttribute(
      "href",
      "/reception/messages",
    );

    fireEvent.click(screen.getByRole("button", { name: "Langue" }));
    fireEvent.click(screen.getByRole("radio", { name: /العربية.*AR/ }));
    await waitFor(() => expect(document.documentElement.dir).toBe("rtl"));
    expect(screen.getByRole("link", { name: "الرسائل" })).toHaveAttribute(
      "href",
      "/reception/messages",
    );
  });

  it("uses the global account menu and actual profile/settings routes", async () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    const dialog = screen.getByRole("dialog", {
      name: "Development Receptionist",
    });
    expect(
      within(dialog).getByRole("link", { name: i18n.t("nav.settings") }),
    ).toHaveAttribute("href", "/settings");
    fireEvent.click(
      within(dialog).getByRole("link", { name: i18n.t("nav.profile") }),
    );
    await expect(
      screen.findByRole("heading", { name: "Actual profile page" }),
    ).resolves.toBeVisible();
    expect(screen.getByRole("button", { name: "Account" })).toBeInTheDocument();
    expect(screen.getByRole("main")).not.toHaveClass(
      "reception-controls",
      "admin-controls",
    );
  });

  it("opens the shared mobile drawer and closes it after navigating", async () => {
    const { container } = view();
    fireEvent.click(container.querySelector(".shell-mobile-bar button")!);
    const dialog = screen.getByRole("dialog", {
      name: i18n.t("shell.navigation"),
    });
    fireEvent.click(within(dialog).getByRole("link", { name: "Messages" }));
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
    expect(container.querySelector('[aria-current="page"]')).toHaveTextContent(
      "Messages",
    );
  });

  it("signs out through the global account action", async () => {
    view();
    fireEvent.click(screen.getByRole("button", { name: "Account" }));
    fireEvent.click(screen.getByRole("button", { name: "Sign out" }));
    await waitFor(() => expect(mocks.logout).toHaveBeenCalledOnce());
    await expect(
      screen.findByRole("heading", { name: "Sign in page" }),
    ).resolves.toBeVisible();
  });
});
