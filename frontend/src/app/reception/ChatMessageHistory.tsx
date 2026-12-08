import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { useReceptionTranslation } from "./reception-i18n";
import { MessagesSquare, FileText } from "lucide-react";
import { useEffect, useMemo, useRef } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { getLanguageCode } from "../../i18n/languages";

import type { ChatMessage } from "./chat-types";

interface ChatMessageHistoryProps {
  bookingId: string;
  currentUserId: string | null;
  patientId: string;
  patientName: string;
  patientAvatarUrl?: string | null;
  currentUserName?: string;
  currentUserAvatarUrl?: string | null;
  messages: ChatMessage[];
  isLoading: boolean;
  isPatientTyping: boolean;
}

interface MessageGroup {
  key: string;
  label: string;
  messages: ChatMessage[];
}

function groupMessages(
  messages: ChatMessage[],
  locale: string,
  todayLabel: string,
  timeZone: string,
): MessageGroup[] {
  const groups = new Map<string, MessageGroup>();
  const dayKey = (value: Date) =>
    new Intl.DateTimeFormat("en-CA", {
      timeZone,
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(value);
  const todayKey = dayKey(new Date());

  for (const message of messages) {
    const sentAt = new Date(message.sentAt);
    const key = dayKey(sentAt);
    const formattedDate = new Intl.DateTimeFormat(locale, {
      timeZone,
      day: "numeric",
      month: "long",
      year:
        sentAt.getFullYear() === new Date().getFullYear()
          ? undefined
          : "numeric",
    }).format(sentAt);
    const label =
      key === todayKey ? `${todayLabel}, ${formattedDate}` : formattedDate;

    const group = groups.get(key) ?? { key, label, messages: [] };
    group.messages.push(message);
    groups.set(key, group);
  }

  return [...groups.values()];
}

export function ChatMessageHistory({
  bookingId,
  currentUserId,
  patientId,
  patientName,
  patientAvatarUrl,
  currentUserName,
  currentUserAvatarUrl,
  messages,
  isLoading,
  isPatientTyping,
}: ChatMessageHistoryProps) {
  const { t, i18n } = useTranslation("reception");
  const { timeZone } = useReceptionTranslation();
  const endRef = useRef<HTMLDivElement | null>(null);
  const locale = `${getLanguageCode(i18n.resolvedLanguage || i18n.language)}-MA`;
  const groups = useMemo(
    () =>
      groupMessages(messages, locale, t("messages.history.today"), timeZone),
    [locale, messages, t, timeZone],
  );

  useEffect(() => {
    endRef.current?.scrollIntoView({ block: "end" });
  }, [messages.length, isPatientTyping]);

  if (isLoading) {
    return (
      <div className="messages-history-state" role="status">
        <strong>{t("messages.conversation.loadingHistory")}</strong>
        <span>{t("messages.conversation.loadingHistoryDescription")}</span>
      </div>
    );
  }

  if (messages.length === 0) {
    return (
      <div className="messages-history-state">
        <EmptyState
          density="compact"
          icon={<MessagesSquare />}
          title={t("messages.conversation.noMessagesTitle")}
          message={t("messages.conversation.noMessagesDescription")}
        />
        {isPatientTyping ? (
          <span className="messages-typing-indicator" role="status">
            {t("messages.history.patientTyping")}
          </span>
        ) : null}
      </div>
    );
  }

  return (
    <div className="messages-history" aria-live="polite">
      <div className="messages-history-list">
        {groups.map((group) => (
          <section className="messages-day-group" key={group.key}>
            <div className="messages-date-separator">
              <span />
              <time>{group.label}</time>
              <span />
            </div>

            {group.messages.map((message) => {
              const isOutgoing = message.senderId === currentUserId;
              const isPatient = message.senderId === patientId;

              if (message.kind === "system") {
                return (
                  <article className="messages-system-event" key={message.id}>
                    <strong>{message.text}</strong>
                    <time>
                      {new Intl.DateTimeFormat(locale, {
                        timeZone,
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(message.sentAt))}
                    </time>
                  </article>
                );
              }

              if (message.kind === "doc_request") {
                return (
                  <article
                    className="messages-document-request"
                    key={message.id}
                  >
                    <div>
                      <FileText size={16} aria-hidden="true" />
                      <strong>{t("messages.history.documentRequest")}</strong>
                    </div>
                    <p>{message.text}</p>
                    <Link to={`/reception/reviews/${bookingId}`}>
                      {t("messages.history.openDocumentReview")}
                    </Link>
                    <time>
                      {new Intl.DateTimeFormat(locale, {
                        timeZone,
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(message.sentAt))}
                    </time>
                  </article>
                );
              }

              return (
                <article
                  className={`messages-message ${isOutgoing ? "outgoing" : "incoming"}`}
                  key={message.id}
                >
                  <div className="messages-message-bubble">
                    <strong>
                      <IdentityLabel
                        name={isPatient ? patientName : isOutgoing ? currentUserName : undefined}
                        src={isPatient ? patientAvatarUrl : isOutgoing ? currentUserAvatarUrl : undefined}
                        type={isPatient || isOutgoing ? undefined : "CLINIC"}
                        size={20}
                      >
                        {isPatient
                          ? t("messages.history.patient", { name: patientName })
                          : t("messages.history.reception")}
                      </IdentityLabel>
                    </strong>
                    <p>{message.text}</p>
                    <time>
                      {new Intl.DateTimeFormat(locale, {
                        timeZone,
                        hour: "2-digit",
                        minute: "2-digit",
                      }).format(new Date(message.sentAt))}
                    </time>
                  </div>
                </article>
              );
            })}
          </section>
        ))}

        {isPatientTyping ? (
          <div className="messages-typing-indicator" role="status">
            {t("messages.history.patientTyping")}
          </div>
        ) : null}
        <div ref={endRef} />
      </div>
    </div>
  );
}

