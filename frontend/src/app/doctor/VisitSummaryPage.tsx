import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { EmptyState } from "../../components/ui/EmptyState";
import { Link, useParams } from "react-router";
import { getDateLocale } from '../../i18n/languages';
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import { RefreshButton } from "../../components/ui/RefreshButton";
import { usePatientMobileRefresh } from "../../components/layout/patient-mobile-refresh";
import { VisitDocument } from "./VisitDocument";
import type { VisitContext, FinalizedReport } from "./types";
import reportIcon from "../../assets/visit-summaries/tabs-summary.svg";
import "../appointments/appointments.css";
import "./visit-summaries.css";

interface Summary extends VisitContext {
  bookingId: string;
  updatedAt: string;
  doctor: { fullName: string; avatarUrl?: string | null };
}

function bookingReference(id: string) {
  return id.slice(0, 8).toUpperCase();
}

function visitDate(value: string | null, language: string) {
  if (!value) return "—";
  return new Intl.DateTimeFormat(getDateLocale(language), {
    timeZone: "UTC", day: "numeric", month: "long", year: "numeric",
  }).format(new Date(`${value}Z`));
}

function visitTime(start: string | null, end: string | null | undefined, language: string) {
  if (!start) return "";
  const formatter = new Intl.DateTimeFormat(getDateLocale(language), {
    timeZone: "UTC", hour: "2-digit", minute: "2-digit", hour12: false,
  });
  return formatter.format(new Date(`${start}Z`)) + (end ? `–${formatter.format(new Date(`${end}Z`))}` : "");
}

function SummaryState({ state, onRetry }: { state: "loading" | "empty" | "error"; onRetry?: () => void }) {
  const { t } = useTranslation();
  if (state === "empty") {
    return <EmptyState
      density="compact"
      title={t("visitSummaries.states.empty.title")}
      message={t("visitSummaries.states.empty.description")}
    />;
  }
  return (
    <div className="visit-summaries-state" role={state === "error" ? "alert" : "status"}>
      <h3>{t(`visitSummaries.states.${state}.title`)}</h3>
      <p>{t(`visitSummaries.states.${state}.description`)}</p>
      {state === "error" && onRetry && <SButton variant="secondary" onClick={onRetry}>{t("common.retry")}</SButton>}
    </div>
  );
}

export function VisitSummariesPage() {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useLoad<Summary[]>("/visits");
  usePatientMobileRefresh(reload, loading);
  return (
    <section className="visit-summaries-directory" aria-labelledby="published-reports-heading">
      <header className="visit-summaries-directory-heading">
        <h2 id="published-reports-heading">{t("visitSummaries.published")}</h2>
        {!loading && !error && <span>{t("visitSummaries.available", { count: data?.length ?? 0 })}</span>}
      </header>
      {loading ? <SummaryState state="loading" /> : error ? (
        <SummaryState state="error" onRetry={() => void reload()} />
      ) : !data?.length ? <SummaryState state="empty" /> : (
        <ul className="visit-summaries-list">
          {data.map((summary) => (
            <li key={summary.bookingId} className="visit-summary-row">
              <span className="visit-summary-row-symbol"><img src={reportIcon} width={18} height={18} alt="" aria-hidden="true" /></span>
              <div className="visit-summary-row-identity">
                <h3>{t("visitSummaries.consultation")}</h3>
                <p>
                  <IdentityLabel
                    name={summary.doctor.fullName}
                    src={summary.doctor.avatarUrl}
                    size={28}
                  />
                </p>
                <div className="visit-summary-row-meta">
                  <time dateTime={summary.scheduledAt ?? undefined}>{visitDate(summary.scheduledLocal, i18n.language)}</time>
                  <span>{t("visitSummaries.booking")} <bdi title={summary.bookingId}>{bookingReference(summary.bookingId)}</bdi></span>
                </div>
              </div>
              <span className="visit-summary-finalized">{t("visitSummaries.finalized")}</span>
              <SButtonLink className="visit-summary-view" to={`/visits/${encodeURIComponent(summary.bookingId)}`}>
                {t("visitSummaries.view")}
              </SButtonLink>
            </li>
          ))}
        </ul>
      )}
      {!loading && !error && Boolean(data?.length) && <p className="visit-summaries-help">{t("visitSummaries.publishedOnly")}</p>}
    </section>
  );
}

export default function VisitSummaryPage() {
  const { bookingId = "" } = useParams();
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useLoad<FinalizedReport>(`/visits/${encodeURIComponent(bookingId)}`);
  usePatientMobileRefresh(reload, loading);
  const reference = bookingReference(bookingId);
  const appointmentLink = `/appointments?bookingId=${encodeURIComponent(bookingId)}`;
  return (
    <section className="patient-visit-summary patient-summary-detail" dir={i18n.dir()}>
      <header className="visit-summary-page-heading">
        <div>
          <h1><span className="visit-summary-desktop-copy">{t("visitSummaries.detail.title")}</span><span className="visit-summary-mobile-copy">{t("visitSummaries.detail.documentTitle")}</span></h1>
          <p className="visit-summary-desktop-copy">{t("visitSummaries.detail.subtitle")}</p>
          <p className="visit-summary-mobile-copy">{t("visitSummaries.detail.completedConsultation")} · <bdi>{reference}</bdi></p>
        </div>
        <RefreshButton loading={loading} onClick={() => void reload()} />
        {data && !error && !loading && <span className="visit-summary-finalized">{t("visitSummaries.detail.completedVisit")}</span>}
      </header>
      <SButtonLink className="visit-summary-back" to="/visits">{t("visitSummaries.detail.back")}</SButtonLink>
      {loading ? <SummaryState state="loading" /> : error || !data ? (
        <SummaryState state="error" onRetry={() => void reload()} />
      ) : <>
        <div className="visit-summary-context-strip">
          <strong>{t("visitSummaries.detail.completedConsultation")} · <bdi>{reference}</bdi></strong>
          <span>{visitDate(data.scheduledLocal, i18n.language)} · <bdi dir="ltr">{visitTime(data.scheduledLocal, data.scheduledEndLocal, i18n.language)}</bdi> · <IdentityLabel name={data.doctor.fullName} src={data.doctor.avatarUrl} size={24} /></span>
        </div>
        <div className="visit-summary-detail-columns">
          <aside className="visit-summary-appointment-context" aria-label={t("visitSummaries.detail.appointmentDetails")}>
            <section className="visit-summary-context-card">
              <header><h2>{t("visitSummaries.detail.appointmentDetails")}</h2><span>{t("visitSummaries.detail.completed")}</span></header>
              <h3><IdentityLabel name={data.doctor.fullName} src={data.doctor.avatarUrl} size={28}>{t("visitSummaries.detail.consultationWith", { name: data.doctor.fullName })}</IdentityLabel></h3>
              <dl>
                <div><dt>{t("doctor.patient")}</dt><dd><IdentityLabel name={data.patient?.fullName} src={data.patient?.avatarUrl} size={24}>{data.patient?.fullName ?? "—"}</IdentityLabel></dd></div>
                <div><dt>{t("studio.reference")}</dt><dd><bdi title={bookingId}>{reference}</bdi></dd></div>
              </dl>
              <p>{visitDate(data.scheduledLocal, i18n.language)} · <bdi dir="ltr">{visitTime(data.scheduledLocal, data.scheduledEndLocal, i18n.language)}</bdi> · <bdi>{data.clinic?.name ?? t("app.name")}</bdi></p>
              <div className="visit-summary-context-availability"><h3>{t("visitSummaries.detail.available")}</h3><p>{t("visitSummaries.detail.readApproved")}</p></div>
            </section>
            <section className="visit-summary-about">
              <h2>{t("visitSummaries.detail.about")}</h2>
              <p>{t("visitSummaries.detail.aboutDescription")}</p>
              <strong>{t("visitSummaries.detail.readOnlyHelp")}</strong>
            </section>
          </aside>
          <section className="visit-summary-viewer" aria-label={t("doctor.summary")}>
            <header className="visit-summary-viewer-heading">
              <div><h2>{t("visitSummaries.detail.documentTitle")}</h2><p>{t("visitSummaries.detail.readOnly")}</p></div>
              <Link to={appointmentLink}>{t("visitSummaries.detail.appointment")}</Link>
            </header>
            <div className="visit-summary-document-surface">
              <VisitDocument clinic={data.clinic} scheduledAt={data.scheduledAt} scheduledLocal={data.scheduledLocal}
                doctor={data.doctor.fullName} bookingId={data.bookingId} patient={data.patient?.fullName}
                nextSteps={data.nextSteps} sharedReason={data.sharedReason} note={data.note} instructions={data.instructions}
                headingLevel={2} title={t("visitSummaries.detail.documentTitle")} />
            </div>
          </section>
        </div>
      </>}
    </section>
  );
}

