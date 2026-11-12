import type { PatientBooking, PatientDocument } from "./types";
import { SButton } from "../../components/ui/SButton";
import documentIcon from "../../assets/patient/document.svg";
import PatientDocumentLink from "./PatientDocumentLink";
import { getDocumentFileFormat } from "./document-presentation";

interface DocumentFileCardProps {
  booking: PatientBooking;
  document: PatientDocument;
  resourceNames: Record<string, string>;
  locale: string;
  onOpenBooking: (id: string) => void;
}
export default function DocumentFileCard({
  booking,
  document,
  resourceNames,
  locale,
  onOpenBooking,
}: DocumentFileCardProps) {
  return (
    <li className="patient-file-card">
      <div className="patient-file-overview">
        <div className="patient-file-format">
          <img src={documentIcon} width="24" height="24" alt="" />
          <small>{getDocumentFileFormat(document.mimeType)}</small>
        </div>
        <div>
          <h3>{document.fileName}</h3>
          <p className="patient-secondary">
            {document.docType === "ID"
              ? "Identity document"
              : document.docType === "REFERRAL"
                ? "Referral"
                : document.docType}
          </p>
        </div>
        <div>
          <h3>
            {resourceNames[booking.resourceId] ||
              (booking.type === "consultation"
                ? "Doctor consultation"
                : "Medical machine appointment")}
          </h3>
          <p className="patient-secondary">Request …{booking.id.slice(-8)}</p>
        </div>
        <div>
          <p>
            {document.status
              .replace(/_/g, " ")
              .toLowerCase()
              .replace(/^./, (letter) => letter.toUpperCase())}
          </p>
          <p className="patient-secondary">
            {document.createdAt
              ? new Intl.DateTimeFormat(locale, {
                  dateStyle: "medium",
                }).format(new Date(document.createdAt))
              : "Upload date unavailable"}
          </p>
        </div>
      </div>
      {document.correctionReason && (
        <p>Reception’s correction request: {document.correctionReason}</p>
      )}
      <div className="patient-file-actions">
        <PatientDocumentLink
          bookingId={booking.id}
          documentId={document.id}
          fileName={document.fileName}
        />
        <SButton
          className="patient-button"
          variant="secondary"
          onClick={() => onOpenBooking(booking.id)}
        >
          Open related appointment
        </SButton>
      </div>
    </li>
  );
}
