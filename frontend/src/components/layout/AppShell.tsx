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
import { SAvatar } from "../ui/SAvatar";
import { ShellIcon } from "./ShellIcon";
import { PatientMobileChrome } from "./PatientMobileChrome";
import { AdminNavigation, adminRouteLabel } from "./AdminNavigation";
import logoEn from "../../assets/brand/sehaty-logo-en-dark.svg";
import logoAr from "../../assets/brand/sehaty-logo-ar-dark.svg";
import symbol from "../../assets/brand/sehaty-symbol-dark.svg";
import "../../styles/doctor.css";
import "../../styles/shell.css";

type Role = "doctor" | "admin" | "patient" | "receptionist";
type Destination = { to: string; icon: string; label: string; end?: boolean };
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
    { to: "/documents", icon: "documents", label: "nav.documents" },
    { to: "/queue", icon: "history", label: "nav.queue" },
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

export function NotificationsPreview() {
  const { t, i18n } = useTranslation();
  const { items, unreadCount, loading, error, reload, markAllRead } =
    useNotifications();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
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
              <span className="shell-notification-symbol">
                <ShellIcon name="message" />
              </span>
              <div>
                <strong>
                  {t(`notificationTypes.${item.type}`, {
                    defaultValue: t("notifications.update"),
                  })}
                </strong>
                {item.payload.reason && <p>{item.payload.reason}</p>}
                <small>
                  {new Date(item.createdAt).toLocaleString(i18n.language)} ·{" "}
                  {t(item.isRead ? "shell.read" : "shell.unread")}
                </small>
              </div>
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
  useEffect(() => {
    setDrawer(false);
  }, [pathname]);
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
                ? "nav.documents"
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
  const renderAccountMenu = (trigger: ReactNode, mobile = false) => (
    <Utility
      title={user?.full_name || roleLabel}
      trigger={trigger}
      side={mobile ? "top" : undefined}
    >
      {(dismiss) => (
        <>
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

          {mobile && (
            <label className="patient-mobile-language">
              {t("doctor.language")}
              <select
                value={currentLanguage}
                onChange={(event) => {
                  void i18n.changeLanguage(event.target.value);
                  dismiss();
                }}
              >
                <option value="en">English</option>
                <option value="ar">العربية</option>
              </select>
            </label>
          )}
        </>
      )}
    </Utility>
  );
  const renderNotificationsMenu = (trigger: ReactNode, mobile = false) => (
    <Utility
      title={t("notifications.title")}
      count={unreadCount}
      wide
      trigger={trigger}
      side={mobile ? "bottom" : undefined}
    >
      <NotificationsPreview />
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
                `shell-nav-item${isActive || (item.to === "/documents" && isPatientVisit) || (item.to === "/doctor" && pathname.startsWith("/doctor/consultations/")) ? " active" : ""}`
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
          <NotificationsPreview />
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
              {[
                ["en", "English"],
                ["ar", "العربية"],
              ].map(([code, label]) => (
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
            renderAccount={(trigger) => renderAccountMenu(trigger, true)}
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
          className={["doctor-content", contentClassName]
            .filter(Boolean)
            .join(" ")}
        >
          <Outlet />
        </main>
      </div>
    </div>
  );
}
