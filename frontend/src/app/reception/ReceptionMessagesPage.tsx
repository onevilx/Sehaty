import {
  ArrowRight,
  ChevronDown,
  FileText,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router";

import { useSocket } from "../../hooks/useSocket";
import {
  type StaffReviewBooking,
  useReceptionReviews,
} from "./useReceptionReviews";

type MessageFilter = "all" | "reply" | "waiting" | "documents";
type MessageConnectionState = "connected" | "reconnecting" | "disconnected";

interface ReceptionConversation {
  id: string;
  bookingId: string | null;
  reference: string;
  patientName: string;
  initials: string;
  resourceName: string;
  visitType: string;
  visitTime: string;
  bookingStatus: string;
  latestMessage: string;
  latestTime: string;
  needsReply: boolean;
  waitingOnPatient: boolean;
  documentFollowUp: boolean;
  unread: boolean;
  documentName: string;
  documentStatus: string;
}

const SAMPLE_CONVERSATIONS: ReceptionConversation[] = [
  {
    id: "lina",
    bookingId: null,
    reference: "SH-0930",
    patientName: "Lina Mansouri",
    initials: "LM",
    resourceName: "Youssef Talai",
    visitType: "Consultation",
    visitTime: "Not available yet",
    bookingStatus: "In review",
    latestMessage: "I’ve uploaded a clearer copy.",
    latestTime: "09:42",
    needsReply: true,
    waitingOnPatient: false,
    documentFollowUp: true,
    unread: true,
    documentName: "Identity document",
    documentStatus: "Replacement received",
  },
  {
    id: "omar",
    bookingId: null,
    reference: "SH-1015",
    patientName: "Omar Bennani",
    initials: "OB",
    resourceName: "ECG Machine",
    visitType: "Machine visit",
    visitTime: "Today · 10:15",
    bookingStatus: "In review",
    latestMessage: "Do you need anything else from me?",
    latestTime: "09:34",
    needsReply: true,
    waitingOnPatient: false,
    documentFollowUp: false,
    unread: true,
    documentName: "Identity document",
    documentStatus: "Accepted",
  },
  {
    id: "meryem",
    bookingId: null,
    reference: "SH-1030",
    patientName: "Meryem Alaoui",
    initials: "MA",
    resourceName: "Ultrasound Machine",
    visitType: "Machine visit",
    visitTime: "Not available yet",
    bookingStatus: "In review",
    latestMessage: "Reception: Please add your medical referral.",
    latestTime: "09:18",
    needsReply: false,
    waitingOnPatient: true,
    documentFollowUp: true,
    unread: false,
    documentName: "Medical referral",
    documentStatus: "Missing",
  },
  {
    id: "nadia",
    bookingId: null,
    reference: "SH-1100",
    patientName: "Nadia El Amrani",
    initials: "NE",
    resourceName: "Abderrahmane Abdoullah",
    visitType: "Consultation",
    visitTime: "Not available yet",
    bookingStatus: "In review",
    latestMessage: "Reception: We’ll update you here.",
    latestTime: "08:56",
    needsReply: false,
    waitingOnPatient: true,
    documentFollowUp: false,
    unread: false,
    documentName: "Identity document",
    documentStatus: "Accepted",
  },
  {
    id: "adam",
    bookingId: null,
    reference: "SH-1130",
    patientName: "Adam Idrissi",
    initials: "AI",
    resourceName: "Abderrahmane Sebban",
    visitType: "Consultation",
    visitTime: "Not available yet",
    bookingStatus: "Submitted",
    latestMessage: "Thank you. I’ve attached my ID.",
    latestTime: "08:41",
    needsReply: false,
    waitingOnPatient: false,
    documentFollowUp: true,
    unread: false,
    documentName: "Identity document",
    documentStatus: "Pending review",
  },
];

const FILTERS: Array<{ value: MessageFilter; label: string }> = [
  { value: "all", label: "All" },
  { value: "reply", label: "Needs reply" },
  { value: "waiting", label: "Waiting on patient" },
  { value: "documents", label: "Document follow-ups" },
];

function formatVisitTime(startAt: string | null) {
  if (!startAt) return "Not available yet";

  return new Intl.DateTimeFormat(undefined, {
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(startAt));
}

function formatBookingStatus(status: StaffReviewBooking["status"]) {
  if (status === "IN_REVIEW") return "In review";
  if (status === "SUBMITTED") return "Submitted";
  if (status === "APPROVED") return "Approved";
  return "Rejected";
}

function formatDocumentStatus(status: string | undefined) {
  if (!status) return "No document submitted";
  if (status === "CORRECTION_REQUIRED") return "Correction requested";
  if (status === "PENDING_REVIEW") return "Replacement received";
  if (status === "APPROVED") return "Accepted";
  if (status === "REJECTED") return "Rejected";
  return "Pending review";
}

function conversationFromBooking(
  booking: StaffReviewBooking,
): ReceptionConversation {
  const document = booking.documents[0];
  const needsReply = booking.documents.some(
    (item) => item.status === "PENDING_REVIEW",
  );
  const waitingOnPatient = booking.documents.some(
    (item) => item.status === "CORRECTION_REQUIRED",
  );

  return {
    id: booking.id,
    bookingId: booking.id,
    reference: booking.id.slice(0, 8).toUpperCase(),
    patientName: booking.patientName ?? "Unknown patient",
    initials: (booking.patientName ?? "Unknown patient")
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join(""),
    resourceName: booking.resourceName ?? "Resource not assigned",
    visitType: booking.type === "machine" ? "Machine visit" : "Consultation",
    visitTime: formatVisitTime(booking.slotStartAt),
    bookingStatus: formatBookingStatus(booking.status),
    latestMessage: waitingOnPatient
      ? "Reception requested a document correction."
      : needsReply
        ? "A replacement document is ready for review."
        : "Booking conversation",
    latestTime: new Intl.DateTimeFormat(undefined, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(booking.createdAt)),
    needsReply,
    waitingOnPatient,
    documentFollowUp: booking.documents.length > 0,
    unread: needsReply,
    documentName: document?.docType ?? "Required document",
    documentStatus: formatDocumentStatus(document?.status),
  };
}

export default function ReceptionMessagesPage() {
  const socket = useSocket();
  const { bookings, isLoading, errorMessage } = useReceptionReviews();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MessageFilter>("all");
  const [selectedId, setSelectedId] = useState(
    SAMPLE_CONVERSATIONS[0]?.id ?? "",
  );
  const [isContextOpen, setIsContextOpen] = useState(true);
  const [connectionState, setConnectionState] =
    useState<MessageConnectionState>(
      socket.connected ? "connected" : "reconnecting",
    );

  useEffect(() => {
    const handleConnect = () => setConnectionState("connected");
    const handleDisconnect = () => setConnectionState("disconnected");
    const handleReconnectAttempt = () => setConnectionState("reconnecting");
    const handleConnectError = () => setConnectionState("disconnected");

    socket.on("connect", handleConnect);
    socket.on("disconnect", handleDisconnect);
    socket.on("connect_error", handleConnectError);
    socket.io.on("reconnect_attempt", handleReconnectAttempt);

    return () => {
      socket.off("connect", handleConnect);
      socket.off("disconnect", handleDisconnect);
      socket.off("connect_error", handleConnectError);
      socket.io.off("reconnect_attempt", handleReconnectAttempt);
    };
  }, [socket]);

  const availableConversations = useMemo(
    () =>
      bookings.length > 0
        ? bookings.map(conversationFromBooking)
        : SAMPLE_CONVERSATIONS,
    [bookings],
  );

  useEffect(() => {
    if (
      availableConversations.length > 0 &&
      !availableConversations.some(
        (conversation) => conversation.id === selectedId,
      )
    ) {
      setSelectedId(availableConversations[0].id);
    }
  }, [availableConversations, selectedId]);

  const conversations = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();

    return availableConversations.filter((conversation) => {
      const matchesQuery =
        !normalizedQuery ||
        [
          conversation.patientName,
          conversation.reference,
          conversation.resourceName,
        ].some((value) => value.toLowerCase().includes(normalizedQuery));

      const matchesFilter =
        filter === "all" ||
        (filter === "reply" && conversation.needsReply) ||
        (filter === "waiting" && conversation.waitingOnPatient) ||
        (filter === "documents" && conversation.documentFollowUp);

      return matchesQuery && matchesFilter;
    });
  }, [availableConversations, filter, query]);

  const selectedConversation =
    availableConversations.find(
      (conversation) => conversation.id === selectedId,
    ) ?? null;
  const replyCount = availableConversations.filter(
    (conversation) => conversation.needsReply,
  ).length;
  const connectionLabel =
    connectionState === "connected"
      ? "Live updates connected"
      : connectionState === "reconnecting"
        ? "Reconnecting"
        : "Connection lost";

  return (
    <section className="messages-page">
      <header className="messages-page-heading">
        <div>
          <p className="messages-page-eyebrow">PATIENT COMMUNICATION</p>
          <h1>Messages</h1>
          <p>Stay connected with patients about their visits.</p>
        </div>

        <div
          className={`messages-connection-status ${connectionState}`}
          role="status"
        >
          <span aria-hidden="true" />
          {connectionLabel}
        </div>
      </header>

      <div
        className={`messages-workspace${isContextOpen ? "" : " context-collapsed"}`}
      >
        <aside className="messages-inbox" aria-label="Conversation inbox">
          <div className="messages-inbox-header">
            <div className="messages-inbox-title">
              <div>
                <h2>Inbox</h2>
                <p>Booking conversations</p>
              </div>
              <span>{replyCount} need reply</span>
            </div>

            <label className="messages-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder="Search conversations"
                aria-label="Search conversations"
              />
              <ChevronDown size={16} aria-hidden="true" />
            </label>

            <div className="messages-filters" aria-label="Conversation filters">
              {FILTERS.map((option) => (
                <button
                  key={option.value}
                  type="button"
                  className={filter === option.value ? "active" : ""}
                  aria-pressed={filter === option.value}
                  onClick={() => setFilter(option.value)}
                >
                  {option.label}
                </button>
              ))}
            </div>
          </div>

          <div className="messages-inbox-list">
            {conversations.length > 0 ? (
              conversations.map((conversation) => (
                <button
                  key={conversation.id}
                  type="button"
                  className={`messages-conversation-row${
                    conversation.id === selectedId ? " selected" : ""
                  }`}
                  onClick={() => {
                    setSelectedId(conversation.id);
                    setIsContextOpen(true);
                  }}
                >
                  <span className="messages-patient-initials">
                    {conversation.initials}
                  </span>

                  <span className="messages-row-copy">
                    <span className="messages-row-heading">
                      <strong>{conversation.patientName}</strong>
                      <time>{conversation.latestTime}</time>
                      {conversation.unread ? (
                        <i aria-label="Unread conversation" />
                      ) : null}
                    </span>
                    <span className="messages-row-reference">
                      <span>{conversation.resourceName}</span>
                      <small>{conversation.reference}</small>
                    </span>
                    <span className="messages-row-preview">
                      {conversation.latestMessage}
                    </span>
                  </span>
                </button>
              ))
            ) : (
              <div className="messages-empty-state">
                <strong>No matching conversations</strong>
                <p>Try another patient, booking reference or resource.</p>
                <button type="button" onClick={() => setQuery("")}>
                  Clear search
                </button>
              </div>
            )}
          </div>
        </aside>

        <section className="messages-conversation" aria-label="Conversation">
          {isLoading ? (
            <div className="messages-conversation-state" role="status">
              <strong>Loading conversation</strong>
              <span>Preparing the selected booking context.</span>
            </div>
          ) : errorMessage ? (
            <div className="messages-conversation-state error" role="alert">
              <strong>Conversation unavailable</strong>
              <span>{errorMessage}</span>
            </div>
          ) : selectedConversation ? (
            <>
              <header className="messages-conversation-header">
                <div className="messages-conversation-identity">
                  <strong>{selectedConversation.patientName}</strong>
                  <div>
                    <b>{selectedConversation.reference}</b>
                    <span>{selectedConversation.resourceName}</span>
                  </div>
                </div>

                <span className="messages-conversation-status">
                  {selectedConversation.bookingStatus}
                </span>

                <button
                  type="button"
                  className="messages-context-toggle"
                  onClick={() => setIsContextOpen((isOpen) => !isOpen)}
                  aria-label={
                    isContextOpen
                      ? "Collapse booking context"
                      : "Open booking context"
                  }
                  aria-pressed={isContextOpen}
                >
                  {isContextOpen ? (
                    <PanelRightClose size={18} aria-hidden="true" />
                  ) : (
                    <PanelRightOpen size={18} aria-hidden="true" />
                  )}
                </button>
              </header>

              {connectionState !== "connected" ? (
                <div
                  className={`messages-recovery-banner ${connectionState}`}
                  role="status"
                >
                  {connectionState === "reconnecting"
                    ? "Reconnecting. Your draft stays here."
                    : "Connection lost. You can keep drafting."}
                </div>
              ) : null}

              <div className="messages-history-state">
                <strong>No messages yet</strong>
                <span>
                  Messages linked to this booking will appear here.
                </span>
              </div>
            </>
          ) : (
            <div className="messages-conversation-placeholder">
              <h2>Choose a conversation</h2>
              <p>Open a booking conversation from the inbox to read or reply.</p>
            </div>
          )}
        </section>

        {isContextOpen ? (
          <aside
            className="messages-booking-context"
            aria-label="Booking context"
          >
            <div className="messages-context-heading">
              <h2>Booking context</h2>
              <button
                type="button"
                onClick={() => setIsContextOpen(false)}
                aria-label="Collapse booking context"
              >
                <PanelRightClose size={18} aria-hidden="true" />
              </button>
            </div>

            {selectedConversation ? (
              <div className="messages-context-content">
                <div className="messages-booking-summary">
                  <strong>{selectedConversation.patientName}</strong>
                  <b>{selectedConversation.reference}</b>
                  <span>{selectedConversation.resourceName}</span>
                  <small>{selectedConversation.visitType}</small>
                </div>

                <div className="messages-visit-time">
                  <small>Visit time</small>
                  <strong>{selectedConversation.visitTime}</strong>
                </div>

                <span className="messages-booking-status">
                  {selectedConversation.bookingStatus}
                </span>

                {selectedConversation.bookingId ? (
                  <Link
                    className="messages-context-action"
                    to={`/reception/reviews/${selectedConversation.bookingId}`}
                  >
                    <ArrowRight size={17} aria-hidden="true" />
                    View appointment
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="messages-context-action"
                    disabled
                    title="This Figma sample is not linked to a backend booking"
                  >
                    <ArrowRight size={17} aria-hidden="true" />
                    View appointment
                  </button>
                )}

                <div className="messages-context-divider" />

                <div className="messages-documents">
                  <h3>Required documents</h3>
                  <div className="messages-document-card">
                    <span>
                      <FileText size={17} aria-hidden="true" />
                      {selectedConversation.documentName}
                    </span>
                    <small>{selectedConversation.documentStatus}</small>
                  </div>
                </div>

                {selectedConversation.bookingId ? (
                  <Link
                    className="messages-context-action"
                    to={`/reception/reviews/${selectedConversation.bookingId}`}
                  >
                    <FileText size={17} aria-hidden="true" />
                    Open document review
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="messages-context-action"
                    disabled
                    title="This Figma sample is not linked to a backend booking"
                  >
                    <FileText size={17} aria-hidden="true" />
                    Open document review
                  </button>
                )}
              </div>
            ) : (
              <div className="messages-context-empty">
                Select a conversation to see its linked appointment.
              </div>
            )}
          </aside>
        ) : null}
      </div>
    </section>
  );
}
