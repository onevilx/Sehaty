import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { ApiError } from "../api/api-client";
import i18n from "../i18n";
import ProfilePage from "../app/profile/ProfilePage";
import { CircleProvider } from "./CircleProvider";
import { CircleDashboardPreview } from "./CircleDashboardPreview";
import type { CircleSnapshot } from "./types";

const mocks = vi.hoisted(() => ({
  auth: vi.fn(),
  request: vi.fn(),
  listeners: new Map<string, Set<(payload?: unknown) => void>>(),
  socket: { connected: true, on: vi.fn(), off: vi.fn() },
}));
vi.mock("../auth/AuthContext", () => ({ useAuth: mocks.auth }));
vi.mock("../api/useAuthenticatedRequest", () => ({
  useAuthenticatedRequest: () => mocks.request,
}));
vi.mock("../hooks/useSocket", () => ({ useSocket: () => mocks.socket }));

const self = {
  id: "aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa",
  full_name: "Patient A",
  email: "self@example.test",
  roles: ["patient"],
  avatar_url: null,
  locale: "en",
  twofa_enabled: false,
  created_at: "2026-01-01",
};
const friend = {
  id: "bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb",
  full_name: "Nadia Rami",
  avatar_url: null,
};
const invitation = {
  id: "invitation-1",
  status: "PENDING" as const,
  created_at: "2026-11-24",
  user: {
    id: "cccccccc-cccc-4ccc-8ccc-cccccccccccc",
    full_name: "Omar Idrissi",
    avatar_url: null,
  },
};
function snapshot(): CircleSnapshot {
  return {
    friends: [
      {
        id: "friendship-1",
        status: "ACCEPTED",
        created_at: "2026-11-01",
        user: friend,
        online: true,
      },
    ],
    incoming: [invitation],
    outgoing: [
      {
        ...invitation,
        id: "outgoing-1",
        user: { ...invitation.user, full_name: "Salma Bennis" },
      },
    ],
  };
}
let data: CircleSnapshot;
function emit(event: string, payload?: unknown) {
  act(() => {
    mocks.listeners.get(event)?.forEach((listener) => listener(payload));
  });
}
function tree() {
  return (
    <CircleProvider>
      <MemoryRouter initialEntries={["/profile?section=circle"]}>
        <ProfilePage />
        <CircleDashboardPreview />
      </MemoryRouter>
    </CircleProvider>
  );
}
async function start() {
  const result = render(tree());
  await screen.findByText("Nadia Rami");
  return result;
}
async function add() {
  fireEvent.click(screen.getByRole("button", { name: "Add connection" }));
  return screen.findByRole("dialog");
}

beforeEach(async () => {
  vi.clearAllMocks();
  mocks.listeners.clear();
  mocks.socket.connected = true;
  mocks.socket.on.mockImplementation(
    (name: string, listener: (payload?: unknown) => void) => {
      if (!mocks.listeners.has(name)) mocks.listeners.set(name, new Set());
      mocks.listeners.get(name)!.add(listener);
      return mocks.socket;
    },
  );
  mocks.socket.off.mockImplementation(
    (name: string, listener: (payload?: unknown) => void) => {
      mocks.listeners.get(name)?.delete(listener);
      return mocks.socket;
    },
  );
  mocks.auth.mockReturnValue({ user: self, replaceUser: vi.fn() });
  data = snapshot();
  mocks.request.mockImplementation(
    async (path: string, options?: RequestInit) => {
      if (path === "/users/me/circle" && !options) return structuredClone(data);
      if (path === `/users/${friend.id}/profile`)
        return {
          ...friend,
          online: true,
          email: "private@example.test",
          note: "PRIVATE CLINICAL NOTE",
        };
      if (options?.method === "POST") return invitation;
      return undefined;
    },
  );
  await i18n.changeLanguage("en");
});
afterEach(cleanup);

describe("My Circle profile and shared state", () => {
  it("does not overwrite a newer presence event with an in-flight REST snapshot", async () => {
    await start();
    let finish!: (value: CircleSnapshot) => void;
    mocks.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    emit("connect");
    emit("circle.presence", { user_id: friend.id, online: false });
    emit("circle.presence", { user_id: "unrelated", online: true });
    await act(async () => finish(snapshot()));
    expect(screen.getByText("Offline", { exact: true })).toBeVisible();
    expect(
      screen.queryByText("Online", { exact: true }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("0 online")).toHaveLength(2);
  });
  it("adds Circle to all four account tabs and shares one snapshot with the dashboard", async () => {
    await start();
    const nav = screen.getByRole("navigation", { name: "Account settings" });
    expect(within(nav).getAllByRole("link")).toHaveLength(4);
    expect(
      within(nav).getByRole("link", { name: "My Circle" }),
    ).toHaveAttribute("aria-current", "page");
    expect(
      screen.getByRole("link", { name: "View my circle" }),
    ).toHaveAttribute("href", "/profile?section=circle");
    expect(
      mocks.request.mock.calls.filter(([url]) => url === "/users/me/circle"),
    ).toHaveLength(1);
    expect(screen.getAllByText("1 online")).toHaveLength(2);
  });
  it("updates only accepted friends and marks presence unknown on disconnect until a reconnect snapshot", async () => {
    await start();
    emit("circle.presence", { user_id: friend.id, online: false });
    expect(screen.getByText("Offline")).toBeVisible();
    emit("circle.presence", { user_id: invitation.user.id, online: true });
    expect(
      screen.queryByText("Online", { exact: true }),
    ).not.toBeInTheDocument();
    mocks.socket.connected = false;
    emit("disconnect");
    expect(screen.getAllByText("Reconnecting…").length).toBeGreaterThan(0);
    expect(
      screen.queryByText("Offline", { exact: true }),
    ).not.toBeInTheDocument();
    mocks.socket.connected = true;
    emit("connect");
    await screen.findByText("Online", { exact: true });
    expect(
      mocks.request.mock.calls.filter(([url]) => url === "/users/me/circle"),
    ).toHaveLength(2);
  });
  it("does not show unavailable endpoints as an empty Circle, and retries", async () => {
    mocks.request.mockRejectedValueOnce(new ApiError("Not found", 404));
    render(tree());
    await screen.findByRole("alert");
    expect(
      screen.queryByText("Your circle starts here"),
    ).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Try again" }));
    await screen.findByText("Nadia Rami");
  });
  it("renders the actual empty Circle and empty invitation states", async () => {
    data = { friends: [], incoming: [], outgoing: [] };
    render(tree());
    await screen.findByText("Your circle starts here");
    expect(screen.getByText("No incoming invitations.")).toBeInTheDocument();
    fireEvent.click(screen.getByRole("button", { name: "Sent", exact: true }));
    expect(screen.getByText("No sent invitations.")).toBeInTheDocument();
  });
  it("clears old-account data immediately and ignores a late old-account snapshot", async () => {
    let finish!: (value: CircleSnapshot) => void;
    mocks.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    const view = render(tree());
    await waitFor(() => expect(mocks.request).toHaveBeenCalled());
    mocks.auth.mockReturnValue({
      user: { ...self, id: "new-account", full_name: "New Patient" },
      replaceUser: vi.fn(),
    });
    data = { friends: [], incoming: [], outgoing: [] };
    view.rerender(tree());
    await screen.findByText("Your circle starts here");
    await act(async () => finish(snapshot()));
    expect(screen.queryByText("Nadia Rami")).not.toBeInTheDocument();
  });
  it("does not render stale presence as online when the initial socket is disconnected", async () => {
    mocks.socket.connected = false;
    await start();
    expect(
      screen.queryByText("Online", { exact: true }),
    ).not.toBeInTheDocument();
    expect(screen.getAllByText("Reconnecting…").length).toBeGreaterThan(0);
  });
});

describe("Circle invitations, profiles and privacy", () => {
  it("validates missing, malformed and self IDs without sending a request", async () => {
    await start();
    const dialog = await add();
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send request" }),
    );
    expect(within(dialog).getByRole("alert")).toHaveTextContent(
      "valid, complete Account ID",
    );
    fireEvent.change(within(dialog).getByLabelText("Account ID"), {
      target: { value: self.id },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send request" }),
    );
    expect(within(dialog).getByRole("alert")).toHaveTextContent("yourself");
    expect(
      mocks.request.mock.calls.some(
        ([, options]) => options?.method === "POST",
      ),
    ).toBe(false);
  });
  it("sends the trimmed target ID once, waits for success and refreshes the snapshot", async () => {
    await start();
    const dialog = await add();
    let finish!: (value: typeof invitation) => void;
    mocks.request.mockImplementationOnce(
      () =>
        new Promise((resolve) => {
          finish = resolve;
        }),
    );
    fireEvent.change(within(dialog).getByLabelText("Account ID"), {
      target: { value: `  ${invitation.user.id}  ` },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send request" }),
    );
    expect(
      within(dialog).getByRole("button", { name: "Sending", exact: true }),
    ).toBeDisabled();
    expect(
      screen.queryByRole("heading", { name: "Invitation sent" }),
    ).not.toBeInTheDocument();
    await act(async () => finish(invitation));
    expect(
      await screen.findByRole("heading", { name: "Invitation sent" }),
    ).toBeVisible();
    expect(mocks.request).toHaveBeenCalledWith("/users/me/circle", {
      method: "POST",
      body: JSON.stringify({ target_user_id: invitation.user.id }),
    });
  });
  it("keeps failed invitations editable without claiming success", async () => {
    await start();
    const dialog = await add();
    mocks.request.mockRejectedValueOnce(new ApiError("Conflict", 409));
    fireEvent.change(within(dialog).getByLabelText("Account ID"), {
      target: { value: invitation.user.id },
    });
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Send request" }),
    );
    expect(await within(dialog).findByRole("alert")).toHaveTextContent(
      "already exists",
    );
    expect(
      within(dialog).getByRole("button", { name: "Send request" }),
    ).toBeEnabled();
  });
  it.each([
    ["Accept", "PATCH", "invitation-1"],
    ["Decline", "DELETE", "invitation-1"],
    ["Cancel request", "DELETE", "outgoing-1"],
  ])("uses the agreed route for %s", async (label, method, id) => {
    await start();
    if (label === "Cancel request")
      fireEvent.click(
        screen.getByRole("button", { name: "Sent", exact: true }),
      );
    fireEvent.click(screen.getByRole("button", { name: label, exact: true }));
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(`/users/me/circle/${id}`, {
        method,
        ...(method === "PATCH"
          ? { body: JSON.stringify({ action: "accept" }) }
          : {}),
      }),
    );
  });
  it("copies the complete ID and reveals it for manual copying if the clipboard is blocked", async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, "clipboard", {
      configurable: true,
      value: { writeText },
    });
    await start();
    fireEvent.click(screen.getByRole("button", { name: "Copy ID" }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(self.id));
    writeText.mockRejectedValueOnce(new Error("Denied"));
    fireEvent.click(screen.getByRole("button", { name: "Copy ID" }));
    const dialog = await screen.findByRole("dialog");
    expect(within(dialog).getByText(self.id)).toHaveAttribute("dir", "ltr");
  });
  it("fetches the protected profile and renders no private fields or invented timestamps", async () => {
    await start();
    fireEvent.click(
      screen.getByRole("button", { name: "View Nadia Rami’s profile" }),
    );
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Connection details");
    expect(mocks.request).toHaveBeenCalledWith(`/users/${friend.id}/profile`);
    expect(
      within(dialog).queryByText("private@example.test"),
    ).not.toBeInTheDocument();
    expect(
      within(dialog).queryByText("PRIVATE CLINICAL NOTE"),
    ).not.toBeInTheDocument();
    expect(within(dialog).getAllByText("Not available")).toHaveLength(2);
    data = { friends: [], incoming: [], outgoing: [] };
    emit("circle.changed", {});
    await waitFor(() =>
      expect(screen.queryByRole("dialog")).not.toBeInTheDocument(),
    );
  });
  it("renders actual member and connection dates from the protected backend contract", async () => {
    await start();
    mocks.request.mockResolvedValueOnce({
      ...friend,
      online: true,
      member_since: "2025-05-18T12:00:00Z",
      connected_since: "2026-11-06T12:00:00Z",
    });
    fireEvent.click(screen.getByRole("button", { name: "View Nadia Rami’s profile" }));
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("May 18, 2025");
    expect(within(dialog).getByText("Nov 6, 2026")).toBeVisible();
    expect(within(dialog).queryByText("Not available")).not.toBeInTheDocument();
  });
  it("requires confirmation before removing a connection", async () => {
    await start();
    fireEvent.click(
      screen.getByRole("button", { name: "View Nadia Rami’s profile" }),
    );
    let dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Connection details");
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove connection" }),
    );
    dialog = await screen.findByRole("dialog", { name: "Remove connection?" });
    expect(
      mocks.request.mock.calls.some(
        ([, options]) => options?.method === "DELETE",
      ),
    ).toBe(false);
    fireEvent.click(
      within(dialog).getByRole("button", { name: "Remove connection" }),
    );
    await waitFor(() =>
      expect(mocks.request).toHaveBeenCalledWith(
        "/users/me/circle/friendship-1",
        { method: "DELETE" },
      ),
    );
  });
  it("shows a failed profile without displaying the cached friend identity as an authorized profile", async () => {
    await start();
    mocks.request.mockRejectedValueOnce(new ApiError("Not found", 404));
    fireEvent.click(
      screen.getByRole("button", { name: "View Nadia Rami’s profile" }),
    );
    const dialog = await screen.findByRole("dialog");
    await within(dialog).findByText("Profile unavailable");
    expect(within(dialog).queryByText("Nadia Rami")).not.toBeInTheDocument();
  });
  it.each(["ar", "fr"])(
    "translates the Circle UI in %s and keeps Account IDs LTR",
    async (locale) => {
      await i18n.changeLanguage(locale);
      await start();
      expect(
        screen.queryByRole("heading", { name: "Your connections" }),
      ).not.toBeInTheDocument();
      expect(
        screen.getByRole("heading", {
          name: locale === "ar" ? "جهات اتصالك" : "Vos contacts",
        }),
      ).toBeVisible();
      expect(document.querySelector(".circle-tab")).toHaveAttribute(
        "dir",
        locale === "ar" ? "rtl" : "ltr",
      );
      expect(document.querySelector(".circle-id-value bdi")).toHaveAttribute(
        "dir",
        "ltr",
      );
    },
  );
});
