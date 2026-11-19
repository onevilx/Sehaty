import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useNotifications } from "../../notifications/NotificationProvider";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import { InlineState } from "../../components/ui/InlineState";
import { useAuth } from "../../auth/AuthContext";
import { ShellIcon } from "../../components/layout/ShellIcon";
import { usePatientMobileRefresh } from "../../components/layout/patient-mobile-refresh";

export default function NotificationCenter() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { items, unreadCount, loading, error, markRead, markAllRead, reload } =
    useNotifications();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  usePatientMobileRefresh(reload, loading);
  const action = async (operation: () => Promise<void>) => {
    setBusy(true);
    setFailed(false);
    try {
      await operation();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <section className="notification-center">
      <div className="workspace-heading">
        <h1>{t("notifications.title")}</h1>
        <SButton
          variant="secondary"
          loading={busy}
          disabled={busy || loading || !unreadCount}
          onClick={() => void action(markAllRead)}
        >
          {t("notifications.markAll")}
        </SButton>
      </div>
      {(error || failed) && (
        <div role="alert">
          <InlineState
            type="error"
            title={t("common.error")}
            message={t("common.requestFailed")}
            action={{
              label: t("common.retry"),
              onClick: () => {
                setFailed(false);
                void reload();
              },
            }}
          />
        </div>
      )}
      {loading && items.length > 0 && (
        <p role="status">{t("common.loading")}</p>
      )}
      {loading && !items.length ? (
        <div role="status">
          <InlineState type="loading" title={t("common.loading")} />
        </div>
      ) : !items.length ? (
        !(error || failed) && (
          <InlineState
            type="empty"
            title={t("notifications.empty")}
            message=""
          />
        )
      ) : (
        <ul className="workspace-list">
          {items.map((notification) => (
            <li
              key={notification.id}
              className={notification.isRead ? "" : "notification-unread"}
            >
              <div className="notification-content">
                <span className="shell-notification-symbol">
                  <ShellIcon name="message" />
                </span>
                <div>
                  <strong>
                    {t(`notificationTypes.${notification.type}`, {
                      defaultValue: t("notifications.update"),
                    })}
                  </strong>
                  <div>
                    {notification.payload.reason && (
                      <p>{notification.payload.reason}</p>
                    )}
                  </div>
                  <small>
                    {new Date(notification.createdAt).toLocaleString(
                      i18n.language,
                    )}
                    {" · "}
                    {t(notification.isRead ? "shell.read" : "shell.unread")}
                  </small>
                </div>
              </div>
              <div className="workspace-actions">
                {!notification.isRead && (
                  <SButton
                    disabled={busy || loading}
                    variant="secondary"
                    onClick={() => void action(() => markRead(notification.id))}
                  >
                    {t("notifications.markRead")}
                  </SButton>
                )}
                {notification.payload.bookingId &&
                  user?.roles.includes("patient") &&
                  notification.type !== "booking.submitted" && (
                    <SButtonLink
                      variant="secondary"
                      to={
                        notification.type === "consultation.report.ready"
                          ? `/visits/${encodeURIComponent(notification.payload.bookingId)}`
                          : `/appointments?booking=${encodeURIComponent(notification.payload.bookingId)}`
                      }
                    >
                      {t(
                        notification.type === "consultation.report.ready"
                          ? "notifications.summary"
                          : "notifications.appointment",
                      )}
                    </SButtonLink>
                  )}
              </div>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
