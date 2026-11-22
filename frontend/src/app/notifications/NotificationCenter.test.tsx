import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import NotificationCenter from "./NotificationCenter";

const mocks = vi.hoisted(() => ({ state: {} as Record<string, any> }));
vi.mock("../../notifications/NotificationProvider", () => ({
  useNotifications: () => mocks.state,
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ user: { roles: ["patient"] } }),
}));
const view = () => (
  <I18nextProvider i18n={i18n}>
    <MemoryRouter>
      <NotificationCenter />
    </MemoryRouter>
  </I18nextProvider>
);
beforeEach(() => {
  mocks.state = {
    canRead: true,
    canUpdate: true,
    items: [],
    unreadCount: 0,
    loading: true,
    error: false,
    reload: vi.fn().mockResolvedValue(undefined),
    markRead: vi.fn().mockResolvedValue(undefined),
    markAllRead: vi.fn().mockResolvedValue(undefined),
  };
});
afterEach(async () => {
  cleanup();
  await i18n.changeLanguage("en");
});

describe("Notification center localized states", () => {
  it("shows an access message instead of cached data without read permission", () => {
    mocks.state.canRead = false;
    mocks.state.items = [{ id: "private", payload: { reason: "Private reason" } }];
    render(view());
    expect(screen.getByText(i18n.t("interface.forbiddenMessage"))).toBeVisible();
    expect(screen.queryByText("Private reason")).toBeNull();
  });
  it("opens a read-only notification without trying to mark it read", async () => {
    mocks.state.canUpdate = false;
    mocks.state.loading = false;
    mocks.state.unreadCount = 1;
    mocks.state.items = [{ id: "first", type: "booking.approved", payload: { bookingId: "booking-a" }, isRead: false, createdAt: "2026-11-19T09:00:00Z" }];
    render(view());
    expect(screen.getByRole("button", { name: i18n.t("notifications.markAll") })).toBeDisabled();
    expect(screen.queryByRole("button", { name: i18n.t("notifications.markRead") })).toBeNull();
    fireEvent.click(screen.getByRole("link", { name: i18n.t("notifications.appointment") }));
    await waitFor(() => expect(mocks.state.markRead).not.toHaveBeenCalled());
  });
  it("marks only the selected notification when its title is clicked", async () => {
    mocks.state.loading = false;
    mocks.state.unreadCount = 2;
    mocks.state.items = [
      { id: "first", type: "booking.approved", payload: {}, isRead: false, createdAt: "2026-11-19T09:00:00Z" },
      { id: "second", type: "booking.rejected", payload: {}, isRead: false, createdAt: "2026-11-19T08:00:00Z" },
    ];
    render(view());
    fireEvent.click(screen.getByRole("button", { name: i18n.t("notificationTypes.booking.approved") }));
    await waitFor(() => expect(mocks.state.markRead).toHaveBeenCalledWith("first"));
    expect(mocks.state.markRead).toHaveBeenCalledTimes(1);
    expect(mocks.state.markAllRead).not.toHaveBeenCalled();
  });
  it("marks the matching notification before opening its appointment", async () => {
    mocks.state.loading = false;
    mocks.state.unreadCount = 1;
    mocks.state.items = [{ id: "first", type: "booking.approved", payload: { bookingId: "booking-a" }, isRead: false, createdAt: "2026-11-19T09:00:00Z" }];
    render(view());
    fireEvent.click(screen.getByRole("link", { name: i18n.t("notifications.appointment") }));
    await waitFor(() => expect(mocks.state.markRead).toHaveBeenCalledWith("first"));
    expect(mocks.state.markRead).toHaveBeenCalledTimes(1);
    expect(mocks.state.markAllRead).not.toHaveBeenCalled();
  });
  it.each(["en", "ar"])(
    "shows loading, empty, retry and owned summary actions in %s",
    async (language) => {
      await i18n.changeLanguage(language);
      const { rerender } = render(view());
      expect(screen.getByText(i18n.t("common.loading"))).toBeVisible();
      mocks.state.loading = false;
      rerender(view());
      expect(screen.getByText(i18n.t("notifications.empty"))).toBeVisible();
      mocks.state.error = true;
      rerender(view());
      expect(
        screen.queryByText(i18n.t("notifications.empty")),
      ).not.toBeInTheDocument();
      fireEvent.click(
        screen.getByRole("button", { name: i18n.t("common.retry") }),
      );
      expect(mocks.state.reload).toHaveBeenCalledOnce();
      mocks.state.error = false;
      mocks.state.unreadCount = 1;
      mocks.state.items = [
        {
          id: "n1",
          userId: "p1",
          type: "consultation.report.ready",
          payload: { bookingId: "visit/a" },
          isRead: false,
          createdAt: "2026-11-09T10:00:00Z",
        },
      ];
      rerender(view());
      expect(
        screen.getByText(i18n.t("notificationTypes.consultation.report.ready")),
      ).toBeVisible();
      expect(
        screen.getByRole("link", { name: i18n.t("notifications.summary") }),
      ).toHaveAttribute("href", "/visits/visit%2Fa");
      fireEvent.click(
        screen.getByRole("button", { name: i18n.t("notifications.markRead") }),
      );
      await waitFor(() =>
        expect(mocks.state.markRead).toHaveBeenCalledWith("n1"),
      );
      await waitFor(() =>
        expect(
          screen.getByRole("button", { name: i18n.t("notifications.markAll") }),
        ).toBeEnabled(),
      );
    },
  );
  it("shows the read action only on unread items and disables mark-all at zero", async () => {
    mocks.state.loading = false;
    mocks.state.items = [
      {
        id: "read",
        type: "patient.called",
        payload: { reason: "Already read example" },
        isRead: true,
        createdAt: "2026-11-10T10:00:00Z",
      },
    ];
    render(view());
    expect(screen.getByText("Already read example")).toBeVisible();
    expect(screen.queryByRole("button", { name: "Mark as read" })).toBeNull();
    expect(
      screen.getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();
  });
  it("clears a mutation failure when retrying the load", async () => {
    mocks.state.loading = false;
    mocks.state.unreadCount = 1;
    mocks.state.items = [
      {
        id: "unread",
        type: "patient.called",
        payload: {},
        isRead: false,
        createdAt: "2026-11-10T10:00:00Z",
      },
    ];
    mocks.state.markRead.mockRejectedValue(new Error("Offline"));
    render(view());
    fireEvent.click(screen.getByRole("button", { name: "Mark as read" }));
    await screen.findByRole("alert");
    fireEvent.click(screen.getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(screen.queryByRole("alert")).toBeNull());
    expect(mocks.state.reload).toHaveBeenCalledOnce();
  });
});
