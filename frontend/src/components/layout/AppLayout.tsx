import React from "react";
import { DoctorLayout } from "./DoctorLayout";
import { Outlet, NavLink, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { LanguageSwitcher } from "../ui/LanguageSwitcher";
import { LiveIndicator } from "../ui/LiveIndicator";
import { SAvatar } from "../ui/SAvatar";
import { useAuth } from "../../auth/AuthContext";
import { useNotifications } from "../../notifications/NotificationProvider";

interface NavItem {
  to: string;
  icon: string;
  label: string;
  badge?: number;
}

const PATIENT_NAV: NavItem[] = [
  { to: "/dashboard", icon: "ph-squares-four", label: "Dashboard" },
  { to: "/appointments", icon: "ph-calendar-dots", label: "Appointments" },
  { to: "/documents", icon: "ph-file-text", label: "Documents" },
  { to: "/queue", icon: "ph-queue", label: "Live queue" },
  { to: "/chat", icon: "ph-chat-circle-dots", label: "Chat" },
  { to: "/notifications", icon: "ph-bell", label: "Notifications" },
  { to: "/visits", icon: "ph-file-text", label: "Visit summaries" },
];

const DOCTOR_NAV: NavItem[] = [
  { to: "/doctor", icon: "ph-calendar-dots", label: "Doctor day board" },
  { to: "/doctor/patients", icon: "ph-users", label: "My patients" },
  { to: "/notifications", icon: "ph-bell", label: "Notifications" },
];

const ADMIN_NAV: NavItem[] = [
  { to: "/admin", icon: "ph-chart-line-up", label: "Operations" },
  { to: "/admin/users", icon: "ph-users", label: "Users" },
  { to: "/admin/resources", icon: "ph-stethoscope", label: "Resources" },
  { to: "/admin/schedules", icon: "ph-calendar-blank", label: "Schedules" },
  { to: "/admin/analytics", icon: "ph-chart-bar", label: "Analytics" },
  { to: "/admin/audit", icon: "ph-scroll", label: "Audit log" },
  { to: "/admin/settings", icon: "ph-gear", label: "Settings" },
];

function getInitials(fullName: string): string {
  const parts = fullName.trim().split(/\s+/).filter(Boolean);

  return (
    parts
      .slice(0, 2)
      .map((part) => part[0]?.toUpperCase())
      .join("") || "U"
  );
}

function formatRole(role?: string): string {
  if (!role) {
    return "User";
  }

  return role.charAt(0).toUpperCase() + role.slice(1);
}

export function AppLayout() {
  const { t } = useTranslation();
  const location = useLocation();
  const isAdmin = location.pathname.startsWith("/admin");
  const { user } = useAuth();
  const { unreadCount } = useNotifications();
  const nav = isAdmin
    ? ADMIN_NAV
    : user?.roles.includes("doctor")
      ? DOCTOR_NAV
      : PATIENT_NAV;
  const userName = user?.full_name ?? "User";
  const userRole = user?.roles[0];

  if (!isAdmin && user?.roles.includes("doctor")) return <DoctorLayout />;

  return (
    <div
      className="app-shell"
      style={{
        display: "grid",
        gridTemplateColumns: "var(--rail-width) 1fr",
        minHeight: "100vh",
        fontSize: "14px",
      }}
    >
      {/* ── Rail ── */}
      <aside
        style={{
          padding: "16px 12px",
          display: "flex",
          flexDirection: "column",
          gap: "18px",
          background: "var(--color-surface)",
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "9px",
            fontFamily: "var(--font-heading)",
            fontWeight: 600,
            fontSize: "15.5px",
            letterSpacing: "-0.01em",
            padding: "2px 6px",
          }}
        >
          <span
            style={{
              width: "19px",
              height: "19px",
              flexShrink: 0,
              borderRadius: "50%",
              border: "2px solid var(--color-accent)",
              position: "relative",
              display: "inline-block",
            }}
          >
            <span
              style={{
                content: '""',
                position: "absolute",
                inset: "4px",
                borderRadius: "50%",
                background: "var(--color-accent)",
              }}
            />
          </span>
          Sehaty
        </div>

        <nav style={{ display: "flex", flexDirection: "column", gap: "1px" }}>
          <div
            className="k"
            style={{ marginBottom: "5px", marginInlineStart: "8px" }}
          >
            {isAdmin ? "Admin" : "Menu"}
          </div>
          {nav.map((item) => (
            <NavLink
              key={item.to}
              to={item.to}
              end={item.to === "/admin" || item.to === "/doctor"}
              style={({ isActive }) => ({
                display: "flex",
                alignItems: "center",
                gap: "9px",
                padding: "6px 8px",
                borderRadius: "0",
                fontSize: "13.5px",
                color: isActive
                  ? "var(--color-accent-900)"
                  : "color-mix(in srgb, var(--color-text) 80%, transparent)",
                textDecoration: "none",
                background: isActive
                  ? "var(--color-accent-200)"
                  : "transparent",
                fontWeight: isActive ? 600 : 400,
              })}
            >
              <i
                aria-hidden="true"
                className={`ph-duotone ${item.icon}`}
                style={{ fontSize: "16px", opacity: 0.8, flexShrink: 0 }}
              />
              {t(`navigation.${item.label}`, { defaultValue: item.label })}
              {item.badge !== undefined && item.badge > 0 && (
                <span
                  style={{
                    marginInlineStart: "auto",
                    font: "600 10px/1.6 ui-monospace, Menlo, monospace",
                    background: "var(--color-accent-2-600)",
                    color: "#fff",
                    borderRadius: "0",
                    padding: "0 6px",
                  }}
                >
                  {item.badge}
                </span>
              )}
            </NavLink>
          ))}
        </nav>

        <div
          style={{
            marginTop: "auto",
            display: "flex",
            alignItems: "center",
            gap: "9px",
            padding: "6px",
          }}
        >
          <SAvatar
            initials={getInitials(userName)}
            src={user?.avatar_url}
            alt={`${userName}'s avatar`}
            presence="online"
          />

          <div style={{ minWidth: 0 }}>
            <div
              title={userName}
              style={{
                fontSize: "12.5px",
                fontWeight: 600,
                overflow: "hidden",
                textOverflow: "ellipsis",
                whiteSpace: "nowrap",
              }}
            >
              {userName}
            </div>

            <div style={{ fontSize: "10.5px" }} className="mut">
              {formatRole(userRole)}
            </div>
          </div>
        </div>
      </aside>

      {/* ── Main ── */}
      <main
        style={{
          padding: "var(--page-padding)",
          display: "flex",
          flexDirection: "column",
          gap: "16px",
          minWidth: 0,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            gap: "12px",
            marginBottom: "4px",
          }}
        >
          <div
            style={{
              marginInlineStart: "auto",
              display: "flex",
              alignItems: "center",
              gap: "7px",
            }}
          >
            <LiveIndicator />
            <NavLink
              to="/search"
              style={{
                width: "30px",
                height: "30px",
                display: "grid",
                placeItems: "center",
                borderRadius: "0",
                border: "1px solid transparent",
                background: "transparent",
                color: "var(--color-text)",
                fontSize: "17px",
                cursor: "pointer",
              }}
              aria-label={t("common.search")}
            >
              <i
                aria-hidden="true"
                className="ph-duotone ph-magnifying-glass"
              />
            </NavLink>
            <NavLink
              to="/notifications"
              style={{
                width: "30px",
                height: "30px",
                display: "grid",
                placeItems: "center",
                borderRadius: "0",
                border: "1px solid transparent",
                background: "transparent",
                color: "var(--color-text)",
                fontSize: "17px",
                cursor: "pointer",
                position: "relative",
                textDecoration: "none",
              }}
              aria-label={`${t("notifications.title")} (${unreadCount})`}
            >
              <i aria-hidden="true" className="ph-duotone ph-bell" />
              {unreadCount > 0 && (
                <span
                  style={{
                    position: "absolute",
                    top: "3px",
                    insetInlineEnd: "3px",
                    minWidth: "14px",
                    fontSize: "10px",
                    paddingInline: "2px",
                    background: "var(--color-accent-2-600)",
                  }}
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </NavLink>
            <LanguageSwitcher />
          </div>
        </div>
        <Outlet />
      </main>
    </div>
  );
}
