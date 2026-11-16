import { usePatientTranslation } from "../../i18n/patient";
import { Link } from "react-router";
import { SButton } from "../../components/ui/SButton";
import type { BookingDocumentGroup } from "../appointments/types";
import { appointmentDetailsPath } from "./dashboard-bookings";

interface DashboardDocumentsProps {
  results: BookingDocumentGroup[];
  loading: boolean;
  failedCount: number;
  onRetry: () => void;
}

/** Correction alerts come from reception's actual document status, not a demo. */
export default function DashboardDocuments({
  results,
  loading,
  failedCount,
  onRetry,
}: DashboardDocumentsProps) {
  const { text } = usePatientTranslation();

  const corrections = results.flatMap(({ booking, documents }) =>
    documents
      .filter(
        (document) =>
          !document.deleting && document.status === "CORRECTION_REQUIRED",
      )
      .map((document) => ({ booking, document })),
  );

  return (
    <section
      aria-label={text("Document alerts")}
      className="patient-home-document-alerts"
    >
      {loading && <p role="status">{text("Checking document updates…")}</p>}
      {failedCount > 0 && (
        <div role="alert" className="patient-home-attention">
          <p>
            {text(
              "Some document updates could not be checked. Your appointments remain available.",
            )}
          </p>
          <SButton variant="secondary" onClick={onRetry}>
            {text("Retry document updates")}
          </SButton>
        </div>
      )}
      {corrections.map(({ booking, document }) => (
        <div
          className="patient-home-attention"
          key={`${booking.id}:${document.id}`}
        >
          <div>
            <h2>
              {document.docType === "ID"
                ? text("Your identity document needs updating.")
                : text("A document needs updating.")}
            </h2>
            <p>
              {document.correctionReason ||
                text(
                  "Reception requested a replacement. Open your appointment to review the details.",
                )}
            </p>
            <p className="patient-secondary">
              <bdi>{document.fileName}</bdi>
            </p>
          </div>
          <Link
            className="patient-home-primary"
            to={appointmentDetailsPath(booking.id)}
          >
            {text("Replace document")}
          </Link>
        </div>
      ))}
    </section>
  );
}
