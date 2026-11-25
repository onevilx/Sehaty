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
  usePatientBookings: vi.fn(),
  useReceptionChat: vi.fn(),
  sendMessage: vi.fn(),
  sendTyping: vi.fn(),
  clearChatError: vi.fn(),
  socket: {
    connected: true,
    on: vi.fn(),
    off: vi.fn(),
    io: {
      on: vi.fn(),
      off: vi.fn(),
    },
  },
}));

vi.mock("../appointments/usePatientBookings", () => ({
  usePatientBookings: mocks.usePatientBookings,
}));

vi.mock("../reception/useReceptionChat", () => ({
  useReceptionChat: mocks.useReceptionChat,
}));

vi.mock("../../auth/AuthContext", () => ({
  useAuth: () => ({ user: { id: "patient-1" } }),
}));

vi.mock("../../hooks/useSocket", () => ({
  useSocket: () => mocks.socket,
}));

vi.mock("../../components/layout/patient-mobile-refresh", () => ({
  usePatientMobileRefresh: vi.fn(),
}));

import PatientMessagesPage from "./PatientMessagesPage";

const bookings = [
  {
    id: "booking-1",
    resourceId: "resource-1",
    type: "consultation",
    reason: "Follow-up",
    status: "IN_REVIEW",
    createdAt: "2026-11-17T09:00:00.000Z",
    slot: {
      startAt: "2026-11-20T10:00:00.000Z",
      endAt: "2026-11-20T10:30:00.000Z",
    },
  },
  {
    id: "booking-2",
    resourceId: "resource-2",
    type: "machine",
    reason: "Scan",
    status: "APPROVED",
    createdAt: "2026-11-16T13:00:00.000Z",
    slot: null,
  },
];

afterEach(cleanup);

beforeEach(async () => {
  await i18n.changeLanguage("en");
  vi.clearAllMocks();
  mocks.socket.connected = true;
  mocks.usePatientBookings.mockReturnValue({
    bookings,
    resourceNames: {
      "resource-1": "Dr Leila Benomar",
      "resource-2": "Ultrasound",
    },
    loading: false,
    error: null,
    refresh: vi.fn(),
  });
  mocks.sendMessage.mockResolvedValue(true);
  mocks.useReceptionChat.mockReturnValue({
    currentUserId: "patient-1",
    messages: [],
    isLoadingHistory: false,
    isSending: false,
    chatError: null,
    isPatientTyping: false,
    canSendChat: true,
    sendMessage: mocks.sendMessage,
    sendTyping: mocks.sendTyping,
    clearChatError: mocks.clearChatError,
  });
});

function renderPage(initialEntry = "/chat") {
  return render(
    <MemoryRouter initialEntries={[initialEntry]}>
      <PatientMessagesPage />
    </MemoryRouter>,
  );
}

describe("PatientMessagesPage", () => {
  it("lists owned visits and opens the selected booking conversation", () => {
    renderPage();

    expect(screen.getByText("Care Conversations")).toBeVisible();
    expect(screen.getAllByText("Dr Leila Benomar").length).toBeGreaterThan(0);
    expect(screen.getAllByText("Ultrasound").length).toBeGreaterThan(0);
    expect(mocks.useReceptionChat).toHaveBeenLastCalledWith("booking-1");

    fireEvent.click(screen.getByRole("button", { name: /Ultrasound/i }));

    const thread = screen.getByLabelText("Conversation");
    expect(within(thread).getByText("Ultrasound")).toBeVisible();
    expect(mocks.useReceptionChat).toHaveBeenLastCalledWith("booking-2");
  });

  it("filters conversations without exposing unrelated visit cards", () => {
    renderPage();

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Ultrasound" },
    });

    const inbox = screen.getByLabelText("Your visits");
    expect(within(inbox).getByText("Ultrasound")).toBeVisible();
    expect(within(inbox).queryByText("Dr Leila Benomar")).toBeNull();
  });

  it("sends a message through the secure booking chat hook", async () => {
    renderPage("/chat?bookingId=booking-1");

    fireEvent.change(
      screen.getByRole("textbox", { name: "Write to Reception…" }),
      {
        target: { value: "I uploaded the replacement." },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(mocks.sendTyping).toHaveBeenCalledWith(true);
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      "I uploaded the replacement.",
    );
  });

  it("sends once with Enter and leaves Shift+Enter available for a new line", async () => {
    renderPage("/chat?bookingId=booking-1");

    const composer = screen.getByRole("textbox", {
      name: "Write to Reception…",
    });
    fireEvent.change(composer, {
      target: { value: "I uploaded the replacement." },
    });

    expect(fireEvent.keyDown(composer, { key: "Enter", shiftKey: true })).toBe(
      true,
    );
    expect(mocks.sendMessage).not.toHaveBeenCalled();

    expect(fireEvent.keyDown(composer, { key: "Enter" })).toBe(false);
    await waitFor(() => expect(mocks.sendMessage).toHaveBeenCalledTimes(1));
    expect(mocks.sendMessage).toHaveBeenCalledWith(
      "I uploaded the replacement.",
    );
  });

  it("does not send while composing text or from a repeated Enter keydown", async () => {
    renderPage("/chat?bookingId=booking-1");

    const composer = screen.getByRole("textbox", {
      name: "Write to Reception…",
    });
    fireEvent.change(composer, { target: { value: "مرحباً" } });

    fireEvent.keyDown(composer, { key: "Enter", isComposing: true });
    fireEvent.keyDown(composer, { key: "Enter", repeat: true });
    expect(mocks.sendMessage).not.toHaveBeenCalled();

    fireEvent.keyDown(composer, { key: "Enter" });
    await waitFor(() => expect(mocks.sendMessage).toHaveBeenCalledTimes(1));
    fireEvent.keyDown(composer, { key: "Enter", repeat: true });
    expect(mocks.sendMessage).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["an empty draft", "", true, false, true],
    ["the socket is disconnected", "Blocked", false, false, true],
    ["a message is already sending", "Blocked", true, true, true],
    ["chat permission is denied", "Blocked", true, false, false],
  ])(
    "blocks Enter when %s",
    (_label, value, connected, isSending, canSendChat) => {
      mocks.socket.connected = connected;
      mocks.useReceptionChat.mockReturnValue({
        currentUserId: "patient-1",
        messages: [],
        isLoadingHistory: false,
        isSending,
        chatError: null,
        isPatientTyping: false,
        canSendChat,
        sendMessage: mocks.sendMessage,
        sendTyping: mocks.sendTyping,
        clearChatError: mocks.clearChatError,
      });

      renderPage("/chat?bookingId=booking-1");
      const composer = screen.getByRole("textbox", {
        name: "Write to Reception…",
      });
      if (value) fireEvent.change(composer, { target: { value } });
      fireEvent.keyDown(composer, { key: "Enter" });

      expect(mocks.sendMessage).not.toHaveBeenCalled();
      expect(
        screen.getByRole("button", { name: /Send|Sending/ }),
      ).toBeDisabled();
    },
  );

  it("supports the Arabic RTL mobile conversation flow", async () => {
    await i18n.changeLanguage("ar");
    const { container } = renderPage();

    fireEvent.click(screen.getByRole("button", { name: /Ultrasound/i }));

    expect(
      container.querySelector(".patient-care-conversations"),
    ).toHaveAttribute("dir", "rtl");
    expect(container.querySelector(".patient-care-conversations")).toHaveClass(
      "is-thread-open",
    );
    expect(screen.getByRole("button", { name: /المحادثات/i })).toBeVisible();
  });

  it("renders the patient conversation in French with LTR direction", async () => {
    await i18n.changeLanguage("fr");
    const { container } = renderPage();

    expect(screen.getByText("Conversations de soins")).toBeVisible();
    expect(screen.getByLabelText("Vos visites")).toBeVisible();
    expect(
      container.querySelector(".patient-care-conversations"),
    ).toHaveAttribute("dir", "ltr");
  });

  it("provides interactive development data without calling a real chat", async () => {
    renderPage("/chat?demo=1");

    expect(await screen.findByText("Identity document")).toBeVisible();
    expect(screen.getAllByText("Youssef Talai").length).toBeGreaterThan(0);
    expect(mocks.useReceptionChat).toHaveBeenLastCalledWith(null);

    fireEvent.change(
      screen.getByRole("textbox", { name: "Write to Reception…" }),
      {
        target: { value: "I have the replacement ready." },
      },
    );
    fireEvent.click(screen.getByRole("button", { name: "Send" }));

    expect(
      await screen.findByText("I have the replacement ready."),
    ).toBeVisible();
    expect(mocks.sendMessage).not.toHaveBeenCalled();
  });

  it("automatically shows demo visits when development has no backend records", async () => {
    mocks.usePatientBookings.mockReturnValue({
      bookings: [],
      resourceNames: {},
      loading: false,
      error: null,
      refresh: vi.fn(),
    });

    renderPage();

    expect(await screen.findByText("Identity document")).toBeVisible();
    expect(screen.getAllByText("Youssef Talai").length).toBeGreaterThan(0);
    expect(mocks.useReceptionChat).toHaveBeenLastCalledWith(null);
  });

  it("keeps the real empty state available with demo disabled", () => {
    mocks.usePatientBookings.mockReturnValue({
      bookings: [],
      resourceNames: {},
      loading: false,
      error: null,
      refresh: vi.fn(),
    });

    renderPage("/chat?demo=0");

    expect(screen.getByText("No care conversations yet")).toBeVisible();
    expect(screen.queryByText("Youssef Talai")).toBeNull();
  });
});
