import { RefreshButton } from "../../components/ui/RefreshButton";
import { SButton } from "../../components/ui/SButton";
import { receptionError, receptionStatus } from "./reception-i18n";
import {
  ArrowRight,
  ChevronDown,
  FileText,
  PanelRightClose,
  PanelRightOpen,
  Search,
} from "lucide-react";
import * as Dialog from "@radix-ui/react-dialog";
import { useEffect, useMemo, useRef, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { TFunction } from "i18next";

import quickReplyCloseIcon from "../../assets/reception/figma-icons/quick-reply-close.svg";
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

const FILTERS: MessageFilter[] = ["all", "reply", "waiting", "documents"];
const QUICK_REPLY_KEYS = [
  "receivedDocuments",
  "bookingReviewed",
  "clearerDocument",
  "updatedDocument",
] as const;

function createSampleConversations(t: TFunction<"reception">) {
  const unavailable = t("messages.fallback.visitTime");
  const inReview = t("messages.bookingStatus.IN_REVIEW");
  const consultation = t("messages.visitType.consultation");
  const machineVisit = t("messages.visitType.machine");
  const identityDocument = t("messages.samples.identityDocument");

  return [
    {
      id: "lina",
      bookingId: null,
      reference: "SH-0930",
      patientName: "Lina Mansouri",
      initials: "LM",
      resourceName: "Youssef Talai",
      visitType: consultation,
      visitTime: unavailable,
      bookingStatus: inReview,
      latestMessage: t("messages.samples.linaMessage"),
      latestTime: "09:42",
      needsReply: true,
      waitingOnPatient: false,
      documentFollowUp: true,
      unread: true,
      documentName: identityDocument,
      documentStatus: t("messages.documentStatus.PENDING_REVIEW"),
    },
    {
      id: "omar",
      bookingId: null,
      reference: "SH-1015",
      patientName: "Omar Bennani",
      initials: "OB",
      resourceName: t("messages.samples.ecgMachine"),
      visitType: machineVisit,
      visitTime: "10:15",
      bookingStatus: inReview,
      latestMessage: t("messages.samples.omarMessage"),
      latestTime: "09:34",
      needsReply: true,
      waitingOnPatient: false,
      documentFollowUp: false,
      unread: true,
      documentName: identityDocument,
      documentStatus: t("messages.documentStatus.APPROVED"),
    },
    {
      id: "meryem",
      bookingId: null,
      reference: "SH-1030",
      patientName: "Meryem Alaoui",
      initials: "MA",
      resourceName: t("messages.samples.ultrasoundMachine"),
      visitType: machineVisit,
      visitTime: unavailable,
      bookingStatus: inReview,
      latestMessage: t("messages.samples.meryemMessage"),
      latestTime: "09:18",
      needsReply: false,
      waitingOnPatient: true,
      documentFollowUp: true,
      unread: false,
      documentName: t("messages.samples.medicalReferral"),
      documentStatus: t("messages.samples.missing"),
    },
    {
      id: "nadia",
      bookingId: null,
      reference: "SH-1100",
      patientName: "Nadia El Amrani",
      initials: "NE",
      resourceName: "Abderrahmane Abdoullah",
      visitType: consultation,
      visitTime: unavailable,
      bookingStatus: inReview,
      latestMessage: t("messages.samples.nadiaMessage"),
      latestTime: "08:56",
      needsReply: false,
      waitingOnPatient: true,
      documentFollowUp: false,
      unread: false,
      documentName: identityDocument,
      documentStatus: t("messages.documentStatus.APPROVED"),
    },
    {
      id: "adam",
      bookingId: null,
      reference: "SH-1130",
      patientName: "Adam Idrissi",
      initials: "AI",
      resourceName: "Abderrahmane Sebban",
      visitType: consultation,
      visitTime: unavailable,
      bookingStatus: t("messages.bookingStatus.SUBMITTED"),
      latestMessage: t("messages.samples.adamMessage"),
      latestTime: "08:41",
      needsReply: false,
      waitingOnPatient: false,
      documentFollowUp: true,
      unread: false,
      documentName: identityDocument,
      documentStatus: t("messages.documentStatus.default"),
    },
  ] satisfies ReceptionConversation[];
}

function formatVisitTime(
  startAt: string | null,
  locale: string,
  t: TFunction<"reception">,
) {
  if (!startAt) return t("messages.fallback.visitTime");

  return new Intl.DateTimeFormat(locale, {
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
    patientName: booking.patientName ?? t("messages.fallback.unknownPatient"),
    initials: (booking.patientName ?? t("messages.fallback.unknownPatient"))
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join(""),
    resourceName:
      booking.resourceName ?? t("messages.fallback.unassignedResource"),
    visitType:
      booking.type === "machine"
        ? t("messages.visitType.machine")
        : t("messages.visitType.consultation"),
    visitTime: formatVisitTime(booking.slotStartAt, locale, t),
    bookingStatus: formatBookingStatus(booking.status, t),
    latestMessage: waitingOnPatient
      ? t("messages.latestMessage.correctionRequested")
      : needsReply
        ? t("messages.latestMessage.replacementReady")
        : t("messages.latestMessage.bookingConversation"),
    latestTime: new Intl.DateTimeFormat(locale, {
      hour: "2-digit",
      minute: "2-digit",
    }).format(new Date(booking.createdAt)),
    needsReply,
    waitingOnPatient,
    documentFollowUp: booking.documents.length > 0,
    unread: needsReply,
    documentName: document?.docType
      ? receptionStatus(document.docType)
      : t("messages.fallback.requiredDocument"),
    documentStatus: formatDocumentStatus(document?.status, t),
  };
}

export default function ReceptionMessagesPage() {
  const { t, i18n } = useTranslation("reception");
  const socket = useSocket();
  const { bookings, isLoading, errorMessage, refresh } = useReceptionReviews();
  const locale =
    (i18n.resolvedLanguage || i18n.language || "en").split("-")[0] === "ar"
      ? "ar-MA"
      : "en-MA";
  const sampleConversations = useMemo(
    () => createSampleConversations(t),
    [i18n.resolvedLanguage, t],
  );
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<MessageFilter>("all");
  const [selectedId, setSelectedId] = useState("lina");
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
      bookings.length > 0
        ? bookings.map((booking) => conversationFromBooking(booking, t, locale))
        : sampleConversations,
    [bookings, locale, sampleConversations, t],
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
  const {
    currentUserId,
    messages,
    isLoadingHistory,
    isSending,
    chatError,
    isPatientTyping,
    sendMessage,
    sendTyping,
    clearChatError,
  } = useReceptionChat(selectedConversation?.bookingId ?? null);
  const replyCount = availableConversations.filter(
    (conversation) => conversation.needsReply,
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
    await sendCurrentDraft();
  };

  return (
    <section className="messages-page">
      <header className="messages-page-heading">
        <div>
          <p className="messages-page-eyebrow">{t("messages.eyebrow")}</p>
          <h1>{t("messages.title")}</h1>
          <p>{t("messages.subtitle")}</p>
        </div>

        <div
          className={`messages-connection-status ${connectionState}`}
          role="status"
        >
          <span aria-hidden="true" />
          {connectionLabel}
        </div>
        <RefreshButton loading={isLoading} onClick={refresh} />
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
                {t("messages.inbox.needsReply", { count: replyCount })}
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
                  <span className="messages-patient-initials">
                    {conversation.initials}
                  </span>

                  <span className="messages-row-copy">
                    <span className="messages-row-heading">
                      <strong>{conversation.patientName}</strong>
                      <time>{conversation.latestTime}</time>
                      {conversation.unread ? (
                        <i aria-label={t("messages.inbox.unread")} />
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
                <strong>{t("messages.inbox.emptyTitle")}</strong>
                <p>{t("messages.inbox.emptyDescription")}</p>
                <button type="button" onClick={() => setQuery("")}>
                  {t("messages.inbox.clearSearch")}
                </button>
              </div>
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
                      ? t("messages.conversation.collapseContext")
                      : t("messages.conversation.openContext")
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
                    ? t("messages.conversation.reconnectingDraft")
                    : t("messages.conversation.disconnectedDraft")}
                </div>
              ) : null}

              {selectedConversation.bookingId ? (
                <ChatMessageHistory
                  bookingId={selectedConversation.bookingId}
                  currentUserId={currentUserId}
                  patientName={selectedConversation.patientName}
                  messages={messages}
                  isLoading={isLoadingHistory}
                  isPatientTyping={isPatientTyping}
                />
              ) : (
                <div className="messages-history-state">
                  <strong>{t("messages.conversation.noMessagesTitle")}</strong>
                  <span>{t("messages.conversation.sampleDescription")}</span>
                </div>
              )}

              {chatError ? (
                <div className="messages-send-error" role="alert">
                  <span>{receptionError(chatError)}</span>
                  <button type="button" onClick={() => void sendCurrentDraft()}>
                    {t("messages.conversation.retry")}
                  </button>
                  <button type="button" onClick={clearChatError}>
                    {t("messages.conversation.dismissError")}
                  </button>
                </div>
              ) : null}

              <form className="messages-composer" onSubmit={submitReply}>
                <div className="messages-composer-toolbar">
                  <Dialog.Root
                    open={isQuickRepliesOpen}
                    onOpenChange={setIsQuickRepliesOpen}
                  >
                    <Dialog.Trigger asChild>
                      <button
                        type="button"
                        className="messages-quick-replies-trigger"
                      >
                        <span>{t("messages.composer.quickReplies")}</span>
                        <img
                          src={quickReplyTemplateIcon}
                          alt=""
                          aria-hidden="true"
                        />
                      </button>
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
                              type="button"
                              aria-label={t("messages.quickReplies.close")}
                            >
                              <img
                                src={quickReplyCloseIcon}
                                alt=""
                                aria-hidden="true"
                              />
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
                  onChange={(event) => updateDraft(event.target.value)}
                  placeholder={t("messages.composer.placeholder")}
                  aria-label={t("messages.composer.placeholder")}
                  rows={1}
                />

                <div className="messages-composer-actions">
                  <small>{t("messages.composer.privacy")}</small>
                  <SButton
                    type="submit"
                    disabled={
                      !selectedConversation.bookingId ||
                      !draft.trim() ||
                      connectionState !== "connected" ||
                      isSending
                    }
                  >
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
                  <small>{t("messages.context.visitTime")}</small>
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
                    {t("messages.context.viewAppointment")}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="messages-context-action"
                    disabled
                    title={t("messages.context.sampleUnavailable")}
                  >
                    <ArrowRight size={17} aria-hidden="true" />
                    {t("messages.context.viewAppointment")}
                  </button>
                )}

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

                {selectedConversation.bookingId ? (
                  <Link
                    className="messages-context-action"
                    to={`/reception/reviews/${selectedConversation.bookingId}`}
                  >
                    <FileText size={17} aria-hidden="true" />
                    {t("messages.context.openDocumentReview")}
                  </Link>
                ) : (
                  <button
                    type="button"
                    className="messages-context-action"
                    disabled
                    title={t("messages.context.sampleUnavailable")}
                  >
                    <FileText size={17} aria-hidden="true" />
                    {t("messages.context.openDocumentReview")}
                  </button>
                )}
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
