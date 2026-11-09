import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import { InlineState } from "../../components/ui/InlineState";
import { VisitDetails } from "./VisitDetails";
import type { VisitContext } from "./types";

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
  const { data, loading, error, reload } = useLoad<Summary>(
    `/visits/${encodeURIComponent(bookingId)}`,
  );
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
    <article className="workspace-card workspace-note">
      <Link className="workspace-back-link" to="/visits">
        <ArrowLeft size={16} aria-hidden="true" />
        {t("doctor.summaries")}
      </Link>
      <h1>{t("doctor.summary")}</h1>
      <h2>{data.clinic?.name || "Sehaty"}</h2>
      <p>{data.doctor.fullName}</p>
      <VisitDetails
        clinic={data.clinic}
        scheduledAt={data.scheduledAt}
        scheduledLocal={data.scheduledLocal}
      />
      <h3>{t("doctor.note")}</h3>
      <p>{data.note}</p>
      <h3>{t("doctor.instructions")}</h3>
      <p>{data.instructions}</p>
    </article>
  );
}
