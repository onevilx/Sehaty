import { Link } from "react-router";
import { useTranslation } from "react-i18next";
import calendar from "../../assets/visit-summaries/tabs-calendar.svg";
import document from "../../assets/visit-summaries/tabs-document.svg";
import summary from "../../assets/visit-summaries/tabs-summary.svg";
import summaryWhite from "../../assets/visit-summaries/tabs-summary-white.svg";

export type AppointmentTab = "appointments" | "documents" | "visits";
const tabs = [
  { id: "appointments", to: "/appointments", icon: calendar },
  { id: "documents", to: "/documents", icon: document },
  { id: "visits", to: "/visits", icon: summary },
] as const;

export function PatientAppointmentTabs({ active, onChange }: {
  active: AppointmentTab;
  onChange?: (tab: AppointmentTab) => void;
}) {
  const { t } = useTranslation();
  return (
    <nav className="patient-main-tabs" aria-label={t("visitSummaries.tabs.label")}>
      {tabs.map((tab) => {
        const selected = active === tab.id;
        const content = <>
          <img src={selected && tab.id === "visits" ? summaryWhite : tab.icon}
            className={selected && tab.id !== "visits" ? "patient-tab-icon-inverse" : undefined}
            width={18} height={18} alt="" aria-hidden="true" />
          <span className="patient-tab-desktop">{t(`visitSummaries.tabs.${tab.id}`)}</span>
          <span className="patient-tab-mobile">{t(`visitSummaries.tabs.${tab.id}Short`)}</span>
        </>;
        return onChange ? (
          <button key={tab.id} type="button" aria-pressed={selected} onClick={() => onChange(tab.id)}>{content}</button>
        ) : (
          <Link key={tab.id} to={tab.to} aria-current={selected ? "page" : undefined}>{content}</Link>
        );
      })}
    </nav>
  );
}

