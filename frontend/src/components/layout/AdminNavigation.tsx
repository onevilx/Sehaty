import { useState } from "react";
import { NavLink, useLocation, useNavigate } from "react-router";
import { useTranslation } from "react-i18next";
import { ShellIcon } from "./ShellIcon";
import "../../styles/admin-overview.css";

const groups: {
  key: string;
  icon: string;
  items: { to: string; label: string; end?: boolean }[];
}[] = [
  {
    key: "overview",
    icon: "dashboard",
    items: [
      { to: "/admin", label: "shell.operations", end: true },
      { to: "/admin/analytics", label: "adminOverview.analytics" },
    ],
  },
  {
    key: "team",
    icon: "users",
    items: [
      { to: "/admin/users", label: "adminOverview.users" },
      { to: "/admin/roles", label: "adminOverview.rolesPermissions" },
      { to: "/admin/organizations", label: "adminOverview.clinicStaff" },
    ],
  },
  {
    key: "resources",
    icon: "resources",
    items: [
      { to: "/admin/resources", label: "adminOverview.catalog" },
      { to: "/admin/schedules", label: "adminOverview.scheduleSlots" },
    ],
  },
];

export function AdminNavigation({ compact }: { compact: boolean }) {
  const { t } = useTranslation();
  const { pathname } = useLocation();
  const navigate = useNavigate();
  const [closed, setClosed] = useState<string[]>([]);
  return (
    <>
      {groups.map((group) => {
        const open = !closed.includes(group.key);
        const active = group.items.some((item) => item.to === pathname);
        return (
          <div className="shell-admin-group" key={group.key}>
            <button
              type="button"
              className={`shell-nav-item${compact && active ? " active" : ""}`}
              title={t(`adminOverview.${group.key}`)}
              aria-expanded={!compact && open}
              onClick={() => {
                if (compact) navigate(group.items[0].to);
                else
                  setClosed((previous) =>
                    open
                      ? [...previous, group.key]
                      : previous.filter((key) => key !== group.key),
                  );
              }}
            >
              <ShellIcon name={group.icon} />
              <span className="shell-admin-group-label">
                {t(`adminOverview.${group.key}`)}
              </span>
              <ShellIcon name="chevron" className="shell-admin-group-toggle" />
            </button>
            <div className="shell-admin-children" hidden={!open}>
              {group.items.map((item) => (
                <NavLink
                  key={item.to}
                  to={item.to}
                  end={item.end}
                  className={({ isActive }) =>
                    `shell-nav-item shell-admin-child${isActive ? " active" : ""}`
                  }
                >
                  {t(item.label)}
                </NavLink>
              ))}
            </div>
          </div>
        );
      })}
      <NavLink
        to="/admin/settings"
        title={t("shell.clinicSettings")}
        className={({ isActive }) =>
          `shell-nav-item${isActive ? " active" : ""}`
        }
      >
        <ShellIcon name="settings" />
        <span className="doctor-nav-label">{t("shell.clinicSettings")}</span>
      </NavLink>
    </>
  );
}
