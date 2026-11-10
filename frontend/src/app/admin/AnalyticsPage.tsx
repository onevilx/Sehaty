import { useTranslation } from "react-i18next";
import { useLoad } from "../doctor/useLoad";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { AppCard } from "../../components/ui/AppCard";

interface Summary {
  date: string;
  timezone: string;
  bookingsToday: number;
  averageWaitMin: number | null;
  patientsSeenToday: number;
  doctorLoad: { resourceId: string; name: string; patientsSeen: number }[];
}
export default function AnalyticsPage() {
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } =
    useLoad<Summary>("/analytics/summary");
  if (loading && !data)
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
  const maximum = Math.max(
    1,
    ...data.doctorLoad.map((doctor) => doctor.patientsSeen),
  );
  return (
    <section className="analytics-page">
      <div className="workspace-heading">
        <h1>{t("analytics.title")}</h1>
        <SButton
          variant="secondary"
          loading={loading}
          onClick={() => void reload()}
        >
          {t("common.refresh")}
        </SButton>
      </div>
      <p>
        {data.date} · {data.timezone}
      </p>
      <div className="workspace-kpis">
        {[
          [t("analytics.bookings"), data.bookingsToday],
          [
            t("analytics.wait"),
            data.averageWaitMin === null
              ? "—"
              : `${data.averageWaitMin} ${t("common.minutes")}`,
          ],
          [t("analytics.seen"), data.patientsSeenToday],
        ].map(([label, value]) => (
          <AppCard key={label}>
            <h2 className="analytics-metric-label">{label}</h2>
            <strong className="workspace-value">
              {typeof value === "number"
                ? new Intl.NumberFormat(i18n.language).format(value)
                : value}
            </strong>
          </AppCard>
        ))}
      </div>
      <AppCard>
        <h2 className="analytics-chart-title">{t("analytics.doctorLoad")}</h2>
        {!data.doctorLoad.length && <p>{t("common.noData")}</p>}
        {data.doctorLoad.map((doctor) => (
          <div className="analytics-doctor-row" key={doctor.resourceId}>
            <span>
              {doctor.name} · {doctor.patientsSeen}
            </span>
            <div
              className="workspace-bar"
              role="img"
              aria-label={`${doctor.name}: ${doctor.patientsSeen}`}
            >
              <span
                style={{ width: `${(doctor.patientsSeen / maximum) * 100}%` }}
              />
            </div>
          </div>
        ))}
        <p className="mut">{t("analytics.coverage")}</p>
      </AppCard>
    </section>
  );
}
