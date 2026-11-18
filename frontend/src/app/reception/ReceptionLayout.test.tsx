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

const mocks = vi.hoisted(() => ({
  notifications: {} as Record<string, unknown>,
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: {
      full_name: "Development Receptionist",
    },
    logout: vi.fn(),
  }),
}));

vi.mock("../../notifications/NotificationProvider", () => ({
  useNotifications: () => mocks.notifications,
}));

import { ReceptionLayout } from "./ReceptionLayout";

afterEach(cleanup);

beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage("en");
  mocks.notifications = {
    items: [],
    unreadCount: 0,
    loading: false,
    error: false,
    reload: vi.fn().mockResolvedValue(undefined),
    markRead: vi.fn().mockResolvedValue(undefined),
    markAllRead: vi.fn().mockResolvedValue(undefined),
  };
});

describe("ReceptionLayout", () => {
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
    expect(profile.getByText("Maârif Medical")).toBeInTheDocument();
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

  it("shows the live unread count and marks a selected notification as read", async () => {
    const markRead = vi.fn().mockResolvedValue(undefined);
    mocks.notifications = {
      ...mocks.notifications,
      unreadCount: 2,
      markRead,
      items: [
        {
          id: "notification-1",
          userId: "receptionist-1",
          type: "booking.submitted",
          payload: { bookingId: "booking-1" },
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
    };

    render(
      <MemoryRouter initialEntries={["/reception"]}>
        <ReceptionLayout />
      </MemoryRouter>,
    );

    const trigger = screen.getByRole("button", {
      name: "Open notifications (2 unread)",
    });
    expect(trigger).toHaveTextContent("2");

    fireEvent.click(trigger);
    const popup = await screen.findByRole("dialog", {
      name: "Notifications",
    });
    expect(within(popup).getByText("Booking ready for review")).toBeVisible();

    fireEvent.click(
      within(popup).getByRole("button", {
        name: /Booking ready for review/,
      }),
    );

    await waitFor(() => {
      expect(markRead).toHaveBeenCalledWith("notification-1");
    });
  });

  it("marks all notifications as read and renders the popup in Arabic", async () => {
    const markAllRead = vi.fn().mockResolvedValue(undefined);
    mocks.notifications = {
      ...mocks.notifications,
      unreadCount: 1,
      markAllRead,
      items: [
        {
          id: "notification-1",
          userId: "receptionist-1",
          type: "patient.called",
          payload: {},
          isRead: false,
          createdAt: new Date().toISOString(),
        },
      ],
    };
    await i18n.changeLanguage("ar");

    render(
      <MemoryRouter initialEntries={["/reception/messages"]}>
        <ReceptionLayout />
      </MemoryRouter>,
    );

    fireEvent.click(
      screen.getByRole("button", {
        name: "فتح الإشعارات (1 غير مقروءة)",
      }),
    );

    const popup = await screen.findByRole("dialog", { name: "الإشعارات" });
    expect(popup).toHaveAttribute("dir", "rtl");
    expect(within(popup).getByText("تم استدعاء المريض")).toBeVisible();
    expect(popup).toHaveTextContent("غير مقروء");

    fireEvent.click(within(popup).getByRole("button", { name: "قراءة الكل" }));

    await waitFor(() => expect(markAllRead).toHaveBeenCalledOnce());
  });
});
