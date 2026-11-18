import { useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import * as Popover from "@radix-ui/react-popover";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation, useNavigate } from "react-router";

import sehatyLogoAr from "../../assets/brand/sehaty-logo-ar-dark.svg";
import sehatyLogoEn from "../../assets/brand/sehaty-logo-en-dark.svg";
import sehatySymbol from "../../assets/brand/sehaty-symbol-dark.svg";
import selectedCheckIcon from "../../assets/admin-clinic-settings/check.svg";
import closeIcon from "../../assets/admin-clinic-settings/close.svg";
import breadcrumbRightIcon from "../../assets/reception/figma-icons/breadcrumb-right.svg";
import clinicIcon from "../../assets/reception/figma-icons/header-clinic.svg";
import messagesIcon from "../../assets/reception/figma-icons/nav-messages.svg?raw";
import queueIcon from "../../assets/reception/figma-icons/nav-queue.svg?raw";
import reviewIcon from "../../assets/reception/figma-icons/nav-review.svg?raw";
import todayIcon from "../../assets/reception/figma-icons/nav-today.svg?raw";
import visitsIcon from "../../assets/reception/figma-icons/nav-visits.svg?raw";
import sidebarCollapseIcon from "../../assets/reception/figma-icons/sidebar-collapse.svg";
import sidebarExpandIcon from "../../assets/reception/figma-icons/sidebar-expand.svg";
import languageIcon from "../../assets/reception/figma-icons/utility-language.svg";
import notificationsIcon from "../../assets/reception/figma-icons/utility-notifications.svg";
import accountIcon from "../../assets/shell/account.svg";
import accountSettingsIcon from "../../assets/shell/account-settings.svg";
import logoutIcon from "../../assets/shell/logout.svg";
import { useAuth } from "../../auth/AuthContext";
import {
  type Notification,
  useNotifications,
} from "../../notifications/NotificationProvider";
import "./reception.css";

interface ReceptionNavItem {
  labelKey: "today" | "reviews" | "queue" | "messages" | "visits";
  path: string;
  icon: string;
}

const RECEPTION_NAV: ReceptionNavItem[] = [
  { labelKey: "today", path: "/reception", icon: todayIcon },
  {
    labelKey: "reviews",
    path: "/reception/reviews",
    icon: reviewIcon,
  },
  {
    labelKey: "queue",
    path: "/reception/queue",
    icon: queueIcon,
  },
  {
    labelKey: "messages",
    path: "/reception/messages",
    icon: messagesIcon,
  },
  {
    labelKey: "visits",
    path: "/reception/visits",
    icon: visitsIcon,
  },
];

function getReceptionPageKey(pathname: string): ReceptionNavItem["labelKey"] {
  if (pathname.startsWith("/reception/queue")) {
    return "queue";
  }

  if (pathname.startsWith("/reception/reviews")) {
    return "reviews";
  }

  if (pathname.startsWith("/reception/messages")) {
    return "messages";
  }

  if (pathname.startsWith("/reception/visits")) {
    return "visits";
  }

  return "today";
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

function notificationKey(type: string) {
  return type.replaceAll(".", "_");
}

function notificationDestination(notification: Notification) {
  if (!notification.payload.bookingId) return null;

  return `/reception/reviews/${encodeURIComponent(
    notification.payload.bookingId,
  )}`;
}

function formatNotificationTime(value: string, locale: string) {
  const timestamp = new Date(value).getTime();
  const elapsedMinutes = Math.round((timestamp - Date.now()) / 60_000);
  const formatter = new Intl.RelativeTimeFormat(locale, { numeric: "auto" });

  if (Math.abs(elapsedMinutes) < 60) {
    return formatter.format(elapsedMinutes, "minute");
  }

  const elapsedHours = Math.round(elapsedMinutes / 60);
  if (Math.abs(elapsedHours) < 24) {
    return formatter.format(elapsedHours, "hour");
  }

  return formatter.format(Math.round(elapsedHours / 24), "day");
}

function ReceptionNotificationsPopup({
  onClose,
}: {
  onClose: () => void;
}) {
  const { t, i18n } = useTranslation("reception");
  const navigate = useNavigate();
  const {
    items,
    unreadCount,
    loading,
    error,
    reload,
    markRead,
    markAllRead,
  } = useNotifications();
  const [busyId, setBusyId] = useState<string | null>(null);
  const [isMarkingAll, setIsMarkingAll] = useState(false);
  const [actionFailed, setActionFailed] = useState(false);
  const locale = i18n.language.startsWith("ar") ? "ar-MA" : "en-MA";

  const openNotification = async (notification: Notification) => {
    setBusyId(notification.id);
    setActionFailed(false);

    try {
      if (!notification.isRead) {
        await markRead(notification.id);
      }

      const destination = notificationDestination(notification);
      if (destination) navigate(destination);
      onClose();
    } catch {
      setActionFailed(true);
    } finally {
      setBusyId(null);
    }
  };

  const readAll = async () => {
    setIsMarkingAll(true);
    setActionFailed(false);

    try {
      await markAllRead();
    } catch {
      setActionFailed(true);
    } finally {
      setIsMarkingAll(false);
    }
  };

  return (
    <>
      <header className="reception-notifications-header">
        <h2>{t("notifications.title")}</h2>
        <span className="reception-notifications-count" aria-hidden="true">
          {unreadCount > 99 ? "99+" : unreadCount}
        </span>
        <Popover.Close asChild>
          <button
            type="button"
            className="reception-notifications-close"
            aria-label={t("notifications.close")}
          >
            <img src={closeIcon} alt="" aria-hidden="true" />
          </button>
        </Popover.Close>
      </header>

      {(error || actionFailed) && (
        <div className="reception-notifications-error" role="alert">
          <span>{t("notifications.error")}</span>
          <button
            type="button"
            disabled={loading}
            onClick={() => {
              setActionFailed(false);
              void reload();
            }}
          >
            {t("notifications.retry")}
          </button>
        </div>
      )}

      {loading && items.length === 0 ? (
        <p className="reception-notifications-state" role="status">
          {t("notifications.loading")}
        </p>
      ) : items.length === 0 ? (
        !error && (
          <div className="reception-notifications-empty">
            <img src={notificationsIcon} alt="" aria-hidden="true" />
            <strong>{t("notifications.emptyTitle")}</strong>
            <p>{t("notifications.emptyDescription")}</p>
          </div>
        )
      ) : (
        <ul className="reception-notifications-list">
          {items.slice(0, 3).map((notification) => {
            const key = notificationKey(notification.type);

            return (
              <li
                key={notification.id}
                className={notification.isRead ? "" : "is-unread"}
              >
                <button
                  type="button"
                  disabled={busyId === notification.id}
                  onClick={() => void openNotification(notification)}
                >
                  <span className="reception-notification-copy">
                    <strong>
                      {t(`notifications.types.${key}.title`, {
                        defaultValue: t("notifications.defaultTitle"),
                      })}
                    </strong>
                    <span>
                      {notification.payload.reason ||
                        t(`notifications.types.${key}.description`, {
                          defaultValue: t("notifications.defaultDescription"),
                        })}
                    </span>
                    <small>
                      {formatNotificationTime(notification.createdAt, locale)}
                      {" · "}
                      {t(
                        notification.isRead
                          ? "notifications.read"
                          : "notifications.unread",
                      )}
                    </small>
                  </span>
                  <span className="reception-notification-symbol">
                    <img src={notificationsIcon} alt="" aria-hidden="true" />
                  </span>
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="reception-notifications-actions">
        <Popover.Close asChild>
          <button type="button">{t("notifications.done")}</button>
        </Popover.Close>
        <button
          type="button"
          className="primary"
          disabled={loading || isMarkingAll || unreadCount === 0}
          onClick={() => void readAll()}
        >
          {isMarkingAll
            ? t("notifications.markingAll")
            : t("notifications.markAll")}
        </button>
      </div>
    </>
  );
}

export function ReceptionLayout() {
  const { t, i18n } = useTranslation("reception");
  const { user, logout } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isNotificationsOpen, setIsNotificationsOpen] = useState(false);
  const [isLanguageOpen, setIsLanguageOpen] = useState(false);
  const [isAccountOpen, setIsAccountOpen] = useState(false);
  const [isProfileOpen, setIsProfileOpen] = useState(false);
  const [isLogoutOpen, setIsLogoutOpen] = useState(false);
  const [isSigningOut, setIsSigningOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const pageKey = getReceptionPageKey(location.pathname);
  const pageLabel = t(`layout.nav.${pageKey}`);
  const displayName = user?.full_name ?? t("layout.role");
  const currentLanguage = (i18n.resolvedLanguage || i18n.language).split(
    "-",
  )[0];
  const isArabic = currentLanguage === "ar";
  const { unreadCount } = useNotifications();

  const changeLanguage = (language: "en" | "ar") => {
    void i18n.changeLanguage(language);
    setIsLanguageOpen(false);
  };

  const signOut = async () => {
    setIsSigningOut(true);
    setLogoutFailed(false);

    try {
      await logout();
      navigate("/login");
    } catch {
      setLogoutFailed(true);
    } finally {
      setIsSigningOut(false);
    }
  };

  return (
    <div
      className={`reception-shell${
        isSidebarCollapsed ? " sidebar-collapsed" : ""
      }`}
      dir={isArabic ? "rtl" : "ltr"}
    >
      <aside className="reception-sidebar">
        <div className="reception-sidebar-header">
          <div className="reception-brand">
            {isSidebarCollapsed ? (
              <span className="reception-brand-symbol" aria-hidden="true">
                <img src={sehatySymbol} alt="" />
              </span>
            ) : (
              <img
                className="reception-brand-full"
                src={isArabic ? sehatyLogoAr : sehatyLogoEn}
                alt="Sehaty"
              />
            )}
          </div>

          <button
            type="button"
            className="reception-sidebar-toggle"
            aria-label={
              isSidebarCollapsed
                ? t("layout.actions.expandSidebar")
                : t("layout.actions.collapseSidebar")
            }
            aria-expanded={!isSidebarCollapsed}
            onClick={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
          >
            <img
              src={isSidebarCollapsed ? sidebarExpandIcon : sidebarCollapseIcon}
              alt=""
              aria-hidden="true"
            />
          </button>
        </div>

        {!isSidebarCollapsed ? (
          <div className="reception-role-context">
            <span className="reception-role-marker" aria-hidden="true" />
            <span>{t("layout.role")}</span>
          </div>
        ) : null}

        <nav aria-label={t("layout.role")}>
          {RECEPTION_NAV.map((item) => {
            const label = t(`layout.nav.${item.labelKey}`);

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/reception"}
                aria-label={isSidebarCollapsed ? label : undefined}
                title={isSidebarCollapsed ? label : undefined}
                className={({ isActive }) =>
                  isActive ? "reception-nav-link active" : "reception-nav-link"
                }
              >
                <span
                  className="reception-nav-icon"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: item.icon }}
                />
                <span>{label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="reception-sidebar-spacer" />

        <div className="reception-sidebar-utilities">
          <div className="reception-utility-divider" />

          <Popover.Root
            modal
            open={isNotificationsOpen}
            onOpenChange={setIsNotificationsOpen}
          >
            <Popover.Trigger asChild>
              <button
                type="button"
                className="reception-utility-link reception-notification-trigger"
                aria-label={t("notifications.open", { count: unreadCount })}
                title={
                  isSidebarCollapsed
                    ? t("layout.utilities.notifications")
                    : undefined
                }
              >
                <img src={notificationsIcon} alt="" aria-hidden="true" />
                <span>{t("layout.utilities.notifications")}</span>
                {unreadCount > 0 ? (
                  <strong>{unreadCount > 99 ? "99+" : unreadCount}</strong>
                ) : null}
              </button>
            </Popover.Trigger>

            <Popover.Portal>
              <Popover.Content
                className="reception-notifications-popup"
                side={isArabic ? "left" : "right"}
                align="end"
                sideOffset={12}
                collisionPadding={16}
                dir={isArabic ? "rtl" : "ltr"}
                aria-label={t("notifications.title")}
              >
                <ReceptionNotificationsPopup
                  onClose={() => setIsNotificationsOpen(false)}
                />
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          <Popover.Root open={isLanguageOpen} onOpenChange={setIsLanguageOpen}>
            <Popover.Trigger asChild>
              <button
                type="button"
                className="reception-utility-link"
                aria-label={t("layout.utilities.language")}
                title={
                  isSidebarCollapsed
                    ? t("layout.utilities.language")
                    : undefined
                }
              >
                <img src={languageIcon} alt="" aria-hidden="true" />
                <span>{t("layout.utilities.language")}</span>
                <small>{currentLanguage.toUpperCase()}</small>
              </button>
            </Popover.Trigger>

            <Popover.Portal>
              <Popover.Content
                className="reception-language-popup"
                side={isArabic ? "left" : "right"}
                align="end"
                sideOffset={12}
                collisionPadding={16}
                dir={isArabic ? "rtl" : "ltr"}
                aria-label={t("language.title")}
              >
                <div className="reception-language-header">
                  <h2>{t("language.title")}</h2>
                  <Popover.Close asChild>
                    <button
                      type="button"
                      className="reception-language-close"
                      aria-label={t("language.close")}
                    >
                      <img src={closeIcon} alt="" aria-hidden="true" />
                    </button>
                  </Popover.Close>
                </div>

                <button
                  type="button"
                  className={`reception-language-option${
                    currentLanguage === "en" ? " selected" : ""
                  }`}
                  onClick={() => changeLanguage("en")}
                >
                  <span lang="en">{t("language.english")}</span>
                  <small>EN</small>
                  {currentLanguage === "en" ? (
                    <img src={selectedCheckIcon} alt="" aria-hidden="true" />
                  ) : null}
                </button>

                <button
                  type="button"
                  className={`reception-language-option${
                    currentLanguage === "ar" ? " selected" : ""
                  }`}
                  onClick={() => changeLanguage("ar")}
                >
                  <span lang="ar">{t("language.arabic")}</span>
                  <small>AR</small>
                  {currentLanguage === "ar" ? (
                    <img src={selectedCheckIcon} alt="" aria-hidden="true" />
                  ) : null}
                </button>
              </Popover.Content>
            </Popover.Portal>
          </Popover.Root>

          <div className="reception-account-anchor">
            <Popover.Root
              modal
              open={isAccountOpen}
              onOpenChange={setIsAccountOpen}
            >
              <Popover.Trigger asChild>
                <button
                  type="button"
                  className="reception-account"
                  aria-label={t("account.open")}
                  title={isSidebarCollapsed ? t("account.open") : undefined}
                >
                  <span>{getInitials(displayName)}</span>
                  <div>
                    <strong>{displayName}</strong>
                    <small>{t("layout.role")}</small>
                  </div>
                </button>
              </Popover.Trigger>

              <Popover.Portal>
                <Popover.Content
                  className="reception-account-popup"
                  side={isArabic ? "left" : "right"}
                  align="end"
                  sideOffset={12}
                  collisionPadding={16}
                  dir={isArabic ? "rtl" : "ltr"}
                  aria-label={t("account.menuLabel")}
                >
                  <div className="reception-account-popup-identity">
                    <span className="reception-account-popup-avatar">
                      {getInitials(displayName)}
                    </span>
                    <div>
                      <strong>{displayName}</strong>
                      <small>{t("layout.role")}</small>
                    </div>
                    <Popover.Close asChild>
                      <button
                        type="button"
                        className="reception-account-popup-close"
                        aria-label={t("account.close")}
                      >
                        <img src={closeIcon} alt="" aria-hidden="true" />
                      </button>
                    </Popover.Close>
                  </div>

                  <div className="reception-account-popup-divider" />

                  <div className="reception-account-popup-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountOpen(false);
                        setIsProfileOpen(true);
                      }}
                    >
                      <img src={accountIcon} alt="" aria-hidden="true" />
                      <span>{t("account.profile")}</span>
                    </button>

                    <Popover.Close asChild>
                      <NavLink to="/settings">
                        <img
                          className="reception-account-settings-icon"
                          src={accountSettingsIcon}
                          alt=""
                          aria-hidden="true"
                        />
                        <span>{t("account.settings")}</span>
                      </NavLink>
                    </Popover.Close>

                    <div className="reception-account-popup-divider" />

                    <button
                      type="button"
                      onClick={() => {
                        setIsAccountOpen(false);
                        setIsLogoutOpen(true);
                      }}
                    >
                      <img src={logoutIcon} alt="" aria-hidden="true" />
                      <span>{t("account.logout")}</span>
                    </button>
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>

            <Popover.Root
              modal
              open={isProfileOpen}
              onOpenChange={setIsProfileOpen}
            >
              <Popover.Anchor asChild>
                <span
                  className="reception-profile-popup-anchor"
                  aria-hidden="true"
                />
              </Popover.Anchor>

              <Popover.Portal>
                <Popover.Content
                  className="reception-profile-popup"
                  side={isArabic ? "left" : "right"}
                  align="end"
                  sideOffset={12}
                  collisionPadding={16}
                  dir={isArabic ? "rtl" : "ltr"}
                  aria-label={t("account.profileDialog.title")}
                  onCloseAutoFocus={(event) => event.preventDefault()}
                >
                  <div className="reception-profile-popup-header">
                    <h2>{t("account.profileDialog.title")}</h2>
                    <Popover.Close asChild>
                      <button
                        type="button"
                        aria-label={t("account.profileDialog.close")}
                      >
                        <img src={closeIcon} alt="" aria-hidden="true" />
                      </button>
                    </Popover.Close>
                  </div>

                  <div className="reception-profile-popup-identity">
                    <span>{getInitials(displayName)}</span>
                    <div>
                      <strong>{displayName}</strong>
                      <small>{t("layout.role")}</small>
                    </div>
                  </div>

                  <div className="reception-profile-popup-divider" />

                  <div className="reception-profile-popup-clinic">
                    <small>{t("account.profileDialog.clinicContext")}</small>
                    <strong>{t("layout.clinicName")}</strong>
                  </div>

                  <div className="reception-profile-popup-actions">
                    <button
                      type="button"
                      onClick={() => {
                        setIsProfileOpen(false);
                        setIsAccountOpen(true);
                      }}
                    >
                      {t("account.profileDialog.back")}
                    </button>
                    <Popover.Close asChild>
                      <NavLink to="/settings">
                        {t("account.profileDialog.settings")}
                      </NavLink>
                    </Popover.Close>
                  </div>
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          </div>
        </div>
      </aside>

      <AlertDialog.Root
        open={isLogoutOpen}
        onOpenChange={(open) => {
          if (!isSigningOut) {
            setIsLogoutOpen(open);
            setLogoutFailed(false);
          }
        }}
      >
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="reception-logout-overlay" />
          <AlertDialog.Content
            className="reception-logout-dialog"
            dir={isArabic ? "rtl" : "ltr"}
          >
            <div className="reception-logout-dialog-header">
              <span>
                <img src={logoutIcon} alt="" aria-hidden="true" />
              </span>
              <AlertDialog.Cancel asChild>
                <button
                  type="button"
                  aria-label={t("account.logoutDialog.close")}
                  disabled={isSigningOut}
                >
                  <img src={closeIcon} alt="" aria-hidden="true" />
                </button>
              </AlertDialog.Cancel>
            </div>

            <AlertDialog.Title>
              {t("account.logoutDialog.title")}
            </AlertDialog.Title>
            <AlertDialog.Description>
              {t("account.logoutDialog.description")}
            </AlertDialog.Description>

            {logoutFailed ? (
              <p className="reception-logout-error" role="alert">
                {t("account.logoutDialog.error")}
              </p>
            ) : null}

            <div className="reception-logout-dialog-actions">
              <AlertDialog.Cancel disabled={isSigningOut}>
                {t("account.logoutDialog.cancel")}
              </AlertDialog.Cancel>
              <button
                type="button"
                disabled={isSigningOut}
                onClick={() => void signOut()}
              >
                {isSigningOut
                  ? t("account.logoutDialog.signingOut")
                  : t("account.logoutDialog.confirm")}
              </button>
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>

      <main className="reception-main">
        <header className="reception-header">
          <div className="reception-clinic">
            <img src={clinicIcon} alt="" aria-hidden="true" />
            <span className="reception-clinic-name">
              {t("layout.clinicName")}
            </span>
          </div>

          <span className="reception-header-divider" aria-hidden="true" />

          <div
            className="reception-breadcrumb"
            aria-label={t("layout.breadcrumbLabel")}
          >
            <span>{t("layout.role")}</span>
            <img src={breadcrumbRightIcon} alt="" aria-hidden="true" />
            <span>{pageLabel}</span>
          </div>
        </header>

        <div
          className={
            pageKey === "queue"
              ? "reception-content reception-content-queue"
              : pageKey === "visits"
                ? "reception-content reception-content-visits"
                : pageKey === "today"
                  ? "reception-content reception-content-today"
                  : pageKey === "messages"
                    ? "reception-content reception-content-messages"
                    : "reception-content"
          }
        >
          <Outlet />
        </div>
      </main>
    </div>
  );
}
