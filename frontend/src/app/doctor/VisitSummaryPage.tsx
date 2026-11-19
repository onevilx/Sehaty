import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import { InlineState } from "../../components/ui/InlineState";
import { usePatientMobileRefresh } from "../../components/layout/patient-mobile-refresh";
import { VisitDocument } from "./VisitDocument";
import type { VisitContext, FinalizedReport } from "./types";

interface Summary extends VisitContext {
  bookingId: string;
  note: string;
  instructions: string;
  updatedAt: string;
  doctor: { fullName: string };
}
export function VisitSummariesPage() {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useLoad<Summary[]>("/visits");
  return (
    <section>
      <h1>{t("doctor.summaries")}</h1>
      {loading ? (
        <InlineState type="loading" title={t("common.loading")} />
      ) : error ? (
        <InlineState
          type="error"
          title={t("common.error")}
          message={t("common.requestFailed")}
          action={{ label: t("common.retry"), onClick: () => void reload() }}
        />
      ) : !data?.length ? (
        <p>{t("common.noData")}</p>
      ) : (
        <ul className="workspace-list">
          {data.map((summary) => (
            <li key={summary.bookingId}>
              <Link to={`/visits/${summary.bookingId}`}>
                {summary.doctor.fullName} ·{" "}
                {summary.scheduledLocal
                  ? new Date(`${summary.scheduledLocal}Z`).toLocaleDateString(
                      i18n.language,
                      {
                        timeZone: "UTC",
                      },
                    )
                  : "—"}
              </Link>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
export default function VisitSummaryPage() {
  const { bookingId = "" } = useParams();
  const { t } = useTranslation();
  const { data, loading, error, reload } = useLoad<FinalizedReport>(
    `/visits/${encodeURIComponent(bookingId)}`,
  );
  usePatientMobileRefresh(reload, loading);
  if (loading)
    return <InlineState type="loading" title={t("common.loading")} />;
  if (error || !data)
    return (
      <InlineState
        type="error"
        title={t("common.error")}
        message={t("common.requestFailed")}
        action={{ label: t("common.retry"), onClick: () => void reload() }}
      />
    );
  return (
    <section className="patient-visit-summary">
      <Link className="workspace-back-link" to="/visits">
        <ArrowLeft size={16} aria-hidden="true" />
        {t("doctor.summaries")}
      </Link>
      <VisitDocument
        clinic={data.clinic}
        scheduledAt={data.scheduledAt}
        scheduledLocal={data.scheduledLocal}
        doctor={data.doctor.fullName}
        bookingId={data.bookingId}
        patient={data.patient?.fullName}
        nextSteps={data.nextSteps}
        sharedReason={data.sharedReason}
        note={data.note}
        instructions={data.instructions}
      />
    </section>
  );
}
