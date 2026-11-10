import { useTranslation } from "react-i18next";
import type { VisitContext } from "./types";

export function VisitDetails({
  clinic,
  scheduledLocal,
  className = "workspace-visit-details",
}: VisitContext & { className?: string }) {
  const { t, i18n } = useTranslation();
  // The server applies clinic timezone rules. UTC here only localizes that wall time.
  return (
    <dl className={className}>
      <div>
        <dt>{t("doctor.clinic")}</dt>
        <dd>{clinic?.name || "—"}</dd>
      </div>
      <div>
        <dt>{t("doctor.date")}</dt>
        <dd>
          {scheduledLocal
            ? new Date(`${scheduledLocal}Z`).toLocaleString(i18n.language, {
                timeZone: "UTC",
                dateStyle: "medium",
                timeStyle: "short",
              })
            : "—"}
        </dd>
      </div>
    </dl>
  );
}
