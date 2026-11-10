import { NavLink, Outlet } from "react-router";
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
        <nav aria-label="Reception navigation">
          {RECEPTION_NAV.map((item) => {
            const Icon = item.icon;

            return (
              <NavLink
                key={item.path}
                to={item.path}
                end={item.path === "/reception"}
                className={({ isActive }) =>
                  isActive
                    ? "reception-nav-link active"
                    : "reception-nav-link"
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
          {/**/}
        </header>

        <div className="reception-content">
          <Outlet />
        </div>
      </main>
    </div>
  );
}