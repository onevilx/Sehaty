import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      full_name: "Development Receptionist",
    },
    logout: vi.fn(),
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
    unreadCount: 7,
    items: [],
    loading: false,
    error: false,
    reload: vi.fn(),
    markAllRead: vi.fn(),
  }),
}));

import { ReceptionLayout } from "./ReceptionLayout";

afterEach(cleanup);

beforeEach(async () => {
  await i18n.changeLanguage("en");
});

describe("ReceptionLayout", () => {
  it("shows the actual unread count and opens the shared notification preview", () => {
    render(
      <MemoryRouter>
        <ReceptionLayout />
      </MemoryRouter>,
    );
    const notifications = screen.getByRole("button", { name: "Notifications" });
    expect(notifications).toHaveTextContent("7");
    fireEvent.click(notifications);
    expect(screen.getByRole("dialog", { name: "Notifications" })).toBeVisible();
    expect(
      screen.getByRole("link", { name: "View all notifications" }),
    ).toHaveAttribute("href", "/notifications");
  });

  it("collapses and expands the reception sidebar", () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/reception"]}>
        <ReceptionLayout />
      </MemoryRouter>,
    );

    const shell = container.querySelector(".reception-shell");
    const collapseButton = screen.getByRole("button", {
      name: "Collapse sidebar",
    });

    expect(shell).not.toHaveClass("sidebar-collapsed");
    expect(container.querySelector(".reception-brand-full")).toBeVisible();
    expect(
      container.querySelector(".reception-brand-symbol"),
    ).not.toBeInTheDocument();
    expect(container.querySelector(".reception-role-context")).toBeVisible();
    fireEvent.click(collapseButton);

    expect(shell).toHaveClass("sidebar-collapsed");
    expect(
      container.querySelector(".reception-brand-full"),
    ).not.toBeInTheDocument();
    expect(container.querySelector(".reception-brand-symbol")).toBeVisible();
    expect(
      container.querySelector(".reception-role-context"),
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Expand sidebar" }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Expand sidebar" }));
    expect(shell).not.toHaveClass("sidebar-collapsed");
  });

  it("opens the Figma language popup and switches the reception shell to Arabic", async () => {
    const { container } = render(
      <MemoryRouter initialEntries={["/reception/messages"]}>
        <ReceptionLayout />
      </MemoryRouter>,
    );

    fireEvent.click(screen.getByRole("button", { name: "Language" }));

    expect(
      screen.getByRole("dialog", { name: "Language" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: /English\s*EN/ }),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: /العربية\s*AR/ }));

    await waitFor(() => {
      expect(document.documentElement.dir).toBe("rtl");
      expect(container.querySelector(".reception-shell")).toHaveAttribute(
        "dir",
        "rtl",
      );
    });

    expect(screen.getByRole("link", { name: "الرسائل" })).toBeInTheDocument();
    expect(screen.getByRole("button", { name: "اللغة" })).toHaveTextContent(
      "AR",
    );
    expect(
      screen.getByRole("button", { name: "فتح قائمة الحساب" }),
    ).toBeInTheDocument();
  });

  it("moves profile settings and sign out into the Figma account popup", async () => {
    render(
      <MemoryRouter initialEntries={["/reception"]}>
        <ReceptionLayout />
      </MemoryRouter>,
    );

    expect(
      screen.queryByRole("link", { name: "Account Settings" }),
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "Open account menu" }));

    expect(
      screen.getByRole("dialog", { name: "Account menu" }),
    ).toBeInTheDocument();
    const accountSettingsLink = screen.getByRole("link", {
      name: "Account Settings",
    });

    expect(accountSettingsLink).toHaveAttribute("href", "/settings");
    expect(
      accountSettingsLink.querySelector(".reception-account-settings-icon"),
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "My Profile" }));

    const profileDialog = await screen.findByRole("dialog", {
      name: "My Profile",
    });
    const profile = within(profileDialog);

    expect(profile.getByText("Development Receptionist")).toBeInTheDocument();
    expect(profile.getByText("Clinic context")).toBeInTheDocument();
    expect(profile.getByText("Configured Clinic")).toBeInTheDocument();
    expect(
      profile.getByRole("link", { name: "Account Settings" }),
    ).toHaveAttribute("href", "/settings");

    fireEvent.click(screen.getByRole("button", { name: "Back" }));

    await waitFor(() => {
      expect(
        screen.getByRole("dialog", { name: "Account menu" }),
      ).toBeInTheDocument();
    });

    fireEvent.click(screen.getByRole("button", { name: "Log Out" }));

    await waitFor(() => {
      expect(
        screen.getByRole("alertdialog", { name: "Sign out of Sehaty?" }),
      ).toBeInTheDocument();
    });
    expect(screen.getByRole("button", { name: "Cancel" })).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "Sign Out" }),
    ).toBeInTheDocument();
  });
});
