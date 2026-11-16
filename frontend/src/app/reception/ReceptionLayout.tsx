import { useState } from "react";
import * as Popover from "@radix-ui/react-popover";
import { useTranslation } from "react-i18next";
import { NavLink, Outlet, useLocation } from "react-router";

import sehatyLogoAr from "../../assets/brand/sehaty-logo-ar-dark.svg";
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
import settingsIcon from "../../assets/reception/figma-icons/utility-settings.svg";
import sehatyLogo from "../../assets/reception/sehaty-logo.png";
import { useAuth } from "../../auth/AuthContext";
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

export function ReceptionLayout() {
  const { t, i18n } = useTranslation("reception");
  const { user } = useAuth();
  const location = useLocation();
  const [isSidebarCollapsed, setIsSidebarCollapsed] = useState(false);
  const [isLanguageOpen, setIsLanguageOpen] = useState(false);
  const pageKey = getReceptionPageKey(location.pathname);
  const pageLabel = t(`layout.nav.${pageKey}`);
  const displayName = user?.full_name ?? t("layout.role");
  const currentLanguage = (
    i18n.resolvedLanguage ||
    i18n.language ||
    "en"
  ).split("-")[0];
  const isArabic = currentLanguage === "ar";

  const changeLanguage = (language: "en" | "ar") => {
    void i18n.changeLanguage(language);
    setIsLanguageOpen(false);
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
            <img src={isArabic ? sehatyLogoAr : sehatyLogo} alt="Sehaty" />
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
          <span>{t("layout.role")}</span>
        </div>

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

          <NavLink
            to="/notifications"
            className="reception-utility-link"
            aria-label={t("layout.utilities.notifications")}
            title={
              isSidebarCollapsed
                ? t("layout.utilities.notifications")
                : undefined
            }
          >
            <img src={notificationsIcon} alt="" aria-hidden="true" />
            <span>{t("layout.utilities.notifications")}</span>
            <strong>2</strong>
          </NavLink>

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

          <NavLink
            to="/settings"
            className="reception-utility-link"
            aria-label={t("layout.utilities.settings")}
            title={
              isSidebarCollapsed ? t("layout.utilities.settings") : undefined
            }
          >
            <img src={settingsIcon} alt="" aria-hidden="true" />
            <span>{t("layout.utilities.settings")}</span>
          </NavLink>

          <div className="reception-account">
            <span>{getInitials(displayName)}</span>
            <div>
              <strong>{displayName}</strong>
              <small>{t("layout.role")}</small>
            </div>
          </div>
        </div>
      </aside>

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
