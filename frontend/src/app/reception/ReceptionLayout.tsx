import { NavLink, Outlet } from "react-router";
import "./reception.css";

import {
  Sun,
  ClipboardCheck,
  ListOrdered,
  MessageSquare,
  UsersRound,
  type LucideIcon,
} from "lucide-react";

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

<aside>
  {/* Sidebar */}
  <nav>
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
          <Icon size={20} />
          <span>{item.label}</span>
        </NavLink>
      );
    })}
  </nav>
</aside>;
export function ReceptionLayout() {
  return (
    <div className="reception-shell">
      <aside className="reception-sidebar">
        <div className="reception-brand">
          <span className="reception-brand-word">sehaty</span>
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
      </aside>

      <main className="reception-main">
        <header className="reception-header">
          <header className="reception-header">
            <div className="reception-clinic">
              <span className="reception-clinic-mark" aria-hidden="true">
                M
              </span>

              <span className="reception-clinic-name">Maârif Medical</span>
            </div>

            <div className="reception-breadcrumb" aria-label="Breadcrumb">
              <span>Reception</span>
              <span
                className="reception-breadcrumb-separator"
                aria-hidden="true"
              >
                /
              </span>
              <strong>Review Inbox</strong>
            </div>
          </header>
        </header>

        <div className="reception-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
