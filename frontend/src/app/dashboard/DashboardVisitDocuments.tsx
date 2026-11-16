import { usePatientTranslation, patientStatus } from "../../i18n/patient";
import { Link } from "react-router";
import documentIcon from "../../assets/dashboard/document.svg";
import correctionIcon from "../../assets/dashboard/document-correction.svg";
import PatientDocumentLink from "../appointments/PatientDocumentLink";
import type { PatientDocument } from "../appointments/types";
import { appointmentDetailsPath } from "./dashboard-bookings";

interface DashboardVisitDocumentsProps {
  bookingId: string;
  bookingStatus: string;
  documents: PatientDocument[] | undefined;
  loading: boolean;
}

export default function DashboardVisitDocuments({
  bookingId,
  bookingStatus,
  documents,
  loading,
}: DashboardVisitDocumentsProps) {
  const { text } = usePatientTranslation();

  return (
    <section
      className="patient-home-section"
      aria-label={text("Documents for your next visit")}
    >
      <h3>{text("Documents")}</h3>
      {loading ? (
        <p role="status">{text("Loading documents…")}</p>
      ) : !documents ? (
        <p className="patient-secondary">
          {text("Document updates unavailable. Open visit details to retry.")}
        </p>
      ) : documents.length === 0 ? (
        <p className="patient-secondary">
          {text("No documents uploaded for this visit.")}
        </p>
      ) : (
        <ul className="patient-home-list">
          {documents.map((document) => {
            const correction = document.status === "CORRECTION_REQUIRED";
            return (
              <li className="patient-home-document" key={document.id}>
                <img
                  src={correction ? correctionIcon : documentIcon}
                  width="22"
                  height="22"
                  alt=""
                />
                <div>
                  <h4>
                    {document.docType === "ID"
                      ? text("Identity document")
                      : document.docType === "REFERRAL"
                        ? text("Referral")
                        : document.docType}
                  </h4>
                  <p className="patient-secondary">
                    <bdi>{document.fileName}</bdi>
                  </p>
                  <p>{patientStatus(document.status)}</p>
                </div>
                {correction &&
                bookingStatus === "IN_REVIEW" &&
                !document.deleting ? (
                  <Link to={appointmentDetailsPath(bookingId)}>
                    {text("Replace")}
                  </Link>
                ) : (
                  <PatientDocumentLink
                    bookingId={bookingId}
                    documentId={document.id}
                    fileName={document.fileName}
                  />
                )}
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}
