import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter, useLocation } from "react-router";
import { I18nextProvider } from "react-i18next";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";
import { AppShell } from "./AppShell";
const mocks = vi.hoisted(() => ({
  state: {} as Record<string, any>,
  logout: vi.fn(),
}));
vi.mock("../../notifications/NotificationProvider", () => ({
  useNotifications: () => mocks.state,
}));
vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({
    user: { id: "doctor-a", full_name: "Doctor", roles: ["doctor"] },
    logout: mocks.logout,
  }),
}));
function CurrentLocation() {
  const { pathname } = useLocation();
  return <output aria-label="Current route">{pathname}</output>;
}

const view = (
  role: "doctor" | "receptionist" | "patient" | "admin" = "doctor",
  path = role === "doctor"
    ? "/doctor"
    : role === "receptionist"
      ? "/reception"
      : role === "admin"
        ? "/admin"
        : "/dashboard",
) => (
  <I18nextProvider i18n={i18n}>
    <MemoryRouter initialEntries={[path]}>
      <AppShell role={role} />
      <CurrentLocation />
    </MemoryRouter>
  </I18nextProvider>
);
const item = (id: string, isRead = false) => ({
  id,
  userId: "doctor-a",
  type: "patient.called",
  payload: { reason: `Example ${id}` },
  isRead,
  createdAt: "2026-11-10T10:00:00Z",
});
async function open() {
  fireEvent.click(screen.getByRole("button", { name: /^Notifications \(/ }));
  return screen.findByRole("dialog", { name: "Notifications", exact: true });
}
beforeEach(async () => {
  vi.clearAllMocks();
  await i18n.changeLanguage("en");
  mocks.state = {
    canRead: true,
    canUpdate: true,
    items: [],
    unreadCount: 0,
    loading: false,
    error: false,
    reload: vi.fn().mockResolvedValue(undefined),
    markRead: vi.fn(),
    markAllRead: vi.fn().mockResolvedValue(undefined),
  };
});
afterEach(cleanup);
describe("Bell notification preview states", () => {
  it("offers French across the shared application shell", () => {
    const reception = render(view("receptionist"));
    fireEvent.click(screen.getByRole("button", { name: "Language" }));
    expect(screen.getByRole("radio", { name: /Français.*FR/ })).toBeVisible();
    reception.unmount();

    const chat = render(view("patient", "/chat"));
    fireEvent.click(screen.getByRole("button", { name: "Language" }));
    expect(screen.getByRole("radio", { name: /Français.*FR/ })).toBeVisible();
    chat.unmount();

    const doctor = render(view("doctor"));
    fireEvent.click(screen.getByRole("button", { name: "Language" }));
    expect(screen.getByRole("radio", { name: /Français.*FR/ })).toBeVisible();
    doctor.unmount();
  });

  it("opens a submitted booking review from the Admin bell", async () => {
    mocks.state.items = [{ ...item("admin-review"), type: "booking.submitted", payload: { bookingId: "booking-a" } }];
    mocks.state.unreadCount = 1;
    mocks.state.markRead.mockResolvedValue(undefined);
    render(view("admin"));
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: /Booking ready for review/ }));
    await waitFor(() => expect(screen.getByLabelText("Current route")).toHaveTextContent("/reception/reviews/booking-a"));
    expect(mocks.state.markRead).toHaveBeenCalledWith("admin-review");
  });
  it("keeps Dev4's receptionist mark-read action and opens the matching review", async () => {
    mocks.state.items = [{ ...item("submitted"), type: "booking.submitted", payload: { bookingId: "booking-a" } }];
    mocks.state.unreadCount = 1;
    mocks.state.markRead.mockResolvedValue(undefined);
    render(view("receptionist"));
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: /Booking ready for review/ }));
    await waitFor(() => expect(mocks.state.markRead).toHaveBeenCalledWith("submitted"));
    await waitFor(() => expect(screen.queryByRole("dialog")).toBeNull());
    await waitFor(() => expect(screen.getByLabelText("Current route")).toHaveTextContent("/reception/reviews/booking-a"));
  });
  it("keeps the notification visible with retry when marking it read fails", async () => {
    mocks.state.items = [{ ...item("failed"), type: "booking.submitted", payload: { bookingId: "booking-a" } }];
    mocks.state.unreadCount = 1;
    mocks.state.markRead.mockRejectedValue(new Error("Offline"));
    render(view("receptionist"));
    const dialog = await open();
    fireEvent.click(within(dialog).getByRole("button", { name: /Booking ready for review/ }));
    expect(await within(dialog).findByRole("alert")).toBeVisible();
    expect(within(dialog).getByRole("link", { name: "View all notifications" })).toHaveAttribute("href", "/notifications");
  });
  it("shows initial loading without claiming the user is caught up", async () => {
    mocks.state.loading = true;
    render(view());
    const dialog = await open();
    expect(within(dialog).getByRole("status")).toHaveTextContent("Loading");
    expect(within(dialog).queryByText("You are all caught up.")).toBeNull();
    expect(
      within(dialog).queryByRole("button", { name: "Mark all as read" }),
    ).toBeNull();
  });
  it("shows a failed load and retry without an empty-success message", async () => {
    mocks.state.error = true;
    const { rerender } = render(view());
    const dialog = await open();
    expect(within(dialog).getByRole("alert")).toBeVisible();
    expect(within(dialog).queryByText("You are all caught up.")).toBeNull();
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry" }));
    expect(mocks.state.reload).toHaveBeenCalledOnce();
    mocks.state.error = false;
    rerender(view());
    expect(within(dialog).queryByRole("alert")).toBeNull();
    expect(within(dialog).getByText("You are all caught up.")).toBeVisible();
  });
  it("keeps read items visible and opening the preview never changes their read state", async () => {
    mocks.state.items = [item("unread"), item("read", true)];
    mocks.state.unreadCount = 1;
    render(view());
    const dialog = await open();
    const rows = within(dialog).getAllByRole("listitem");
    expect(rows).toHaveLength(2);
    expect(rows[0]).toHaveClass("is-unread");
    expect(rows[1]).not.toHaveClass("is-unread");
    expect(rows[0]).toHaveTextContent("Unread");
    expect(rows[1]).toHaveTextContent("Read");
    expect(mocks.state.markRead).not.toHaveBeenCalled();
    expect(mocks.state.markAllRead).not.toHaveBeenCalled();
  });
  it("keeps cached data visible while refreshing, with a loading indicator and disabled mutation", async () => {
    mocks.state.items = [item("cached")];
    mocks.state.unreadCount = 1;
    mocks.state.loading = true;
    render(view());
    const dialog = await open();
    expect(within(dialog).getByText("Example cached")).toBeVisible();
    expect(within(dialog).getByRole("status")).toHaveTextContent("Loading");
    expect(
      within(dialog).getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();
  });
  it("disables mark-all when all loaded items are already read", async () => {
    mocks.state.items = [item("read", true)];
    render(view());
    const dialog = await open();
    expect(
      within(dialog).getByRole("button", { name: "Mark all as read" }),
    ).toBeDisabled();
    expect(within(dialog).getByText("Example read")).toBeVisible();
  });
  it("clears an action error after retrying the authoritative load", async () => {
    mocks.state.items = [item("unread")];
    mocks.state.unreadCount = 1;
    mocks.state.markAllRead.mockRejectedValue(new Error("Offline"));
    render(view());
    const dialog = await open();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Mark all as read" }),
    );
    await within(dialog).findByRole("alert");
    fireEvent.click(within(dialog).getByRole("button", { name: "Retry" }));
    await waitFor(() => expect(within(dialog).queryByRole("alert")).toBeNull());
    expect(mocks.state.reload).toHaveBeenCalledOnce();
  });
});
