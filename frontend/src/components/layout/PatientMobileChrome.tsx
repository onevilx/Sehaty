import type { CSSProperties, ReactNode } from "react";
import { Link, useLocation } from "react-router";
import { usePatientTranslation } from "../../i18n/patient";
import { RefreshButton } from "../ui/RefreshButton";
import type { PatientRefreshAction } from "./patient-mobile-refresh";
import logoEn from "../../assets/landing/logo-en-light.svg";
import logoAr from "../../assets/landing/logo-ar-light.svg";
import findCare from "../../assets/patient-mobile/find-care.svg";
import visits from "../../assets/patient-mobile/visits.svg";
import home from "../../assets/patient-mobile/home.svg";
import messages from "../../assets/patient-mobile/messages.svg";
import profile from "../../assets/patient-mobile/profile.svg";
import bell from "../../assets/patient-mobile/bell.svg";
import "../../styles/patient-mobile.css";

interface PatientMobileChromeProps {
  unreadCount: number;
  refreshAction: PatientRefreshAction | null;
  renderNotifications: (trigger: ReactNode) => ReactNode;
  renderAccount: (trigger: ReactNode) => ReactNode;
}

function NavigationIcon({ source, size }: { source: string; size: number }) {
  return (
    <span
      className="patient-mobile-nav-art"
      aria-hidden="true"
      style={
        {
          "--patient-mobile-icon": `url("${source}")`,
          width: size,
          height: size,
        } as CSSProperties
      }
    />
  );
}

/** Patient-only mobile chrome. Desktop and other role shells keep their layout. */
export function PatientMobileChrome({
  unreadCount,
  refreshAction,
  renderNotifications,
  renderAccount,
}: PatientMobileChromeProps) {
  const { text, locale } = usePatientTranslation();
  const { pathname } = useLocation();
  const rtl = locale.startsWith("ar");
  const links = [
    {
      to: "/search",
      label: "Find Care",
      icon: findCare,
      size: 17.05,
      active: pathname === "/search" || pathname === "/book",
    },
    {
      to: "/appointments",
      label: "Visits",
      icon: visits,
      size: 22,
      active: ["/appointments", "/documents", "/visits"].some(
        (path) => pathname === path || pathname.startsWith(path + "/"),
      ),
    },
    {
      to: "/dashboard",
      label: "Home",
      icon: home,
      size: 18.6,
      active: pathname === "/dashboard",
    },
    {
      to: "/chat",
      label: "Messages",
      icon: messages,
      size: 22,
      active: pathname === "/chat",
    },
  ];

  return (
    <>
      <header className="patient-mobile-topbar" dir={rtl ? "rtl" : "ltr"}>
        <Link
          to="/dashboard"
          aria-label={text("Home")}
          className={`patient-mobile-brand${rtl ? " patient-mobile-brand-ar" : ""}`}
        >
          <img src={rtl ? logoAr : logoEn} alt="Sehaty" />
        </Link>
        <div className="patient-mobile-topbar-actions">
          <RefreshButton
            className="patient-refresh-button"
            loading={refreshAction?.loading}
            aria-label={text("Refresh")}
            title={text("Refresh")}
            onClick={refreshAction?.run ?? (() => window.location.reload())}
          />
          {renderNotifications(
            <button
              type="button"
              className="patient-mobile-bell"
              aria-label={`${text("Notifications")} (${unreadCount})`}
            >
              <img src={bell} alt="" aria-hidden="true" />
              {unreadCount > 0 && (
                <span className="patient-mobile-unread" aria-hidden="true" />
              )}
            </button>,
          )}
        </div>
      </header>
      <nav
        className="patient-mobile-nav"
        aria-label={text("Patient navigation")}
        dir={rtl ? "rtl" : "ltr"}
      >
        {links.map((item) => (
          <Link
            key={item.to}
            to={item.to}
            aria-current={item.active ? "page" : undefined}
          >
            <span className="patient-mobile-nav-icon">
              <NavigationIcon source={item.icon} size={item.size} />
            </span>
            <span>{text(item.label)}</span>
          </Link>
        ))}
        {renderAccount(
          <button
            type="button"
            className={
              pathname === "/profile" || pathname === "/settings"
                ? "patient-mobile-profile active"
                : "patient-mobile-profile"
            }
            aria-label={text("Profile")}
          >
            <span className="patient-mobile-nav-icon">
              <NavigationIcon source={profile} size={22} />
            </span>
            <span>{text("Profile")}</span>
          </button>,
        )}
      </nav>
    </>
  );
}
