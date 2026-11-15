import {
  Bell,
  Building2,
  ChevronRight,
  ClipboardCheck,
  Languages,
  ListOrdered,
  MessageSquare,
  Settings,
  Sun,
  UsersRound,
  type LucideIcon,
} from "lucide-react";
import { NavLink, Outlet, useLocation } from "react-router";

import sehatyLogo from "../../assets/reception/sehaty-logo.png";
import { useAuth } from "../../auth/AuthContext";
import "./reception.css";

interface ReceptionNavItem {
  label: string;
  path: string;
  icon: LucideIcon;
}

const RECEPTION_NAV: ReceptionNavItem[] = [
  { label: "Today", path: "/reception", icon: Sun },
  {
    label: "Review Inbox",
    path: "/reception/reviews",
    icon: ClipboardCheck,
  },
  {
    label: "Live Queue",
    path: "/reception/queue",
    icon: ListOrdered,
  },
  {
    label: "Messages",
    path: "/reception/messages",
    icon: MessageSquare,
  },
  {
    label: "Visits & Patients",
    path: "/reception/visits",
    icon: UsersRound,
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
  const pageLabel = getReceptionPageLabel(location.pathname);
  const displayName = user?.full_name ?? "Reception";

  return (
    <div className="reception-shell">
      <aside className="reception-sidebar">
        <div className="reception-brand">
          <img src={sehatyLogo} alt="Sehaty" />
        </div>

        <div className="reception-role-context">
          <span className="reception-role-marker" aria-hidden="true" />
          <span>Reception</span>
        </div>

        <nav aria-label="Reception navigation">
          {RECEPTION_NAV.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/reception"}
                className={({ isActive }) =>
                  isActive ? "reception-nav-link active" : "reception-nav-link"
                }
              >
                <Icon size={20} aria-hidden="true" />
                <span>{item.label}</span>
              </NavLink>
            );
          })}
        </nav>

        <div className="reception-sidebar-spacer" />

        <div className="reception-sidebar-utilities">
          <div className="reception-utility-divider" />

          <NavLink to="/notifications" className="reception-utility-link">
            <Bell size={20} aria-hidden="true" />
            <span>Notifications</span>
            <strong>2</strong>
          </NavLink>

          <button type="button" className="reception-utility-link">
            <Languages size={20} aria-hidden="true" />
            <span>Language</span>
            <small>EN</small>
          </button>

          <NavLink to="/settings" className="reception-utility-link">
            <Settings size={20} aria-hidden="true" />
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
            <Building2 size={20} aria-hidden="true" />
            <span className="reception-clinic-name">Maârif Medical</span>
          </div>

          <span className="reception-header-divider" aria-hidden="true" />

          <div className="reception-breadcrumb" aria-label="Breadcrumb">
            <span>Reception</span>
            <ChevronRight size={20} aria-hidden="true" />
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
