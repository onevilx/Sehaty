import { useState } from "react";
import { Link, NavLink, useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { ShellIcon } from "./ShellIcon";
import * as Popover from "@radix-ui/react-popover";

export const adminGroups = [
  {
    id: "overview",
    label: "overview",
    icon: "dashboard",
    children: [
      { to: "/admin", label: "operations" },
      { to: "/admin/analytics", label: "analytics" },
    ],
  },
  {
    id: "team",
    label: "team",
    icon: "users",
    children: [
      { to: "/admin/users", label: "users" },
      { to: "/admin/roles", label: "roles" },
      { to: "/admin/organizations", label: "staff" },
    ],
  },
  {
    id: "resources",
    label: "resources",
    icon: "resources",
    children: [
      { to: "/admin/resources", label: "catalog" },
      { to: "/admin/schedules", label: "schedule" },
    ],
  },
  {
    id: "clinic",
    label: "clinic",
    icon: "settings",
    children: [{ to: "/admin/settings", label: "clinic" }],
  },
];

export function adminRouteLabel(pathname: string) {
  return adminGroups
    .flatMap((g) => g.children)
    .find((item) => item.to === pathname)?.label;
}

export function AdminNavigation({ compact = false }: { compact?: boolean }) {
  const { t, i18n } = useTranslation();
  const { pathname } = useLocation();
  const [closed, setClosed] = useState<Record<string, boolean>>({});
  return (
    <div
      className={`admin-navigation${compact ? " admin-navigation-compact" : ""}`}
    >
      {adminGroups.map((group) => {
        const active = group.children.some((child) => child.to === pathname);
        if (compact)
          return (
            <Popover.Root key={group.id}>
              <Popover.Trigger
                className="shell-nav-item"
                aria-label={t(`adminNav.${group.label}`)}
                title={t(`adminNav.${group.label}`)}
              >
                <ShellIcon name={group.icon} />
              </Popover.Trigger>
              <Popover.Portal>
                <Popover.Content
                  className="doctor-theme admin-nav-flyout"
                  dir={i18n.dir()}
                  side={i18n.dir() === "rtl" ? "left" : "right"}
                  align="start"
                  sideOffset={20}
                  collisionPadding={8}
                  aria-label={t(`adminNav.${group.label}`)}
                >
                  {group.children.map((item) => (
                    <Popover.Close asChild key={item.to}>
                      <NavLink
                        to={item.to}
                        end
                        className={({ isActive }) =>
                          `admin-nav-child${isActive ? " active" : ""}`
                        }
                      >
                        {t(`adminNav.${item.label}`)}
                      </NavLink>
                    </Popover.Close>
                  ))}
                </Popover.Content>
              </Popover.Portal>
            </Popover.Root>
          );
        return (
          <div className="admin-nav-group" key={group.id}>
            <div className="admin-nav-parent">
              <Link
                to={group.children[0].to}
                className={`shell-nav-item${group.children.length === 1 && active ? " active" : ""}`}
                aria-current={
                  group.children.length === 1 && active ? "page" : undefined
                }
              >
                <ShellIcon name={group.icon} />
                <span>{t(`adminNav.${group.label}`)}</span>
              </Link>
              {group.children.length > 1 && (
                <button
                  type="button"
                  className="admin-nav-toggle"
                  aria-label={t("adminNav.toggle", {
                    group: t(`adminNav.${group.label}`),
                  })}
                  aria-expanded={!closed[group.id]}
                  aria-controls={`admin-nav-${group.id}`}
                  onClick={() =>
                    setClosed((value) => ({
                      ...value,
                      [group.id]: !value[group.id],
                    }))
                  }
                >
                  <ShellIcon name="chevron" />
                </button>
              )}
            </div>
            {group.children.length > 1 && (
              <div
                id={`admin-nav-${group.id}`}
                className="admin-nav-children"
                hidden={closed[group.id]}
              >
                {group.children.map((item) => (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    end
                    className={({ isActive }) =>
                      `admin-nav-child${isActive ? " active" : ""}`
                    }
                  >
                    {t(`adminNav.${item.label}`)}
                  </NavLink>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}

