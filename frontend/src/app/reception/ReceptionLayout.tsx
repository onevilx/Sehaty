import { useLocation } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "../../hooks/useLoad";
import { AppShell } from "../../components/layout/AppShell";
import {
  ReceptionClinicContext,
  type ReceptionClinic,
} from "./ReceptionClinicContext";
import "../../styles/admin-controls.css";
import "./reception.css";

/** Reception uses the same shell, sidebar and utility menus as Administration. */
export function ReceptionLayout() {
  const clinic = useLoad<ReceptionClinic>("/clinic");
  const { pathname } = useLocation();
  const { t } = useTranslation("reception");
  const isReceptionPage =
    pathname === "/reception" || pathname.startsWith("/reception/");
  const section =
    pathname === "/reception"
      ? "today"
      : pathname.startsWith("/reception/queue")
        ? "queue"
        : pathname.startsWith("/reception/visits")
          ? "visits"
          : pathname.startsWith("/reception/messages")
            ? "messages"
            : "reviews";

  return (
    <ReceptionClinicContext.Provider value={clinic.data}>
      <AppShell
        role="receptionist"
        clinic={clinic.data?.name || t("Clinic", { keySeparator: false })}
        contentClassName={
          isReceptionPage
            ? `reception-content reception-content-${section} admin-controls reception-controls`
            : undefined
        }
      />
    </ReceptionClinicContext.Provider>
  );
}
