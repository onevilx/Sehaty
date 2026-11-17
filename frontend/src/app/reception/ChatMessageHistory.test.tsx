import { cleanup, render, screen } from "@testing-library/react";
import { MemoryRouter } from "react-router";
import { afterEach, beforeAll, describe, expect, it, vi } from "vitest";

import i18n from "../../i18n";
import type { ChatMessage } from "./chat-types";
import { ChatMessageHistory } from "./ChatMessageHistory";

const messages: ChatMessage[] = [
  {
    id: "incoming",
    bookingId: "booking-1",
    sessionId: "session-1",
    senderId: "patient-1",
    text: "I uploaded a clearer copy.",
    kind: "text",
    sentAt: "2026-11-17T09:30:00.000Z",
  },
  {
    id: "outgoing",
    bookingId: "booking-1",
    sessionId: "session-1",
    senderId: "reception-user",
    text: "Thank you. We will review it now.",
    kind: "text",
    sentAt: "2026-11-17T09:31:00.000Z",
  },
  {
    id: "document-request",
    bookingId: "booking-1",
    sessionId: "session-1",
    senderId: "reception-user",
    text: "Please upload the front and back of your ID.",
    kind: "doc_request",
    sentAt: "2026-11-17T09:32:00.000Z",
  },
  {
    id: "system",
    bookingId: "booking-1",
    sessionId: "session-1",
    senderId: "reception-user",
    text: "Document replacement received",
    kind: "system",
    sentAt: "2026-11-17T09:33:00.000Z",
  },
];

beforeAll(async () => {
  await i18n.changeLanguage("en");
  Object.defineProperty(Element.prototype, "scrollIntoView", {
    configurable: true,
    value: vi.fn(),
  });
});

afterEach(cleanup);

describe("ChatMessageHistory", () => {
  it("renders incoming, outgoing, document and system message variants", () => {
    const { container } = render(
      <MemoryRouter>
        <ChatMessageHistory
          bookingId="booking-1"
          currentUserId="reception-user"
          patientName="Lina Mansouri"
          messages={messages}
          isLoading={false}
          isPatientTyping
        />
      </MemoryRouter>,
    );

    expect(container.querySelector(".messages-message.incoming")).toHaveTextContent(
      "I uploaded a clearer copy.",
    );
    expect(container.querySelector(".messages-message.outgoing")).toHaveTextContent(
      "Thank you. We will review it now.",
    );
    expect(screen.getByText("Document request")).toBeInTheDocument();
    expect(
      screen.getByRole("link", { name: "Open document review" }),
    ).toHaveAttribute("href", "/reception/reviews/booking-1");
    expect(screen.getByText("Document replacement received")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Patient is typing");
  });

  it("keeps the typing state visible before the first message arrives", () => {
    render(
      <MemoryRouter>
        <ChatMessageHistory
          bookingId="booking-1"
          currentUserId="reception-user"
          patientName="Lina Mansouri"
          messages={[]}
          isLoading={false}
          isPatientTyping
        />
      </MemoryRouter>,
    );

    expect(screen.getByText("No messages yet")).toBeInTheDocument();
    expect(screen.getByRole("status")).toHaveTextContent("Patient is typing");
  });
});
