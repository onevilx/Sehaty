import {
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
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
const view = () => (
  <I18nextProvider i18n={i18n}>
    <MemoryRouter initialEntries={["/doctor"]}>
      <AppShell role="doctor" />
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
