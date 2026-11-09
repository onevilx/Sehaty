import { useTranslation } from "react-i18next";
import { useLoad } from "../doctor/useLoad";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";

interface Summary {
  date: string;
  timezone: string;
  bookingsToday: number;
  averageWaitMin: number | null;
  patientsSeenToday: number;
  doctorLoad: { resourceId: string; name: string; patientsSeen: number }[];
}
export default function AnalyticsPage() {
  const { t } = useTranslation();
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
    <section>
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
          <article className="workspace-card" key={label}>
            <h2>{label}</h2>
            <strong className="workspace-value">{value}</strong>
          </article>
        ))}
      </div>
      <h2>{t("analytics.doctorLoad")}</h2>
      {!data.doctorLoad.length && <p>{t("common.noData")}</p>}
      {data.doctorLoad.map((doctor) => (
        <div className="workspace-card" key={doctor.resourceId}>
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
    </section>
  );
}
