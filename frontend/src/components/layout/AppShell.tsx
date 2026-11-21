import {
  useEffect,
  useLayoutEffect,
  useRef,
  useState,
  type MouseEvent,
  type ReactNode,
} from "react";
import { Link, NavLink, Outlet, useLocation, useNavigate } from "react-router";
import * as Dialog from "@radix-ui/react-dialog";
import * as Popover from "@radix-ui/react-popover";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/AuthContext";
import { useNotifications } from "../../notifications/NotificationProvider";
import type { Notification } from "../../notifications/NotificationProvider";
import { notificationDestination, notificationTitle } from "../../notifications/presentation";
import { SAvatar } from "../ui/SAvatar";
import { ShellIcon } from "./ShellIcon";
import { PatientMobileChrome } from "./PatientMobileChrome";
import {
  PatientMobileRefreshContext,
  type PatientRefreshAction,
} from "./patient-mobile-refresh";
import { AdminNavigation, adminRouteLabel } from "./AdminNavigation";
import logoEn from "../../assets/brand/sehaty-logo-en-dark.svg";
import logoAr from "../../assets/brand/sehaty-logo-ar-dark.svg";
import symbol from "../../assets/brand/sehaty-symbol-dark.svg";
import mobileAccountIcon from "../../assets/patient-mobile/utility-account.svg";
import mobileBellIcon from "../../assets/patient-mobile/utility-bell.svg";
import mobileCloseIcon from "../../assets/patient-mobile/utility-close.svg";
import mobileLanguageIcon from "../../assets/patient-mobile/utility-language.svg";
import mobileSelectedIcon from "../../assets/patient-mobile/utility-selected.svg";
import accountSettingsIcon from "../../assets/shell/account-settings.svg";
import logoutIcon from "../../assets/shell/logout.svg";
import "../../styles/doctor.css";
import "../../styles/shell.css";

type Role = "doctor" | "admin" | "patient" | "receptionist";
type Destination = { to: string; icon: string; label: string; end?: boolean };
const defaultLanguageOptions = [
  ["en", "English"],
  ["ar", "العربية"],
] as const;
const frenchLanguageOptions = [
  ["en", "English"],
  ["fr", "Français"],
  ["ar", "العربية"],
] as const;
const destinations: Record<Role, Destination[]> = {
  doctor: [
    {
      to: "/doctor",
      icon: "dashboard",
      label: "doctor.workspaceTitle",
      end: true,
    },
    {
      to: "/doctor/consultations",
      icon: "history",
      label: "studio.myConsultations",
      end: true,
    },
  ],
  admin: [
    { to: "/admin", icon: "dashboard", label: "shell.operations", end: true },
    { to: "/admin/resources", icon: "resources", label: "shell.resources" },
    { to: "/admin/schedules", icon: "calendar", label: "shell.schedules" },
    { to: "/admin/users", icon: "users", label: "shell.users" },
    {
      to: "/admin/roles",
      icon: "users",
      label: "adminOverview.rolesPermissions",
    },
    {
      to: "/admin/organizations",
      icon: "organization",
      label: "adminOverview.clinicStaff",
    },
    {
      to: "/admin/analytics",
      icon: "analytics",
      label: "adminOverview.analytics",
    },
    {
      to: "/admin/settings",
      icon: "organization",
      label: "shell.clinicSettings",
    },
  ],
  receptionist: [
    {
      to: "/reception",
      icon: "sun",
      label: "reception:layout.nav.today",
      end: true,
    },
    {
      to: "/reception/reviews",
      icon: "documents",
      label: "reception:layout.nav.reviews",
    },
    {
      to: "/reception/queue",
      icon: "history",
      label: "reception:layout.nav.queue",
    },
    {
      to: "/reception/messages",
      icon: "message",
      label: "reception:layout.nav.messages",
    },
    {
      to: "/reception/visits",
      icon: "calendar",
      label: "reception:layout.nav.visits",
    },
  ],
  patient: [
    { to: "/dashboard", icon: "sun", label: "nav.dashboard" },
    { to: "/appointments", icon: "appointments", label: "nav.appointments" },
    { to: "/search", icon: "find-care", label: "shell.findCare" },
    { to: "/chat", icon: "message", label: "nav.chat" },
  ],
};

function Utility({
  title,
  trigger,
  children,
  wide = false,
  count,
  side,
}: {
  title: string;
  trigger: ReactNode;
  children: ReactNode | ((dismiss: () => void) => ReactNode);
  wide?: boolean;
  count?: number;
  side?: "top" | "bottom";
}) {
  const { t, i18n } = useTranslation();
  const [open, setOpen] = useState(false);
  return (
    <Popover.Root modal open={open} onOpenChange={setOpen}>
      <Popover.Trigger asChild>{trigger}</Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          className={`doctor-theme shell-popup${wide ? " shell-popup-wide" : ""}`}
          dir={i18n.dir()}
          side={side ?? (i18n.dir() === "rtl" ? "left" : "right")}
          align="end"
          sideOffset={16}
          collisionPadding={12}
          aria-label={title}
          onKeyDown={(event) => {
            if (event.key === "Escape") {
              event.preventDefault();
              event.stopPropagation();
              setOpen(false);
            }
          }}
        >
          <div className="shell-popup-heading">
            <h2>{title}</h2>
            {count !== undefined && (
              <span className="shell-surface-count">{count}</span>
            )}
            <Popover.Close
              className="shell-icon-button"
              aria-label={t("common.close")}
            >
              <ShellIcon name="close" />
            </Popover.Close>
          </div>
          {typeof children === "function"
            ? children(() => setOpen(false))
            : children}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  );
}

export function NotificationsPreview({ role = "patient", onOpen }: { role?: Role; onOpen?: () => void }) {
  const { t, i18n } = useTranslation();
  const navigate = useNavigate();
  const { items, unreadCount, loading, error, reload, markRead, markAllRead } =
    useNotifications();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const openNotification = async (item: Notification) => {
    setBusy(true);
    setFailed(false);
    try {
      if (!item.isRead) await markRead(item.id);
      const destination = notificationDestination(item, role);
      if (destination) {
        navigate(destination);
        onOpen?.();
      }
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  const markAll = async () => {
    setBusy(true);
    setFailed(false);
    try {
      await markAllRead();
    } catch {
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <>
      {(error || failed) && (
        <p role="alert">
          {t("common.requestFailed")}{" "}
          <button
            className="shell-menu-action"
            onClick={() => {
              setFailed(false);
              void reload();
            }}
            disabled={loading || busy}
          >
            {t("common.retry")}
          </button>
        </p>
      )}
      {loading && items.length > 0 && (
        <p role="status">{t("common.loading")}</p>
      )}
      {loading && !items.length ? (
        <p role="status">{t("common.loading")}</p>
      ) : !items.length ? (
        !(error || failed) && (
          <div className="shell-notifications-empty">
            <span>
              <ShellIcon name="bell" />
            </span>
            <strong>{t("notifications.empty")}</strong>
            <p>{t("shell.notificationsHelp")}</p>
          </div>
        )
      ) : (
        <ul className="shell-notification-preview">
          {items.slice(0, 3).map((item) => (
            <li key={item.id} className={item.isRead ? "" : "is-unread"}>
              <button type="button" className="shell-notification-open" disabled={busy || loading} onClick={() => void openNotification(item)}>
              <span className="shell-notification-symbol">
                <ShellIcon name="message" />
              </span>
              <div>
                <strong>
                  {notificationTitle(item, t, role === "receptionist")}
                </strong>
                {item.payload.reason && <p>{item.payload.reason}</p>}
                <small>
                  {new Date(item.createdAt).toLocaleString(i18n.language)} ·{" "}
                  {t(item.isRead ? "shell.read" : "shell.unread")}
                </small>
              </div>
              </button>
            </li>
          ))}
        </ul>
      )}
      {items.length > 0 && (
        <button
          className="shell-menu-action shell-menu-primary"
          disabled={busy || loading || !unreadCount}
          aria-busy={busy || loading}
          onClick={() => void markAll()}
        >
          {t("notifications.markAll")}
        </button>
      )}
      <Popover.Close asChild>
        <Link className="shell-menu-action" to="/notifications">
          {t("shell.viewNotifications")}
        </Link>
      </Popover.Close>
    </>
  );
}

export function AppShell({
  role,
  clinic,
  contentClassName,
}: {
  role: Role;
  clinic?: string;
  contentClassName?: string;
}) {
  const { t, i18n } = useTranslation();
  const { user, logout } = useAuth();
  const { unreadCount } = useNotifications();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [collapsed, setCollapsed] = useState(false);
  const [mobileRefresh, setMobileRefresh] = useState<PatientRefreshAction | null>(
    null,
  );
  const shellRef = useRef<HTMLDivElement>(null);
  const sidebarMotion = useRef<{ edge: number; rtl: boolean } | null>(null);
  const workspaceMotion = useRef<Animation | null>(null);
  const rtl = i18n.dir() === "rtl";
  function toggleSidebar(event: MouseEvent<HTMLButtonElement>) {
    const shell = shellRef.current;
    const main = shell?.querySelector<HTMLElement>(".doctor-main");
    const animate =
      shell &&
      main &&
      typeof main.animate === "function" &&
      event.detail > 0 &&
      window.matchMedia(
        "(min-width: 701px) and (prefers-reduced-motion: no-preference)",
      ).matches;
    if (shell) shell.dataset.sidebarMotion = animate ? "on" : "off";
    if (animate) {
      const bounds = main.getBoundingClientRect();
      sidebarMotion.current = { edge: rtl ? bounds.right : bounds.left, rtl };
    } else sidebarMotion.current = null;
    setCollapsed((value) => !value);
  }
  useLayoutEffect(() => {
    const start = sidebarMotion.current;
    sidebarMotion.current = null;
    workspaceMotion.current?.cancel();
    const shell = shellRef.current;
    const main = shell?.querySelector<HTMLElement>(".doctor-main");
    if (!start || !shell || !main) return;
    const bounds = main.getBoundingClientRect();
    const offset = start.edge - (start.rtl ? bounds.right : bounds.left);
    const tokens = getComputedStyle(shell);
    const durationToken = tokens
      .getPropertyValue("--sidebar-motion-duration")
      .trim();
    // Production CSS may normalize milliseconds to seconds.
    const duration =
      parseFloat(durationToken) * (durationToken.endsWith("ms") ? 1 : 1000);
    // Change layout once, then bridge the old and new edges with a transform.
    // A second click starts at the currently visible edge, even mid-transition.
    const animation = main.animate(
      [
        { transform: `translateX(${offset}px)` },
        { transform: "translateX(0px)" },
      ],
      {
        duration,
        easing: tokens.getPropertyValue("--ease-out").trim(),
      },
    );
    workspaceMotion.current = animation;
    return () => animation.cancel();
  }, [collapsed, rtl]);
  useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const cancel = () => workspaceMotion.current?.cancel();
    const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");
    window.addEventListener("resize", cancel);
    reducedMotion.addEventListener("change", cancel);
    return () => {
      window.removeEventListener("resize", cancel);
      reducedMotion.removeEventListener("change", cancel);
    };
  }, []);
  const [drawer, setDrawer] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const [logoutFailed, setLogoutFailed] = useState(false);
  const [mobileAccountPanel, setMobileAccountPanel] = useState<
    "account" | "language" | null
  >(null);
  const mobileLanguageHeading = useRef<HTMLHeadingElement>(null);
  useEffect(() => {
    setDrawer(false);
    setMobileAccountPanel(null);
  }, [pathname]);
  useLayoutEffect(() => {
    if (mobileAccountPanel === "language") mobileLanguageHeading.current?.focus();
  }, [mobileAccountPanel]);
  useEffect(() => {
    if (!mobileAccountPanel) return;
    const media = window.matchMedia("(max-width: 700px)");
    const closeOnDesktop = (event: MediaQueryListEvent) => {
      if (!event.matches) setMobileAccountPanel(null);
    };
    media.addEventListener("change", closeOnDesktop);
    return () => media.removeEventListener("change", closeOnDesktop);
  }, [mobileAccountPanel]);
  const nav = destinations[role];
  const isPatientVisit =
    role === "patient" && /^\/visits(?:\/|$)/.test(pathname);
  const home = nav[0].to;
  const roleLabel = t(`shell.roles.${role}`);
  const section =
    pathname === "/profile"
      ? "nav.profile"
      : pathname === "/settings"
        ? "nav.settings"
        : pathname === "/notifications"
          ? "notifications.title"
          : pathname.startsWith("/doctor/consultations/")
            ? "studio.title"
            : pathname.startsWith("/doctor/patients/")
              ? "doctor.patientHistory"
              : isPatientVisit
                ? pathname === "/visits" ? "visitSummaries.title" : "doctor.summary"
                : nav.find(
                    (item) =>
                      pathname === item.to ||
                      (!item.end && pathname.startsWith(item.to + "/")),
                  )?.label;
  const adminSection = role === "admin" ? adminRouteLabel(pathname) : undefined;
  const title = adminSection
    ? t(`adminNav.${adminSection}`)
    : section
      ? t(section)
      : roleLabel;
  const initials = (user?.full_name || "")
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
  const currentLanguage = (i18n.resolvedLanguage || i18n.language).split(
    "-",
  )[0];
  const frenchEnabled =
    (role === "receptionist" &&
      (pathname === "/reception" || pathname.startsWith("/reception/"))) ||
    (role === "patient" && pathname === "/chat");
  const languageOptions = frenchEnabled
    ? frenchLanguageOptions
    : defaultLanguageOptions;
  useEffect(() => {
    if (!frenchEnabled && currentLanguage === "fr") {
      void i18n.changeLanguage("en");
    }
  }, [currentLanguage, frenchEnabled, i18n]);
  const signOut = async () => {
    setSigningOut(true);
    setLogoutFailed(false);
    try {
      await logout();
      navigate("/login");
    } catch {
      setLogoutFailed(true);
    } finally {
      setSigningOut(false);
    }
  };
  const renderAccountMenu = (trigger: ReactNode) => (
    <Utility title={user?.full_name || roleLabel} trigger={trigger}>
      <p className="shell-account-role">{roleLabel}</p>
      <Popover.Close asChild>
        <Link className="shell-menu-action" to="/profile">
          <ShellIcon name="account" />
          {t("nav.profile")}
        </Link>
      </Popover.Close>
      <Popover.Close asChild>
        <Link className="shell-menu-action" to="/settings">
          <ShellIcon name="settings" />
          {t("nav.settings")}
        </Link>
      </Popover.Close>
      <button
        className="shell-menu-action"
        disabled={signingOut}
        onClick={() => void signOut()}
      >
        <ShellIcon name="logout" />
        {t("shell.signOut")}
      </button>
      {logoutFailed && <p role="alert">{t("common.actionFailed")}</p>}
    </Utility>
  );
  const renderMobileAccount = (trigger: ReactNode) => {
    const choosingLanguage = mobileAccountPanel === "language";
    const closeButton = (
      <Dialog.Close
        className="patient-mobile-sheet-close"
        aria-label={t("common.close")}
      >
        <img src={mobileCloseIcon} alt="" />
      </Dialog.Close>
    );
    return (
      <Dialog.Root
        open={mobileAccountPanel !== null}
        onOpenChange={(open) => setMobileAccountPanel(open ? "account" : null)}
      >
        <Dialog.Trigger asChild>{trigger}</Dialog.Trigger>
        <Dialog.Portal>
          <Dialog.Overlay className="shell-drawer-overlay" />
          <Dialog.Content
            className="doctor-theme patient-mobile-sheet"
            dir={i18n.dir()}
            aria-describedby={undefined}
          >
            <div className="patient-mobile-sheet-handle" aria-hidden="true" />
            {choosingLanguage ? (
              <>
                <header className="patient-mobile-sheet-heading">
                  <Dialog.Title ref={mobileLanguageHeading} tabIndex={-1}>
                    {t("doctor.language")}
                  </Dialog.Title>
                  {closeButton}
                </header>
                {languageOptions.map(([code, label]) => (
                  <Dialog.Close
                    key={code}
                    className="shell-menu-action patient-mobile-language-choice"
                    aria-pressed={currentLanguage === code}
                    onClick={() => void i18n.changeLanguage(code)}
                  >
                    <span lang={code}>{label}</span>
                    <small lang="en" aria-hidden="true">{code.toUpperCase()}</small>
                    {currentLanguage === code && (
                      <img src={mobileSelectedIcon} alt="" />
                    )}
                  </Dialog.Close>
                ))}
              </>
            ) : (
              <>
                <header className="patient-mobile-sheet-identity">
                  <SAvatar
                    initials={initials}
                    src={user?.avatar_url}
                    size={44}
                    style={{
                      background: "#f5f5ee",
                      color: "#104f46",
                      fontSize: 14,
                      fontWeight: 500,
                    }}
                  />
                  <div className="patient-mobile-sheet-name">
                    <Dialog.Title dir="auto">
                      {user?.full_name || roleLabel}
                    </Dialog.Title>
                    <p>{roleLabel}</p>
                  </div>
                  {closeButton}
                </header>
                <div className="patient-mobile-sheet-divider" />
                <div className="patient-mobile-sheet-actions">
                  <Dialog.Close asChild>
                    <Link className="shell-menu-action" to="/profile">
                      <img src={mobileAccountIcon} alt="" />
                      {t("shell.mobileProfile")}
                    </Link>
                  </Dialog.Close>
                  <Dialog.Close asChild>
                    <Link className="shell-menu-action" to="/settings">
                      <img src={accountSettingsIcon} alt="" />
                      {t("shell.mobileAccountSettings")}
                    </Link>
                  </Dialog.Close>
                  <div className="patient-mobile-sheet-divider" />
                  <button
                    type="button"
                    className="shell-menu-action"
                    disabled={signingOut}
                    onClick={() => void signOut()}
                  >
                    <img src={logoutIcon} alt="" />
                    {t("shell.mobileSignOut")}
                  </button>
                  {logoutFailed && <p role="alert">{t("common.actionFailed")}</p>}
                  <button
                    type="button"
                    className="shell-menu-action patient-mobile-language-trigger"
                    aria-label={`${t("doctor.language")} ${currentLanguage.toUpperCase()}`}
                    onClick={() => setMobileAccountPanel("language")}
                  >
                    <img src={mobileLanguageIcon} alt="" />
                    <span>{t("doctor.language")}</span>
                    <small lang="en">{currentLanguage.toUpperCase()}</small>
                  </button>
                  <Dialog.Close asChild>
                    <Link className="shell-menu-action" to="/notifications">
                      <img src={mobileBellIcon} alt="" />
                      {t("notifications.title")}
                    </Link>
                  </Dialog.Close>
                </div>
              </>
            )}
          </Dialog.Content>
        </Dialog.Portal>
      </Dialog.Root>
    );
  };
  const renderNotificationsMenu = (trigger: ReactNode, mobile = false) => (
    <Utility
      title={t("notifications.title")}
      count={unreadCount}
      wide
      trigger={trigger}
      side={mobile ? "bottom" : undefined}
    >
      {(dismiss) => <NotificationsPreview role={role} onOpen={dismiss} />}
    </Utility>
  );
  const sidebar = (mobile = false) => (
    <div
      className={`doctor-sidebar shell-sidebar${mobile ? " shell-sidebar-drawer" : ""}`}
    >
      <div className="doctor-brand shell-brand">
        <Link to={home} aria-label="Sehaty">
          <img
            className="doctor-logo-full"
            src={i18n.dir() === "rtl" ? logoAr : logoEn}
            alt=""
          />
          <span className="doctor-logo-symbol">
            <img src={symbol} alt="" />
          </span>
        </Link>
        {mobile ? (
          <Dialog.Close
            className="shell-icon-button"
            aria-label={t("common.close")}
          >
            <ShellIcon name="close" />
          </Dialog.Close>
        ) : (
          <button
            className="shell-icon-button shell-toggle"
            aria-expanded={!collapsed}
            aria-label={t(
              collapsed ? "doctor.expandSidebar" : "doctor.collapseSidebar",
            )}
            onClick={toggleSidebar}
          >
            <ShellIcon name="collapse" />
          </button>
        )}
      </div>
      <p className="doctor-sidebar-caption">
        <span />
        <span className="doctor-nav-label">
          {t(`shell.workspaces.${role}`)}
        </span>
      </p>
      <nav
        className="shell-navigation"
        aria-label={t(`shell.workspaces.${role}`)}
      >
        {role === "admin" ? (
          <AdminNavigation compact={collapsed && !mobile} />
        ) : (
          nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.end}
              title={t(item.label)}
              className={({ isActive }) =>
                `shell-nav-item${isActive || (item.to === "/appointments" && isPatientVisit) || (item.to === "/doctor" && pathname.startsWith("/doctor/consultations/")) ? " active" : ""}`
              }
            >
              <ShellIcon name={item.icon} />
              <span className="doctor-nav-label">{t(item.label)}</span>
            </NavLink>
          ))
        )}
      </nav>
      <div className="doctor-sidebar-footer shell-sidebar-footer">
        <Utility
          title={t("notifications.title")}
          count={unreadCount}
          wide
          trigger={
            <button
              className="shell-nav-item"
              aria-label={`${t("notifications.title")} (${unreadCount})`}
              title={t("notifications.title")}
            >
              <ShellIcon name="bell" />
              <span className="doctor-nav-label">
                {t("notifications.title")}
              </span>
              {unreadCount > 0 && (
                <span className="doctor-bell-count">
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </button>
          }
        >
          {(dismiss) => <NotificationsPreview role={role} onOpen={dismiss} />}
        </Utility>
        <Utility
          title={t("doctor.language")}
          trigger={
            <button
              className="shell-nav-item"
              title={t("doctor.language")}
              aria-label={t("doctor.language")}
            >
              <ShellIcon name="language" />
              <span className="doctor-nav-label">{t("doctor.language")}</span>
              <small className="shell-language-code doctor-nav-label">
                {currentLanguage.toUpperCase()}
              </small>
            </button>
          }
        >
          {(dismiss) => (
            <RadioGroup.Root
              value={currentLanguage}
              onValueChange={(code) => {
                void i18n.changeLanguage(code);
                dismiss();
              }}
              orientation="vertical"
              dir={i18n.dir()}
              aria-label={t("doctor.language")}
              className="shell-language-options"
            >
              {languageOptions.map(([code, label]) => (
                <RadioGroup.Item
                  key={code}
                  className="shell-menu-action"
                  value={code}
                  onClick={() => {
                    if (code === currentLanguage) dismiss();
                  }}
                >
                  <span lang={code}>{label}</span>
                  <small>{code.toUpperCase()}</small>
                  <span className="shell-language-check" aria-hidden="true">
                    {currentLanguage === code ? "✓" : ""}
                  </span>
                </RadioGroup.Item>
              ))}
            </RadioGroup.Root>
          )}
        </Utility>
        {renderAccountMenu(
          <button
            className="shell-nav-item doctor-sidebar-user shell-account"
            aria-label={t("shell.account")}
            title={user?.full_name}
          >
            <SAvatar
              initials={initials}
              src={user?.avatar_url}
              alt={user?.full_name}
              style={{ background: "#f5f5ee", color: "#104f46" }}
            />
            <span className="doctor-nav-label">
              <strong>{user?.full_name}</strong>
              <small>{roleLabel}</small>
            </span>
          </button>,
        )}
      </div>
    </div>
  );
  return (
    <div
      ref={shellRef}
      className={`doctor-theme doctor-shell shared-shell shell-role-${role}${role === "admin" ? " admin-shell" : ""}${collapsed ? " doctor-shell-collapsed" : ""}`}
    >
      <a href="#workspace-content" className="shell-skip">
        {t("landing.skip")}
      </a>
      <aside className="shell-desktop-sidebar">{sidebar()}</aside>
      <div className="doctor-main">
        {role === "patient" && (
          <PatientMobileChrome
            unreadCount={unreadCount}
            refreshAction={mobileRefresh}
            renderAccount={renderMobileAccount}
            renderNotifications={(trigger) =>
              renderNotificationsMenu(trigger, true)
            }
          />
        )}
        <Dialog.Root open={drawer} onOpenChange={setDrawer}>
          <div className="shell-mobile-bar">
            <Link to={home} aria-label="Sehaty">
              <img
                className="doctor-logo-full"
                src={i18n.dir() === "rtl" ? logoAr : logoEn}
                alt=""
              />
            </Link>
            <Dialog.Trigger
              className="shell-icon-button"
              aria-label={t("shell.openMenu")}
            >
              <ShellIcon name="menu" />
            </Dialog.Trigger>
          </div>
          <Dialog.Portal>
            <Dialog.Overlay className="shell-drawer-overlay" />
            <Dialog.Content
              className="doctor-theme shell-drawer"
              dir={i18n.dir()}
              aria-describedby={undefined}
            >
              <Dialog.Title className="shell-sr-only">
                {t("shell.navigation")}
              </Dialog.Title>
              {sidebar(true)}
            </Dialog.Content>
          </Dialog.Portal>
        </Dialog.Root>
        <header className="doctor-app-header shell-header">
          <div className="doctor-clinic">
            <ShellIcon name="clinic" />
            <span>{clinic || t("app.name")}</span>
          </div>
          <nav className="doctor-breadcrumb" aria-label={t("shell.breadcrumb")}>
            <Link to={home}>
              {role === "admin" ? t("shell.workspaces.admin") : roleLabel}
            </Link>
            <ShellIcon name="chevron" />
            <span aria-current="page">
              {role === "admin" &&
              (pathname === "/admin" || pathname === "/admin/analytics")
                ? `${t("adminOverview.overview")} / ${title}`
                : title}
            </span>
          </nav>
        </header>
        <main
          id="workspace-content"
          tabIndex={-1}
          className={["doctor-content", contentClassName].filter(Boolean).join(" ")}
        >
          <PatientMobileRefreshContext.Provider
            value={role === "patient" ? setMobileRefresh : null}
          >
            <Outlet />
          </PatientMobileRefreshContext.Provider>
        </main>
      </div>
    </div>
  );
}
