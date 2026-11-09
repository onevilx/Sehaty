import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import type { Document, Note, Patient } from "./types";
import { InlineState } from "../../components/ui/InlineState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { DocumentList } from "./DocumentList";

interface PatientDetail {
  patient: Patient | null;
  visits: {
    id: string;
    type: string;
    status: string;
    createdAt: string;
    documents: Document[];
    consultation: Note | null;
  }[];
}
export default function PatientPage() {
  const { patientId = "" } = useParams();
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useLoad<PatientDetail>(
    `/doctor/patients/${encodeURIComponent(patientId)}`,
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
    <section>
      <Link to="/doctor/patients">{t("doctor.myPatients")}</Link>
      <h1>{data.patient?.fullName}</h1>
      <h2>{t("doctor.visits")}</h2>
      {data.visits.map((visit) => (
        <article className="workspace-card" key={visit.id}>
          <h3>{visit.type}</h3>
          <p>
            {t("doctor.bookedOn")}:{" "}
            {new Date(visit.createdAt).toLocaleDateString(i18n.language)}
          </p>
          <StatusBadge status={visit.status} />
          <DocumentList bookingId={visit.id} documents={visit.documents} />
          {visit.consultation && (
            <div className="workspace-note">
              <h3>{t("doctor.note")}</h3>
              <p>{visit.consultation.note}</p>
              <h3>{t("doctor.instructions")}</h3>
              <p>{visit.consultation.instructions}</p>
            </div>
          )}
          <Link to={`/doctor/consultations/${visit.id}`}>
            {t("doctor.openConsultation")}
          </Link>
        </article>
      ))}
    </section>
  );
}
