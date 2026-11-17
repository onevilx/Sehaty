import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  within,
} from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import i18n from "../../i18n";

const mocks = vi.hoisted(() => ({
  useReceptionReviews: vi.fn(),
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

vi.mock("./useReceptionReviews", () => ({
  useReceptionReviews: mocks.useReceptionReviews,
}));

vi.mock("./useReceptionChat", () => ({
  useReceptionChat: mocks.useReceptionChat,
}));

vi.mock("../../hooks/useSocket", () => ({
  useSocket: () => mocks.socket,
}));

import ReceptionMessagesPage from "./ReceptionMessagesPage";

afterEach(cleanup);

beforeEach(async () => {
  await i18n.changeLanguage("en");
  vi.clearAllMocks();
  mocks.socket.connected = true;
  mocks.useReceptionReviews.mockReturnValue({
    bookings: [],
    isLoading: false,
    errorMessage: null,
  });
  mocks.sendMessage.mockResolvedValue(true);
  mocks.useReceptionChat.mockReturnValue({
    currentUserId: "reception-user",
    messages: [],
    isLoadingHistory: false,
    isSending: false,
    chatError: null,
    isPatientTyping: false,
    sendMessage: mocks.sendMessage,
    sendTyping: mocks.sendTyping,
    clearChatError: mocks.clearChatError,
  });
});

function renderPage() {
  return render(
    <MemoryRouter>
      <ReceptionMessagesPage />
    </MemoryRouter>,
  );
}

describe("ReceptionMessagesPage", () => {
  it("shows the selected booking in the conversation header", () => {
    renderPage();

    const conversation = screen.getByLabelText("Conversation");
    expect(within(conversation).getByText("Lina Mansouri")).toBeInTheDocument();
    expect(within(conversation).getByText("SH-0930")).toBeInTheDocument();
    expect(within(conversation).getByText("In review")).toBeInTheDocument();
    expect(
      within(conversation).getByRole("button", {
        name: "Collapse booking context",
      }),
    ).toBeInTheDocument();
  });

  it("shows the loading conversation state", () => {
    mocks.useReceptionReviews.mockReturnValue({
      bookings: [],
      isLoading: true,
      errorMessage: null,
    });

    renderPage();

    expect(screen.getByText("Loading conversation")).toBeInTheDocument();
  });

  it("shows reconnecting and disconnected recovery feedback", () => {
    renderPage();

    const reconnectAttempt = mocks.socket.io.on.mock.calls.find(
      ([event]) => event === "reconnect_attempt",
    )?.[1] as (() => void) | undefined;
    const connectError = mocks.socket.on.mock.calls.find(
      ([event]) => event === "connect_error",
    )?.[1] as (() => void) | undefined;

    act(() => reconnectAttempt?.());
    expect(
      screen.getByText("Reconnecting. Your draft stays here."),
    ).toBeInTheDocument();

    act(() => connectError?.());
    expect(
      screen.getByText("Connection lost. You can keep drafting."),
    ).toBeInTheDocument();
  });

  it("filters conversations using the search field", () => {
    renderPage();

    fireEvent.change(screen.getByRole("searchbox"), {
      target: { value: "Adam" },
    });

    const inbox = screen.getByLabelText("Conversation inbox");
    expect(within(inbox).getByText("Adam Idrissi")).toBeInTheDocument();
    expect(within(inbox).queryByText("Omar Bennani")).not.toBeInTheDocument();
  });

  it("shows only conversations that need a reply", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Needs reply" }));

    const inbox = screen.getByLabelText("Conversation inbox");
    expect(within(inbox).getByText("Lina Mansouri")).toBeInTheDocument();
    expect(within(inbox).getByText("Omar Bennani")).toBeInTheDocument();
    expect(within(inbox).queryByText("Meryem Alaoui")).not.toBeInTheDocument();
  });

  it("updates the booking context when another conversation is selected", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: /Omar Bennani/i }));

    const context = screen.getByLabelText("Booking context");
    expect(within(context).getByText("Omar Bennani")).toBeInTheDocument();
    expect(within(context).getByText("SH-1015")).toBeInTheDocument();
    expect(within(context).getByText("ECG Machine")).toBeInTheDocument();
  });

  it("does not navigate using a Figma sample identifier", () => {
    renderPage();

    expect(
      screen.getByRole("button", { name: "View appointment" }),
    ).toBeDisabled();
  });

  it("opens the quick replies popup and inserts a reply into the draft", () => {
    renderPage();

    fireEvent.click(screen.getByRole("button", { name: "Quick replies" }));

    const popup = screen.getByRole("dialog", { name: "Quick replies" });
    expect(popup).toBeInTheDocument();
    expect(
      within(popup).getByText("Choose a reply to add to your draft."),
    ).toBeInTheDocument();

    fireEvent.click(
      within(popup).getByRole("button", {
        name: "We’ve received your documents.",
      }),
    );

    expect(screen.queryByRole("dialog", { name: "Quick replies" })).toBeNull();
    expect(screen.getByRole("textbox", { name: "Write a reply…" })).toHaveValue(
      "We’ve received your documents.",
    );
  });

  it("links a backend-backed conversation using its real booking id", async () => {
    mocks.useReceptionReviews.mockReturnValue({
      bookings: [
        {
          id: "real-booking-id",
          patientId: "patient-1",
          resourceId: "resource-1",
          slotId: "slot-1",
          type: "consultation",
          status: "IN_REVIEW",
          createdAt: "2026-11-14T09:30:00.000Z",
          patientName: "Real Patient",
          resourceName: "Dr Real",
          slotStartAt: "2026-11-14T10:00:00.000Z",
          documents: [],
        },
      ],
      isLoading: false,
      errorMessage: null,
    });

    renderPage();

    const link = await screen.findByRole("link", { name: "View appointment" });
    expect(link).toHaveAttribute(
      "href",
      "/reception/reviews/real-booking-id",
    );
    expect(mocks.useReceptionChat).toHaveBeenCalledWith("real-booking-id");
  });

  it("sends a reply through the selected booking chat", async () => {
    mocks.useReceptionReviews.mockReturnValue({
      bookings: [
        {
          id: "real-booking-id",
          patientId: "patient-1",
          resourceId: "resource-1",
          slotId: "slot-1",
          type: "consultation",
          status: "IN_REVIEW",
          createdAt: "2026-11-14T09:30:00.000Z",
          patientName: "Real Patient",
          resourceName: "Dr Real",
          slotStartAt: "2026-11-14T10:00:00.000Z",
          documents: [],
        },
      ],
      isLoading: false,
      errorMessage: null,
    });

    renderPage();

    fireEvent.change(screen.getByRole("textbox", { name: "Write a reply…" }), {
      target: { value: "Your booking is ready." },
    });
    fireEvent.click(screen.getByRole("button", { name: "Send reply" }));

    expect(mocks.sendTyping).toHaveBeenCalledWith(true);
    expect(mocks.sendMessage).toHaveBeenCalledWith("Your booking is ready.");
  });

  it("shows chat errors with retry and dismiss actions", () => {
    mocks.useReceptionChat.mockReturnValue({
      currentUserId: "reception-user",
      messages: [],
      isLoadingHistory: false,
      isSending: false,
      chatError: "The reply could not be sent.",
      isPatientTyping: false,
      sendMessage: mocks.sendMessage,
      sendTyping: mocks.sendTyping,
      clearChatError: mocks.clearChatError,
    });

    renderPage();

    expect(screen.getByRole("alert")).toHaveTextContent(
      "The reply could not be sent.",
    );
    fireEvent.click(screen.getByRole("button", { name: "Dismiss" }));
    expect(mocks.clearChatError).toHaveBeenCalled();
  });

  it("renders the Messages workspace in Arabic", async () => {
    await i18n.changeLanguage("ar");

    renderPage();

    expect(
      screen.getByRole("heading", { level: 1, name: "الرسائل" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("searchbox", { name: "البحث في المحادثات" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "تحتاج إلى رد" }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText("تفاصيل الحجز")).toBeInTheDocument();

    fireEvent.click(screen.getByRole("button", { name: "ردود سريعة" }));
    expect(
      screen.getByRole("dialog", { name: "ردود سريعة" }),
    ).toBeInTheDocument();
    expect(
      screen.getByRole("button", { name: "تسلّمنا وثائقك." }),
    ).toBeInTheDocument();
  });
});
