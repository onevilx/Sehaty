import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { ArrowLeft } from "lucide-react";
import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import type { Document, Note, Patient, VisitContext } from "./types";
import { InlineState } from "../../components/ui/InlineState";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { DocumentList } from "./DocumentList";
import { SButtonLink } from "../../components/ui/SButton";
import { VisitDetails } from "./VisitDetails";

interface PatientDetail {
  patient: Patient | null;
  visits: (VisitContext & {
    id: string;
    type: string;
    status: string;
    createdAt: string;
    documents: Document[];
    consultation: Note | null;
  })[];
}
export default function PatientPage() {
  const { patientId = "" } = useParams();
  const { t } = useTranslation();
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
    <section className="doctor-page patient-history">
      <Link className="workspace-back-link" to="/doctor/patients">
        <ArrowLeft size={16} aria-hidden="true" />
        {t("doctor.myPatients")}
      </Link>
      <h1>
        <IdentityLabel
          name={data.patient?.fullName}
          src={data.patient?.avatarUrl}
          size={44}
        />
      </h1>
      <h2>{t("doctor.visits")}</h2>
      {data.visits.map((visit) => (
        <article
          className="workspace-card patient-history-visit"
          key={visit.id}
        >
          <header>
            <h3>
              {t(`doctor.visitTypes.${visit.type}`, {
                defaultValue: visit.type,
              })}
            </h3>
            <VisitDetails
              clinic={visit.clinic}
              scheduledAt={visit.scheduledAt}
              scheduledLocal={visit.scheduledLocal}
            />
            <StatusBadge status={visit.status} />
          </header>
          <DocumentList bookingId={visit.id} documents={visit.documents} />
          {visit.consultation && (
            <div className="workspace-note">
              <h3>{t("doctor.note")}</h3>
              <p>{visit.consultation.note}</p>
              <h3>{t("doctor.instructions")}</h3>
              <p>{visit.consultation.instructions}</p>
            </div>
          )}
          <div className="doctor-visit-actions">
            <SButtonLink to={`/doctor/consultations/${visit.id}`}>
              {t("doctor.openConsultation")}
            </SButtonLink>
          </div>
        </article>
      ))}
    </section>
  );
}

