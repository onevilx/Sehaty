import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { ArrowLeft, Building2, FileText, Search } from "lucide-react";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { Link, useSearchParams } from "react-router";

import { usePatientBookings } from "../appointments/usePatientBookings";
import type { PatientBooking } from "../appointments/types";
import type { ChatMessage } from "../reception/chat-types";
import { useReceptionChat } from "../reception/useReceptionChat";
import { useAuth } from "../../auth/AuthContext";
import { usePatientMobileRefresh } from "../../components/layout/patient-mobile-refresh";
import { useSocket } from "../../hooks/useSocket";
import {
  patientText,
  patientMessage,
  usePatientTranslation,
} from "../../i18n/patient";
import {
  DEMO_CHAT_MESSAGES,
  DEMO_CONVERSATION_PREVIEWS,
  DEMO_PATIENT_BOOKINGS,
  DEMO_PATIENT_ID,
  DEMO_RESOURCE_NAMES,
} from "./patient-chat-demo";
import "./patient-messages.css";

type ConnectionState = "connected" | "reconnecting" | "disconnected";

interface PatientConversation {
  booking: PatientBooking;
  resourceName: string;
  resourceAvatarUrl?: string | null;
  reference: string;
  visitType: string;
  status: string;
  statusSummary: string;
  latestTime: string;
}

const STATUS_LABELS: Record<string, string> = {
  DRAFT: "Draft",
  SUBMITTED: "Awaiting review",
  IN_REVIEW: "In review",
  APPROVED: "Approved",
  REJECTED: "Rejected",
  IN_QUEUE: "Waiting for consultation",
  IN_PROGRESS: "Consultation in progress",
  DONE: "Completed",
  CANCELLED: "Cancelled",
};

function formatInboxTime(date: string, locale: string) {
  const value = new Date(date);
  const today = new Date();
  const startOfToday = new Date(
    today.getFullYear(),
    today.getMonth(),
    today.getDate(),
  ).getTime();
  const startOfValue = new Date(
    value.getFullYear(),
    value.getMonth(),
    value.getDate(),
  ).getTime();
  const difference = Math.round((startOfToday - startOfValue) / 86_400_000);

  if (difference === 0) {
    return new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(value);
  }
  if (difference === 1) return patientText("Yesterday");
  return new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "short",
  }).format(value);
}

function formatMessageTime(date: string, locale: string) {
  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(date));
}

function formatMessageDay(date: string, locale: string, todayLabel: string) {
  const value = new Date(date);
  const today = new Date();
  const formattedDate = new Intl.DateTimeFormat(locale, {
    day: "numeric",
    month: "long",
  }).format(value);

  if (
    value.getFullYear() === today.getFullYear() &&
    value.getMonth() === today.getMonth() &&
    value.getDate() === today.getDate()
  ) {
    const separator = locale.startsWith("ar") ? "، " : ", ";
    return `${todayLabel}${separator}${formattedDate}`;
  }

  return new Intl.DateTimeFormat(locale, {
    weekday: "long",
    day: "numeric",
    month: "long",
  }).format(value);
}

function conversationFromBooking(
  booking: PatientBooking,
  resourceName: string | undefined,
  resourceAvatarUrl: string | null | undefined,
  locale: string,
  text: (message: string) => string,
): PatientConversation {
  const status = text(STATUS_LABELS[booking.status] ?? "Status unavailable");
  const visitType =
    booking.type === "machine" ? text("Machine booking") : text("Consultation");
  const statusSummary = ["SUBMITTED", "IN_REVIEW"].includes(booking.status)
    ? text("Reception: We’ll update you here after the review.")
    : booking.status === "DONE"
      ? text("Reception: Your uploaded files are still in your visit.")
      : text("Reception: Your appointment updates will appear here.");

  return {
    booking,
    resourceName: resourceName || text("Care resource"),
    resourceAvatarUrl,
    reference: booking.id.slice(0, 8).toUpperCase(),
    visitType,
    status,
    statusSummary,
    latestTime: formatInboxTime(booking.createdAt, locale),
  };
}

function MessageBubble({
  message,
  currentUserId,
  currentUserName,
  currentUserAvatar,
  locale,
  bookingId,
  text,
}: {
  message: ChatMessage;
  currentUserId: string | null;
  currentUserName?: string;
  currentUserAvatar?: string | null;
  locale: string;
  bookingId: string;
  text: (message: string) => string;
}) {
  const outgoing = message.senderId === currentUserId;

  if (message.kind === "system") {
    return (
      <div className="patient-chat-system-event">
        <span>{message.text}</span>
        <time dateTime={message.sentAt}>
          {formatMessageTime(message.sentAt, locale)}
        </time>
      </div>
    );
  }

  if (message.kind === "doc_request") {
    const [possibleTitle, ...details] = message.text.split("\n");
    const hasStructuredRequest = details.length > 0;

    return (
      <article className="patient-chat-document-request">
        <div className="patient-chat-document-heading">
          <FileText size={19} aria-hidden="true" />
          <strong>{text("Document correction · Reception")}</strong>
        </div>
        <h3>
          {hasStructuredRequest ? possibleTitle : text("Requested document")}
        </h3>
        <p>{hasStructuredRequest ? details.join("\n") : message.text}</p>
        <small>{text("Upload a clearer copy for this visit.")}</small>
        <b>{text("Waiting for your replacement")}</b>
        <Link to={`/appointments?bookingId=${encodeURIComponent(bookingId)}`}>
          {text("Replace document")}
        </Link>
        <time dateTime={message.sentAt}>
          {formatMessageTime(message.sentAt, locale)}
        </time>
      </article>
    );
  }

  return (
    <div
      className={`patient-chat-message ${outgoing ? "outgoing" : "incoming"}`}
    >
      <div className="patient-chat-message-bubble">
        <strong>
          <IdentityLabel
            name={outgoing ? currentUserName : undefined}
            src={outgoing ? currentUserAvatar : undefined}
            type={outgoing ? undefined : "CLINIC"}
            size={20}
          >
            {text(outgoing ? "You" : "Reception")}
          </IdentityLabel>
        </strong>
        <p>{message.text}</p>
        <time dateTime={message.sentAt}>
          {formatMessageTime(message.sentAt, locale)}
        </time>
      </div>
    </div>
  );
}

export default function PatientMessagesPage() {
  const { text, locale } = usePatientTranslation();
  const { user } = useAuth();
  const socket = useSocket();
  const { bookings, resources, loading, error, refresh } = usePatientBookings();
  const [searchParams, setSearchParams] = useSearchParams();
  const demoPreference = searchParams.get("demo");
  const hasBackendConversations = bookings.some(
    (booking) => booking.status !== "DRAFT",
  );
  const demoMode =
    import.meta.env.DEV &&
    (demoPreference === "1" ||
      (demoPreference !== "0" &&
        !loading &&
        (Boolean(error) || !hasBackendConversations)));
  const requestedBookingId = searchParams.get("bookingId");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState(requestedBookingId ?? "");
  const [mobileThreadOpen, setMobileThreadOpen] = useState(
    Boolean(requestedBookingId),
  );
  const [draft, setDraft] = useState("");
  const [incomingMessage, setIncomingMessage] = useState<ChatMessage | null>(
    null,
  );
  const [demoMessages, setDemoMessages] = useState(DEMO_CHAT_MESSAGES);
  const [connectionState, setConnectionState] = useState<ConnectionState>(
    socket.connected ? "connected" : "reconnecting",
  );
  const typingStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const incomingTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  usePatientMobileRefresh(
    demoMode ? () => undefined : refresh,
    demoMode ? false : loading,
  );

  const visibleBookings = demoMode ? DEMO_PATIENT_BOOKINGS : bookings;
  const visibleResourceNames = demoMode
    ? Object.fromEntries(
        Object.entries(DEMO_RESOURCE_NAMES).map(([id, name]) => [
          id,
          id === "demo-resource-ultrasound" ? text("Ultrasound Machine") : name,
        ]),
      )
    : null;

  const conversations = useMemo(
    () =>
      visibleBookings
        .filter((booking) => booking.status !== "DRAFT")
        .map((booking) =>
          conversationFromBooking(
            booking,
            visibleResourceNames?.[booking.resourceId] ??
              resources[booking.resourceId]?.name,
            demoMode ? null : resources[booking.resourceId]?.avatarUrl,
            locale,
            text,
          ),
        )
        .map((conversation) => {
          if (!demoMode) return conversation;
          const demoPreview =
            DEMO_CONVERSATION_PREVIEWS[conversation.booking.id];
          return demoPreview
            ? {
                ...conversation,
                statusSummary: text(demoPreview.preview),
                latestTime: formatInboxTime(demoPreview.latestAt, locale),
              }
            : conversation;
        }),
    [demoMode, locale, text, visibleBookings, visibleResourceNames, resources],
  );

  useEffect(() => {
    if (requestedBookingId) {
      setSelectedId(requestedBookingId);
      setMobileThreadOpen(true);
    }
  }, [requestedBookingId]);

  useEffect(() => {
    if (
      conversations.length > 0 &&
      !conversations.some(
        (conversation) => conversation.booking.id === selectedId,
      )
    ) {
      setSelectedId(conversations[0].booking.id);
    }
  }, [conversations, selectedId]);

  const selectedConversation =
    conversations.find((item) => item.booking.id === selectedId) ?? null;
  const filteredConversations = useMemo(() => {
    const normalized = query.trim().toLocaleLowerCase(locale);
    if (!normalized) return conversations;
    return conversations.filter((conversation) =>
      [
        conversation.resourceName,
        conversation.reference,
        conversation.visitType,
        conversation.status,
      ].some((value) => value.toLocaleLowerCase(locale).includes(normalized)),
    );
  }, [conversations, locale, query]);

  const realChat = useReceptionChat(
    demoMode ? null : (selectedConversation?.booking.id ?? null),
  );
  const {
    currentUserId,
    messages,
    isLoadingHistory,
    isSending,
    chatError,
    isPatientTyping: isReceptionTyping,
    canSendChat,
    sendMessage,
    sendTyping,
    clearChatError,
  } = realChat;

  const activeMessages = demoMode
    ? (demoMessages[selectedConversation?.booking.id ?? ""] ?? []).map(
        (message) => ({ ...message, text: text(message.text) }),
      )
    : messages;
  const activeCurrentUserId = demoMode ? DEMO_PATIENT_ID : currentUserId;
  const activeLoadingHistory = demoMode ? false : isLoadingHistory;
  const activeSending = demoMode ? false : isSending;
  const activeChatError = demoMode ? null : chatError;
  const activeReceptionTyping = demoMode ? false : isReceptionTyping;
  const activeConnectionState = demoMode ? "connected" : connectionState;
  const activeCanSendChat = demoMode ? true : canSendChat;

  useEffect(() => {
    if (demoMode) {
      setConnectionState("connected");
      return;
    }
    const connect = () => setConnectionState("connected");
    const disconnect = () => setConnectionState("disconnected");
    const reconnect = () => setConnectionState("reconnecting");
    socket.on("connect", connect);
    socket.on("disconnect", disconnect);
    socket.on("connect_error", disconnect);
    socket.io.on("reconnect_attempt", reconnect);
    return () => {
      socket.off("connect", connect);
      socket.off("disconnect", disconnect);
      socket.off("connect_error", disconnect);
      socket.io.off("reconnect_attempt", reconnect);
    };
  }, [demoMode, socket]);

  useEffect(() => {
    if (demoMode) return;
    const showIncoming = (message: ChatMessage) => {
      if (message.senderId === user?.id) return;
      setIncomingMessage(message);
      if (incomingTimeoutRef.current) clearTimeout(incomingTimeoutRef.current);
      incomingTimeoutRef.current = setTimeout(
        () => setIncomingMessage(null),
        6_000,
      );
    };
    socket.on("chat-message", showIncoming);
    return () => {
      socket.off("chat-message", showIncoming);
      if (incomingTimeoutRef.current) clearTimeout(incomingTimeoutRef.current);
    };
  }, [demoMode, socket, user?.id]);

  useEffect(() => {
    const bookingId = selectedConversation?.booking.id;
    if (!bookingId) {
      setDraft("");
      return;
    }
    setDraft(
      window.sessionStorage.getItem(`sehaty.chat.draft.${bookingId}`) ?? "",
    );
    clearChatError();
    return () => {
      if (typingStopRef.current) clearTimeout(typingStopRef.current);
    };
  }, [clearChatError, selectedConversation?.booking.id]);

  function selectConversation(bookingId: string) {
    sendTyping(false);
    setSelectedId(bookingId);
    setMobileThreadOpen(true);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.set("bookingId", bookingId);
    setSearchParams(nextParams);
  }

  function closeMobileThread() {
    sendTyping(false);
    setMobileThreadOpen(false);
    const nextParams = new URLSearchParams(searchParams);
    nextParams.delete("bookingId");
    setSearchParams(nextParams);
  }

  function updateDraft(value: string) {
    setDraft(value);
    const bookingId = selectedConversation?.booking.id;
    if (bookingId) {
      if (value) {
        window.sessionStorage.setItem(`sehaty.chat.draft.${bookingId}`, value);
      } else {
        window.sessionStorage.removeItem(`sehaty.chat.draft.${bookingId}`);
      }
    }
    sendTyping(Boolean(value.trim()));
    if (typingStopRef.current) clearTimeout(typingStopRef.current);
    typingStopRef.current = setTimeout(() => sendTyping(false), 1_200);
  }

  async function submitMessage(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const cleanDraft = draft.trim();
    if (
      !cleanDraft ||
      !selectedConversation ||
      !activeCanSendChat ||
      activeSending ||
      activeConnectionState !== "connected"
    )
      return;

    const sent = demoMode
      ? (() => {
          const bookingId = selectedConversation.booking.id;
          const newMessage: ChatMessage = {
            id: `demo-message-${Date.now()}`,
            bookingId,
            sessionId: `demo-session-${bookingId}`,
            senderId: DEMO_PATIENT_ID,
            text: cleanDraft,
            kind: "text",
            sentAt: new Date().toISOString(),
          };
          setDemoMessages((current) => ({
            ...current,
            [bookingId]: [...(current[bookingId] ?? []), newMessage],
          }));
          return true;
        })()
      : await sendMessage(cleanDraft);
    if (!sent) return;
    const bookingId = selectedConversation?.booking.id;
    if (bookingId) {
      window.sessionStorage.removeItem(`sehaty.chat.draft.${bookingId}`);
    }
    setDraft("");
    sendTyping(false);
  }

  const canSubmitMessage =
    Boolean(selectedConversation) &&
    activeCanSendChat &&
    draft.trim().length > 0 &&
    !activeSending &&
    activeConnectionState === "connected";

  function handleComposerKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    event.preventDefault();
    if (event.repeat || !canSubmitMessage) return;
    event.currentTarget.form?.requestSubmit();
  }

  return (
    <section
      className={`patient-care-conversations${mobileThreadOpen ? " is-thread-open" : ""}`}
      dir={locale.startsWith("ar") ? "rtl" : "ltr"}
      aria-labelledby="patient-messages-heading"
    >
      <header className="patient-care-heading">
        <h1 id="patient-messages-heading">{text("Care Conversations")}</h1>
        <p>{text("Each visit, connected to Reception.")}</p>
      </header>

      <div className="patient-care-workspace">
        <aside className="patient-care-inbox" aria-label={text("Your visits")}>
          <h2>{text("Your visits")}</h2>
          <label className="patient-care-search">
            <Search size={20} aria-hidden="true" />
            <input
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={text("Search your visits")}
              aria-label={text("Search your visits")}
            />
          </label>

          <div className="patient-care-inbox-list">
            {!demoMode && loading ? (
              <div className="patient-care-list-state" role="status">
                <span className="patient-care-loading-line" />
                <span className="patient-care-loading-line short" />
                <span className="patient-care-loading-line" />
                <strong>{text("Loading conversations…")}</strong>
              </div>
            ) : !demoMode && error ? (
              <div className="patient-care-list-state" role="alert">
                <strong>{text("Conversations unavailable")}</strong>
                <p>{patientMessage(error)}</p>
                <button type="button" onClick={refresh}>
                  {text("Retry")}
                </button>
              </div>
            ) : conversations.length === 0 ? (
              <EmptyState
                density="compact"
                icon={<Building2 />}
                title={text("No care conversations yet")}
                message={text("Your visit conversations will appear here.")}
              />
            ) : filteredConversations.length === 0 ? (
              <EmptyState
                density="compact"
                icon={<Search />}
                title={text("No matching visits")}
                message={text("Try another visit name or reference.")}
                action={{ label: text("Clear search"), onClick: () => setQuery("") }}
              />
            ) : (
              filteredConversations.map((conversation) => (
                <button
                  type="button"
                  key={conversation.booking.id}
                  className={`patient-care-inbox-card${
                    conversation.booking.id === selectedId ? " selected" : ""
                  }`}
                  onClick={() => selectConversation(conversation.booking.id)}
                >
                  <span className="patient-care-card-meta">
                    <span>
                      <Building2 size={17} aria-hidden="true" />
                      {text("Reception")}
                    </span>
                    <time dateTime={conversation.booking.createdAt}>
                      {conversation.latestTime}
                    </time>
                  </span>
                  <strong>
                    <IdentityLabel
                      name={conversation.resourceName}
                      src={conversation.resourceAvatarUrl}
                      size={28}
                      type={
                        conversation.booking.type === "machine"
                          ? "MACHINE"
                          : "DOCTOR"
                      }
                    />
                  </strong>
                  <span>
                    {conversation.visitType} · {conversation.status}
                  </span>
                  <p>{conversation.statusSummary}</p>
                </button>
              ))
            )}
          </div>
        </aside>

        <section
          className="patient-care-thread"
          aria-label={text("Conversation")}
        >
          {selectedConversation ? (
            <>
              <header className="patient-care-thread-header">
                <button
                  type="button"
                  className="patient-care-mobile-back"
                  onClick={closeMobileThread}
                >
                  <ArrowLeft size={17} aria-hidden="true" />
                  {text("Inbox")}
                </button>
                <div className="patient-care-clinic-avatar">
                  <Building2 size={23} aria-hidden="true" />
                </div>
                <div>
                  <h2>{text("Reception")}</h2>
                  <p>{text("Your clinic team")}</p>
                </div>
              </header>

              <div className="patient-care-visit-context">
                <div>
                  <strong>
                    <IdentityLabel
                      name={selectedConversation.resourceName}
                      src={selectedConversation.resourceAvatarUrl}
                      size={28}
                      type={
                        selectedConversation.booking.type === "machine"
                          ? "MACHINE"
                          : "DOCTOR"
                      }
                    />
                  </strong>
                  <span>
                    {selectedConversation.status} ·{" "}
                    {selectedConversation.booking.slot
                      ? new Intl.DateTimeFormat(locale, {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        }).format(
                          new Date(selectedConversation.booking.slot.startAt),
                        )
                      : text("Visit time not available")}
                  </span>
                </div>
                <Link
                  to={`/appointments?bookingId=${encodeURIComponent(
                    selectedConversation.booking.id,
                  )}`}
                >
                  {text("Open appointment")}
                </Link>
              </div>

              {activeConnectionState !== "connected" && (
                <div className="patient-care-connection" role="status">
                  {text(
                    activeConnectionState === "reconnecting"
                      ? "Reconnecting… Your draft is safe."
                      : "Connection lost. Your draft is safe.",
                  )}
                </div>
              )}

              <div className="patient-care-history" aria-live="polite">
                {activeLoadingHistory ? (
                  <div className="patient-care-history-state" role="status">
                    {text("Loading conversation…")}
                  </div>
                ) : activeMessages.length === 0 ? (
                  !activeChatError && <EmptyState
                    density="compact"
                    icon={<Building2 />}
                    title={text("Start this conversation")}
                    message={text("Write to Reception about this visit.")}
                  />
                ) : (
                  <>
                    <div className="patient-chat-date-separator">
                      <span />
                      <time dateTime={activeMessages[0]?.sentAt}>
                        {formatMessageDay(
                          activeMessages[0].sentAt,
                          locale,
                          text("Today"),
                        )}
                      </time>
                      <span />
                    </div>
                    {activeMessages.map((message) => (
                      <MessageBubble
                        key={message.id}
                        message={message}
                        currentUserId={activeCurrentUserId}
                        currentUserName={demoMode ? undefined : user?.full_name}
                        currentUserAvatar={demoMode ? undefined : user?.avatar_url}
                        locale={locale}
                        bookingId={selectedConversation.booking.id}
                        text={text}
                      />
                    ))}
                  </>
                )}
                {activeReceptionTyping && (
                  <div className="patient-care-typing" role="status">
                    {text("Reception is typing…")}
                  </div>
                )}
              </div>

              <form className="patient-care-composer" onSubmit={submitMessage}>
                {activeChatError && (
                  <div className="patient-care-send-error" role="alert">
                    <span>{patientMessage(activeChatError)}</span>
                    <button type="button" onClick={clearChatError}>
                      {text("Dismiss")}
                    </button>
                  </div>
                )}
                <div>
                  <textarea
                    rows={1}
                    value={draft}
                    onChange={(event) => updateDraft(event.target.value)}
                    onKeyDown={handleComposerKeyDown}
                    placeholder={text("Write to Reception…")}
                    aria-label={text("Write to Reception…")}
                  />
                  <button type="submit" disabled={!canSubmitMessage}>
                    {text(activeSending ? "Sending…" : "Send")}
                  </button>
                </div>
              </form>
            </>
          ) : (
            <div className="patient-care-empty-selection">
              <Building2 size={32} aria-hidden="true" />
              <h2>{text("Choose a visit conversation")}</h2>
              <p>{text("Select a visit to read or send messages.")}</p>
            </div>
          )}
        </section>
      </div>

      {incomingMessage && (
        <button
          type="button"
          className="patient-care-incoming-toast"
          onClick={() => {
            selectConversation(incomingMessage.bookingId);
            setIncomingMessage(null);
          }}
        >
          <span className="patient-care-clinic-avatar">
            <Building2 size={20} aria-hidden="true" />
          </span>
          <span>
            <strong>{text("New message from Reception")}</strong>
            <small>{incomingMessage.text}</small>
          </span>
        </button>
      )}
    </section>
  );
}

