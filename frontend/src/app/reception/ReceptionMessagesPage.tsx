import { useAuth } from "../../auth/AuthContext";
import {
  IdentityAvatar,
  IdentityLabel,
} from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { ShellIcon } from "../../components/layout/ShellIcon";
import { RefreshButton } from "../../components/ui/RefreshButton";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import {
  receptionError,
  receptionStatus,
  useReceptionTranslation,
} from "./reception-i18n";
import {
  MessagesSquare,
  ArrowLeft,
  ArrowRight,
  ChevronDown,
  FileText,
  PanelLeftClose,
  PanelLeftOpen,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  type FormEvent,
  type KeyboardEvent,
} from "react";
import { useTranslation } from "react-i18next";
import { useSearchParams } from "react-router";
import type { TFunction } from "i18next";

import quickReplyTemplateIcon from "../../assets/reception/figma-icons/quick-reply-template.svg";
import { useSocket } from "../../hooks/useSocket";
import { ChatMessageHistory } from "./ChatMessageHistory";
import {
  type StaffReviewBooking,
  useReceptionReviews,
} from "./useReceptionReviews";
import { useReceptionChat } from "./useReceptionChat";

type MessageFilter = "all" | "reply" | "waiting" | "documents";
type MessageConnectionState = "connected" | "reconnecting" | "disconnected";

interface ReceptionConversation {
  id: string;
  bookingId: string;
  reference: string;
  patientId: string;
  patientName: string;
  patientAvatarUrl?: string | null;
  resourceAvatarUrl?: string | null;
  resourceType?: string | null;
  resourceName: string;
  visitType: string;
  visitTime: string;
  bookingStatus: string;
  latestMessage: string;
  latestTime: string;
  needsReview: boolean;
  waitingOnPatient: boolean;
  documentFollowUp: boolean;
  createdAt: string;
  documentName: string;
  documentStatus: string;
}

const FILTERS: MessageFilter[] = ["all", "reply", "waiting", "documents"];
const QUICK_REPLY_KEYS = [
  "receivedDocuments",
  "bookingReviewed",
  "clearerDocument",
  "updatedDocument",
] as const;

function formatVisitTime(
  startAt: string | null,
  locale: string,
  t: TFunction<"reception">,
  timeZone: string,
) {
  if (!startAt) return t("messages.fallback.visitTime");

  return new Intl.DateTimeFormat(locale, {
    timeZone,
    day: "numeric",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(startAt));
}

function formatBookingStatus(
  status: StaffReviewBooking["status"],
  t: TFunction<"reception">,
) {
  return t(`messages.bookingStatus.${status}`);
}

function formatDocumentStatus(
  status: string | undefined,
  t: TFunction<"reception">,
) {
  if (!status) return t("messages.documentStatus.none");
  if (
    ["CORRECTION_REQUIRED", "PENDING_REVIEW", "APPROVED", "REJECTED"].includes(
      status,
    )
  ) {
    return t(`messages.documentStatus.${status}`);
  }
  return t("messages.documentStatus.default");
}

function conversationFromBooking(
  booking: StaffReviewBooking,
  t: TFunction<"reception">,
  locale: string,
  timeZone: string,
): ReceptionConversation {
  const document = booking.documents[0];
  const needsReview = booking.documents.some(
    (item) => item.status === "PENDING_REVIEW",
  );
  const waitingOnPatient = booking.documents.some(
    (item) => item.status === "CORRECTION_REQUIRED",
  );

  return {
    id: booking.id,
    bookingId: booking.id,
    reference: booking.id.slice(0, 8).toUpperCase(),
    patientId: booking.patientId,
    patientName: booking.patientName ?? t("messages.fallback.unknownPatient"),
    patientAvatarUrl: booking.patientAvatarUrl,
    resourceAvatarUrl: booking.resourceAvatarUrl,
    resourceType: booking.resourceType,
    resourceName:
      booking.resourceName ?? t("messages.fallback.unassignedResource"),
    visitType:
      booking.type === "machine"
        ? t("messages.visitType.machine")
        : t("messages.visitType.consultation"),
    visitTime: formatVisitTime(booking.slotStartAt, locale, t, timeZone),
    bookingStatus: formatBookingStatus(booking.status, t),
    latestMessage: waitingOnPatient
      ? t("messages.latestMessage.correctionRequested")
      : needsReview
        ? t("messages.latestMessage.replacementReady")
        : t("messages.latestMessage.bookingConversation"),
    latestTime: new Intl.DateTimeFormat(locale, {
      timeZone,
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(booking.createdAt)),
    needsReview,
    waitingOnPatient,
    documentFollowUp: booking.documents.length > 0,
    createdAt: booking.createdAt,
    documentName: document?.docType
      ? receptionStatus(document.docType)
      : t("messages.fallback.requiredDocument"),
    documentStatus: formatDocumentStatus(document?.status, t),
  };
}

export default function ReceptionMessagesPage() {
  const { t, i18n } = useTranslation("reception");
  const { user } = useAuth();
  const rtl = i18n.dir() === "rtl";
  const AppointmentArrow = rtl ? ArrowLeft : ArrowRight;
  const CloseContextIcon = rtl ? PanelLeftClose : PanelRightClose;
  const OpenContextIcon = rtl ? PanelLeftOpen : PanelRightOpen;
  const { locale, timeZone } = useReceptionTranslation();
  const [searchParams] = useSearchParams();
  const requestedBookingId = searchParams.get("bookingId");
  const socket = useSocket();
  const { bookings, isLoading, errorMessage, refresh } = useReceptionReviews();
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MessageFilter>("all");
  const [selectedId, setSelectedId] = useState(requestedBookingId ?? "");
  useEffect(() => {
    if (requestedBookingId) setSelectedId(requestedBookingId);
  }, [requestedBookingId]);
  const [isContextOpen, setIsContextOpen] = useState(true);
  const [isQuickRepliesOpen, setIsQuickRepliesOpen] = useState(false);
  const [draft, setDraft] = useState("");
  const typingStopRef = useRef<ReturnType<typeof setTimeout> | null>(null);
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
      bookings.map((booking) =>
        conversationFromBooking(booking, t, locale, timeZone),
      ),
    [bookings, locale, t, timeZone],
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
        (filter === "reply" && conversation.needsReview) ||
        (filter === "waiting" && conversation.waitingOnPatient) ||
        (filter === "documents" && conversation.documentFollowUp);

      return matchesQuery && matchesFilter;
    });
  }, [availableConversations, filter, query]);

  const selectedConversation =
    availableConversations.find(
      (conversation) => conversation.id === selectedId,
    ) ?? null;
  const {
    currentUserId,
    messages,
    isLoadingHistory,
    isSending,
    chatError,
    isPatientTyping,
    canSendChat,
    sendMessage,
    sendTyping,
    clearChatError,
  } = useReceptionChat(selectedConversation?.bookingId ?? null);
  const reviewCount = availableConversations.filter(
    (conversation) => conversation.needsReview,
  ).length;
  const connectionLabel =
    connectionState === "connected"
      ? t("messages.connection.connected")
      : connectionState === "reconnecting"
        ? t("messages.connection.reconnecting")
        : t("messages.connection.disconnected");
  const isArabic = locale === "ar-MA";

  useEffect(() => {
    setDraft("");
    clearChatError();

    return () => {
      if (typingStopRef.current) clearTimeout(typingStopRef.current);
    };
  }, [clearChatError, selectedConversation?.bookingId]);

  const updateDraft = (value: string) => {
    setDraft(value);
    sendTyping(value.trim().length > 0);

    if (typingStopRef.current) clearTimeout(typingStopRef.current);
    typingStopRef.current = setTimeout(() => sendTyping(false), 1_200);
  };

  const useQuickReply = (replyKey: (typeof QUICK_REPLY_KEYS)[number]) => {
    const reply = t(`messages.quickReplies.${replyKey}`);
    updateDraft(reply);
    setIsQuickRepliesOpen(false);
  };

  const canSubmitReply =
    Boolean(selectedConversation?.bookingId) &&
    canSendChat &&
    draft.trim().length > 0 &&
    connectionState === "connected" &&
    !isSending;

  const sendCurrentDraft = async () => {
    const sent = await sendMessage(draft);

    if (sent) {
      setDraft("");
      sendTyping(false);
      if (typingStopRef.current) clearTimeout(typingStopRef.current);
    }
  };

  const submitReply = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (!canSubmitReply) return;
    await sendCurrentDraft();
  };

  const handleComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key !== "Enter" || event.shiftKey) return;
    if (event.nativeEvent.isComposing || event.keyCode === 229) return;

    event.preventDefault();
    if (event.repeat || !canSubmitReply) return;
    event.currentTarget.form?.requestSubmit();
  };

  return (
    <section className="messages-page">
      <header className="messages-page-heading">
        <div>
          <p className="messages-page-eyebrow">{t("messages.eyebrow")}</p>
          <h1>{t("messages.title")}</h1>
          <p>{t("messages.subtitle")}</p>
        </div>

        <div className="admin-page-actions">
          <div
            className={`messages-connection-status ${connectionState}`}
            role="status"
          >
            <span aria-hidden="true" />
            {connectionLabel}
          </div>
          <RefreshButton loading={isLoading} onClick={refresh} />
        </div>
      </header>

      <div
        className={`messages-workspace${isContextOpen ? "" : " context-collapsed"}`}
      >
        <aside
          className="messages-inbox"
          aria-label={t("messages.inbox.label")}
        >
          <div className="messages-inbox-header">
            <div className="messages-inbox-title">
              <div>
                <h2>{t("messages.inbox.title")}</h2>
                <p>{t("messages.inbox.subtitle")}</p>
              </div>
              <span>
                {t("messages.inbox.needsReviewCount", { count: reviewCount })}
              </span>
            </div>

            <label className="messages-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                placeholder={t("messages.inbox.searchPlaceholder")}
                aria-label={t("messages.inbox.searchLabel")}
              />
              <ChevronDown size={16} aria-hidden="true" />
            </label>

            <div
              className="messages-filters"
              aria-label={t("messages.inbox.filtersLabel")}
            >
              {FILTERS.map((option) => (
                <button
                  key={option}
                  type="button"
                  className={filter === option ? "active" : ""}
                  aria-pressed={filter === option}
                  onClick={() => setFilter(option)}
                >
                  {t(`messages.inbox.filters.${option}`)}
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
                    sendTyping(false);
                    setSelectedId(conversation.id);
                    setIsContextOpen(true);
                  }}
                >
                  <IdentityAvatar
                    name={conversation.patientName}
                    src={conversation.patientAvatarUrl}
                    size={40}
                  />

                  <span className="messages-row-copy">
                    <span className="messages-row-heading">
                      <strong>{conversation.patientName}</strong>
                      <time
                        dateTime={conversation.createdAt}
                        title={t("messages.inbox.bookingCreated")}
                      >
                        {conversation.latestTime}
                      </time>
                    </span>
                    <span className="messages-row-reference">
                      <span>
                        <IdentityLabel
                          name={conversation.resourceName}
                          src={conversation.resourceAvatarUrl}
                          type={conversation.resourceType}
                          size={24}
                        />
                      </span>
                      <small>{conversation.reference}</small>
                    </span>
                    <span className="messages-row-preview">
                      {conversation.latestMessage}
                    </span>
                  </span>
                </button>
              ))
            ) : isLoading ? (
              <div className="messages-empty-state" role="status">
                {t("messages.conversation.loadingTitle")}
              </div>
            ) : errorMessage ? (
              <div className="messages-empty-state" role="alert">
                {receptionError(errorMessage)}
              </div>
            ) : availableConversations.length === 0 ? (
              <EmptyState
                density="compact"
                icon={<MessagesSquare />}
                title={t("messages.inbox.noBookingsTitle")}
                message={t("messages.inbox.noBookingsDescription")}
              />
            ) : (
              <EmptyState
                density="compact"
                icon={<Search />}
                title={t("messages.inbox.emptyTitle")}
                message={t("messages.inbox.emptyDescription")}
                action={{
                  label: t("messages.inbox.clearSearch"),
                  onClick: () => {
                    setQuery("");
                    setFilter("all");
                  },
                }}
              />
            )}
          </div>
        </aside>

        <section
          className="messages-conversation"
          aria-label={t("messages.conversation.label")}
        >
          {isLoading ? (
            <div className="messages-conversation-state" role="status">
              <strong>{t("messages.conversation.loadingTitle")}</strong>
              <span>{t("messages.conversation.loadingDescription")}</span>
            </div>
          ) : errorMessage ? (
            <div className="messages-conversation-state error" role="alert">
              <strong>{t("messages.conversation.unavailableTitle")}</strong>
              <span>{receptionError(errorMessage)}</span>
            </div>
          ) : selectedConversation ? (
            <>
              <header className="messages-conversation-header">
                <div className="messages-conversation-identity">
                  <strong>
                    <IdentityLabel
                      name={selectedConversation.patientName}
                      src={selectedConversation.patientAvatarUrl}
                      size={28}
                    />
                  </strong>
                  <div>
                    <b>{selectedConversation.reference}</b>
                    <span>
                      <IdentityLabel
                        name={selectedConversation.resourceName}
                        src={selectedConversation.resourceAvatarUrl}
                        type={selectedConversation.resourceType}
                        size={24}
                      />
                    </span>
                  </div>
                </div>

                <span className="messages-conversation-status">
                  {selectedConversation.bookingStatus}
                </span>

                <button
                  type="button"
                  className="shell-icon-button"
                  onClick={() => setIsContextOpen((isOpen) => !isOpen)}
                  aria-label={
                    isContextOpen
                      ? t("messages.conversation.collapseContext")
                      : t("messages.conversation.openContext")
                  }
                  aria-pressed={isContextOpen}
                >
                  {isContextOpen ? (
                    <CloseContextIcon size={18} aria-hidden="true" />
                  ) : (
                    <OpenContextIcon size={18} aria-hidden="true" />
                  )}
                </button>
              </header>

              {connectionState !== "connected" ? (
                <div
                  className={`messages-recovery-banner ${connectionState}`}
                  role="status"
                >
                  {connectionState === "reconnecting"
                    ? t("messages.conversation.reconnectingDraft")
                    : t("messages.conversation.disconnectedDraft")}
                </div>
              ) : null}

              {
                <ChatMessageHistory
                  bookingId={selectedConversation.bookingId}
                  currentUserId={currentUserId}
                  patientId={selectedConversation.patientId}
                  patientName={selectedConversation.patientName}
                  patientAvatarUrl={selectedConversation.patientAvatarUrl}
                  currentUserName={user?.full_name}
                  currentUserAvatarUrl={user?.avatar_url}
                  messages={messages}
                  isLoading={isLoadingHistory}
                  isPatientTyping={isPatientTyping}
                />
              }

              {chatError ? (
                <div className="messages-send-error" role="alert">
                  <span>{receptionError(chatError)}</span>
                  <SButton
                    variant="secondary"
                    type="button"
                    onClick={() => void sendCurrentDraft()}
                  >
                    {t("messages.conversation.retry")}
                  </SButton>
                  <SButton
                    variant="ghost"
                    type="button"
                    onClick={clearChatError}
                  >
                    {t("messages.conversation.dismissError")}
                  </SButton>
                </div>
              ) : null}

              <form className="messages-composer" onSubmit={submitReply}>
                <div className="messages-composer-toolbar">
                  <Dialog.Root
                    open={isQuickRepliesOpen}
                    onOpenChange={setIsQuickRepliesOpen}
                  >
                    <Dialog.Trigger asChild>
                      <SButton
                        variant="ghost"
                        type="button"
                        className="messages-quick-replies-trigger"
                      >
                        <span>{t("messages.composer.quickReplies")}</span>
                        <img
                          src={quickReplyTemplateIcon}
                          alt=""
                          aria-hidden="true"
                        />
                      </SButton>
                    </Dialog.Trigger>

                    <Dialog.Portal>
                      <Dialog.Overlay className="messages-quick-replies-overlay" />
                      <Dialog.Content
                        className="doctor-theme reception-theme messages-quick-replies-popup"
                        dir={isArabic ? "rtl" : "ltr"}
                      >
                        <div className="messages-quick-replies-header">
                          <Dialog.Title>
                            {t("messages.quickReplies.title")}
                          </Dialog.Title>
                          <Dialog.Close asChild>
                            <button
                              className="shell-icon-button"
                              type="button"
                              aria-label={t("messages.quickReplies.close")}
                            >
                              <ShellIcon name="close" />
                            </button>
                          </Dialog.Close>
                        </div>

                        <Dialog.Description>
                          {t("messages.quickReplies.description")}
                        </Dialog.Description>

                        <div className="messages-quick-replies-divider" />

                        <div className="messages-quick-replies-list">
                          {QUICK_REPLY_KEYS.map((replyKey) => (
                            <button
                              key={replyKey}
                              type="button"
                              onClick={() => useQuickReply(replyKey)}
                            >
                              <img
                                src={quickReplyTemplateIcon}
                                alt=""
                                aria-hidden="true"
                              />
                              <span>
                                {t(`messages.quickReplies.${replyKey}`)}
                              </span>
                            </button>
                          ))}
                        </div>
                      </Dialog.Content>
                    </Dialog.Portal>
                  </Dialog.Root>

                  {draft ? (
                    <button
                      type="button"
                      className="messages-clear-draft"
                      onClick={() => {
                        setDraft("");
                        sendTyping(false);
                      }}
                    >
                      {t("messages.composer.clearDraft")}
                    </button>
                  ) : null}
                </div>

                <textarea
                  value={draft}
                  disabled={!canSendChat}
                  onChange={(event) => updateDraft(event.target.value)}
                  onKeyDown={handleComposerKeyDown}
                  placeholder={t("messages.composer.placeholder")}
                  aria-label={t("messages.composer.placeholder")}
                  rows={1}
                />

                <div className="messages-composer-actions">
                  <small>{t("messages.composer.privacy")}</small>
                  <SButton type="submit" disabled={!canSubmitReply}>
                    {isSending
                      ? t("messages.composer.sending")
                      : t("messages.composer.send")}
                  </SButton>
                </div>
              </form>
            </>
          ) : (
            <div className="messages-conversation-placeholder">
              <h2>{t("messages.conversation.chooseTitle")}</h2>
              <p>{t("messages.conversation.chooseDescription")}</p>
            </div>
          )}
        </section>

        {isContextOpen ? (
          <aside
            className="messages-booking-context"
            aria-label={t("messages.context.label")}
          >
            <div className="messages-context-heading">
              <h2>{t("messages.context.title")}</h2>
              <button
                type="button"
                onClick={() => setIsContextOpen(false)}
                aria-label={t("messages.conversation.collapseContext")}
              >
                <CloseContextIcon size={18} aria-hidden="true" />
              </button>
            </div>

            {selectedConversation ? (
              <div className="messages-context-content">
                <div className="messages-booking-summary">
                  <strong>
                    <IdentityLabel
                      name={selectedConversation.patientName}
                      src={selectedConversation.patientAvatarUrl}
                      size={28}
                    />
                  </strong>
                  <b>{selectedConversation.reference}</b>
                  <span>
                    <IdentityLabel
                      name={selectedConversation.resourceName}
                      src={selectedConversation.resourceAvatarUrl}
                      type={selectedConversation.resourceType}
                      size={24}
                    />
                  </span>
                  <small>{selectedConversation.visitType}</small>
                </div>

                <div className="messages-visit-time">
                  <small>{t("messages.context.visitTime")}</small>
                  <strong>{selectedConversation.visitTime}</strong>
                </div>

                <span className="messages-booking-status">
                  {selectedConversation.bookingStatus}
                </span>

                {
                  <SButtonLink
                    variant="secondary"
                    className="messages-context-action"
                    to={`/reception/reviews/${selectedConversation.bookingId}`}
                  >
                    <AppointmentArrow size={17} aria-hidden="true" />
                    {t("messages.context.viewAppointment")}
                  </SButtonLink>
                }

                <div className="messages-context-divider" />

                <div className="messages-documents">
                  <h3>{t("messages.context.requiredDocuments")}</h3>
                  <div className="messages-document-card">
                    <span>
                      <FileText size={17} aria-hidden="true" />
                      {selectedConversation.documentName}
                    </span>
                    <small>{selectedConversation.documentStatus}</small>
                  </div>
                </div>

                {
                  <SButtonLink
                    variant="secondary"
                    className="messages-context-action"
                    to={`/reception/reviews/${selectedConversation.bookingId}`}
                  >
                    <FileText size={17} aria-hidden="true" />
                    {t("messages.context.openDocumentReview")}
                  </SButtonLink>
                }
              </div>
            ) : (
              <div className="messages-context-empty">
                {t("messages.context.empty")}
              </div>
            )}
          </aside>
        ) : null}
      </div>
    </section>
  );
}

