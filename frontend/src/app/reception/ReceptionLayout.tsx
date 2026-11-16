import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";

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
import settingsIcon from "../../assets/reception/figma-icons/utility-settings.svg";
import sehatyLogo from "../../assets/reception/sehaty-logo.png";
import { useAuth } from "../../auth/AuthContext";
import "./reception.css";

interface ReceptionNavItem {
  label: string;
  path: string;
  icon: string;
}

const RECEPTION_NAV: ReceptionNavItem[] = [
  { label: "Today", path: "/reception", icon: todayIcon },
  {
    label: "Review Inbox",
    path: "/reception/reviews",
    icon: reviewIcon,
  },
  {
    label: "Live Queue",
    path: "/reception/queue",
    icon: queueIcon,
  },
  {
    label: "Messages",
    path: "/reception/messages",
    icon: messagesIcon,
  },
  {
    label: "Visits & Patients",
    path: "/reception/visits",
    icon: visitsIcon,
  },
];

function getReceptionPageLabel(pathname: string) {
  if (pathname.startsWith("/reception/queue")) {
    return "Live Queue";
  }

  if (pathname.startsWith("/reception/reviews")) {
    return "Review Inbox";
  }

  if (pathname.startsWith("/reception/messages")) {
    return "Messages";
  }

  if (pathname.startsWith("/reception/visits")) {
    return "Visits & Patients";
  }

  return "Today";
}

function getInitials(name: string) {
  return name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0]?.toUpperCase())
    .join("");
}

export function ReceptionLayout() {
  const { user } = useAuth();
  const location = useLocation();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const pageLabel = getReceptionPageLabel(location.pathname);
  const displayName = user?.full_name ?? "Reception";

  return (
    <div
      className={`reception-shell${
        isSidebarCollapsed ? " sidebar-collapsed" : ""
      }`}
    >
      <aside className="reception-sidebar">
        <div className="reception-sidebar-header">
          <div className="reception-brand">
            <img src={sehatyLogo} alt="Sehaty" />
          </div>

          <button
            type="button"
            className="reception-sidebar-toggle"
            aria-label={
              isSidebarCollapsed ? "Expand sidebar" : "Collapse sidebar"
            }
            aria-expanded={!isSidebarCollapsed}
            onClick={() => setIsSidebarCollapsed((collapsed) => !collapsed)}
          >
            <img
              src={
                isSidebarCollapsed
                  ? sidebarExpandIcon
                  : sidebarCollapseIcon
              }
              alt=""
              aria-hidden="true"
            />
          </button>
        </div>

        <div className="reception-role-context">
          <span className="reception-role-marker" aria-hidden="true" />
          <span>Reception</span>
        </div>

        <nav aria-label="Reception navigation">
          {RECEPTION_NAV.map((item) => {
            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/reception"}
                aria-label={isSidebarCollapsed ? item.label : undefined}
                title={isSidebarCollapsed ? item.label : undefined}
                className={({ isActive }) =>
                  isActive ? "reception-nav-link active" : "reception-nav-link"
                }
              >
                <span
                  className="reception-nav-icon"
                  aria-hidden="true"
                  dangerouslySetInnerHTML={{ __html: item.icon }}
                />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="reception-sidebar-spacer" />

        <div className="reception-sidebar-utilities">
          <div className="reception-utility-divider" />

          <NavLink
            to="/notifications"
            className="reception-utility-link"
            aria-label="Notifications"
            title={isSidebarCollapsed ? "Notifications" : undefined}
          >
            <img src={notificationsIcon} alt="" aria-hidden="true" />
            <span>Notifications</span>
            <strong>2</strong>
          </NavLink>

          <button
            type="button"
            className="reception-utility-link"
            aria-label="Language"
            title={isSidebarCollapsed ? "Language" : undefined}
          >
            <img src={languageIcon} alt="" aria-hidden="true" />
            <span>Language</span>
            <small>EN</small>
          </button>

          <NavLink
            to="/settings"
            className="reception-utility-link"
            aria-label="Settings"
            title={isSidebarCollapsed ? "Settings" : undefined}
          >
            <img src={settingsIcon} alt="" aria-hidden="true" />
            <span>Settings</span>
          </NavLink>

          <div className="reception-account">
            <span>{getInitials(displayName)}</span>
            <div>
              <strong>{displayName}</strong>
              <small>Reception</small>
            </div>
          </div>
        </div>
      </aside>

      <main className="reception-main">
        <header className="reception-header">
          <div className="reception-clinic">
            <img src={clinicIcon} alt="" aria-hidden="true" />
            <span className="reception-clinic-name">Maârif Medical</span>
          </div>

          <span className="reception-header-divider" aria-hidden="true" />

          <div className="reception-breadcrumb" aria-label="Breadcrumb">
            <span>Reception</span>
            <img src={breadcrumbRightIcon} alt="" aria-hidden="true" />
            <span>{pageLabel}</span>
          </div>
        </header>

        <div
          className={
            pageLabel === "Live Queue"
              ? "reception-content reception-content-queue"
              : pageLabel === "Visits & Patients"
                ? "reception-content reception-content-visits"
                : pageLabel === "Today"
                  ? "reception-content reception-content-today"
                  : pageLabel === "Messages"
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
