import { useState } from "react";
import { NavLink, Outlet, useLocation } from "react-router";
import {
  Bell,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Hospital,
  Languages,
  PanelLeftClose,
  PanelLeftOpen,
  Settings,
  Users,
} from "lucide-react";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/AuthContext";
import { useNotifications } from "../../notifications/NotificationProvider";
import { useLoad } from "../../app/doctor/useLoad";
import type { DayBoard } from "../../app/doctor/types";
import { LanguageSwitcher } from "../ui/LanguageSwitcher";
import { SAvatar } from "../ui/SAvatar";
import logoEnDark from "../../assets/brand/sehaty-logo-en-dark.svg";
import logoArDark from "../../assets/brand/sehaty-logo-ar-dark.svg";
import symbolDark from "../../assets/brand/sehaty-symbol-dark.svg";
import "../../styles/doctor.css";

export function DoctorLayout() {
  const { t, i18n } = useTranslation();
  const { user } = useAuth();
  const { pathname } = useLocation();
  const sectionTitle = pathname.startsWith("/doctor/patients/")
    ? t("doctor.patientHistory")
    : pathname === "/doctor/patients"
      ? t("doctor.myPatients")
      : pathname.startsWith("/doctor/consultations/")
        ? t("doctor.consultation")
        : pathname === "/profile"
          ? t("nav.profile")
          : pathname === "/settings"
            ? t("nav.settings")
            : pathname === "/notifications"
              ? t("notifications.title")
              : null;
  const { unreadCount } = useNotifications();
  const { data } = useLoad<DayBoard>("/doctor/day");
  const [collapsed, setCollapsed] = useState(false);
  const initials = (user?.full_name || "")
    .split(/\s+/)
    .slice(0, 2)
    .map((part) => part[0])
    .join("");
  return (
    <div
      className={`doctor-theme doctor-shell${collapsed ? " doctor-shell-collapsed" : ""}`}
    >
      <aside className="doctor-sidebar">
        <div className="doctor-brand">
          <NavLink to="/doctor" aria-label="Sehaty">
            <img
              className="doctor-logo-full"
              src={i18n.dir() === "rtl" ? logoArDark : logoEnDark}
              alt=""
            />
            <span className="doctor-logo-symbol">
              <img src={symbolDark} alt="" />
            </span>
          </NavLink>
          <button
            type="button"
            onClick={() => setCollapsed(!collapsed)}
            aria-expanded={!collapsed}
            aria-label={t(
              collapsed ? "doctor.expandSidebar" : "doctor.collapseSidebar",
            )}
          >
            {collapsed ? (
              <PanelLeftOpen size={17} />
            ) : (
              <PanelLeftClose size={17} />
            )}
          </button>
        </div>
        <p className="doctor-sidebar-caption">
          <span />{" "}
          <span className="doctor-nav-label">{t("doctor.workspace")}</span>
        </p>
        <nav aria-label={t("doctor.workspace")}>
          <NavLink to="/doctor" end title={t("doctor.workspaceTitle")}>
            <CalendarDays size={18} aria-hidden="true" />
            <span className="doctor-nav-label">
              {t("doctor.workspaceTitle")}
            </span>
          </NavLink>
          <NavLink to="/doctor/patients" title={t("doctor.myPatients")}>
            <Users size={18} aria-hidden="true" />
            <span className="doctor-nav-label">{t("doctor.myPatients")}</span>
          </NavLink>
        </nav>
        <div className="doctor-sidebar-footer">
          <NavLink
            to="/notifications"
            title={t("notifications.title")}
            aria-label={`${t("notifications.title")} (${unreadCount})`}
          >
            <Bell size={18} aria-hidden="true" />
            <span className="doctor-nav-label">{t("notifications.title")}</span>
            {unreadCount > 0 && (
              <b className="doctor-bell-count">
                {unreadCount > 99 ? "99+" : unreadCount}
              </b>
            )}
          </NavLink>
          <div className="doctor-language">
            <span>
              <Languages size={18} aria-hidden="true" />
              <span className="doctor-nav-label">{t("doctor.language")}</span>
            </span>
            <LanguageSwitcher />
          </div>
          <NavLink to="/settings" title={t("doctor.settings")}>
            <Settings size={18} aria-hidden="true" />
            <span className="doctor-nav-label">{t("doctor.settings")}</span>
          </NavLink>
          <NavLink
            to="/profile"
            className="doctor-sidebar-user"
            title={user?.full_name}
          >
            <SAvatar
              initials={initials}
              src={user?.avatar_url}
              alt={user?.full_name}
            />
            <span className="doctor-nav-label">
              <strong>{user?.full_name}</strong>
              <small>{t("doctor.role")}</small>
            </span>
          </NavLink>
        </div>
      </aside>
      <div className="doctor-main">
        <header className="doctor-app-header">
          <div className="doctor-clinic">
            <Hospital size={18} aria-hidden="true" />
            <strong>{data?.clinic?.name || t("doctor.clinic")}</strong>
          </div>
          <div className="doctor-breadcrumb">
            <span>{t("doctor.role")}</span>
            <ChevronRight size={15} aria-hidden="true" />
            <NavLink to="/doctor">{t("doctor.workspaceTitle")}</NavLink>
            {sectionTitle && (
              <>
                <ChevronRight size={15} aria-hidden="true" />
                <span aria-current="page">{sectionTitle}</span>
              </>
            )}
          </div>
          <NavLink
            className="doctor-mobile-back"
            to="/doctor"
            aria-label={t("doctor.back")}
          >
            <ChevronLeft size={18} />
          </NavLink>
        </header>
        <main className="doctor-content">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
