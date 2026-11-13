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
  return (
    <section
      className="patient-home-section"
      aria-label="Documents for your next visit"
    >
      <h3>Documents</h3>
      {loading ? (
        <p role="status">Loading documents…</p>
      ) : !documents ? (
        <p className="patient-secondary">
          Document updates unavailable. Open visit details to retry.
        </p>
      ) : documents.length === 0 ? (
        <p className="patient-secondary">
          No documents uploaded for this visit.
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
                      ? "Identity document"
                      : document.docType === "REFERRAL"
                        ? "Referral"
                        : document.docType}
                  </h4>
                  <p className="patient-secondary">{document.fileName}</p>
                  <p>{document.status.toLowerCase().replace(/_/g, " ")}</p>
                </div>
                {correction &&
                bookingStatus === "IN_REVIEW" &&
                !document.deleting ? (
                  <Link to={appointmentDetailsPath(bookingId)}>Replace</Link>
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
