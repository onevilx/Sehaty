import { usePatientTranslation, patientStatus } from "../../i18n/patient";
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
  const { text } = usePatientTranslation();

  return (
    <li className="patient-file-card">
      <div className="patient-file-overview">
        <div className="patient-file-format">
          <img src={documentIcon} width="24" height="24" alt="" />
          <small>{getDocumentFileFormat(document.mimeType)}</small>
        </div>
        <div>
          <h3>
            <bdi>{document.fileName}</bdi>
          </h3>
          <p className="patient-secondary">
            {document.docType === "ID"
              ? text("Identity document")
              : document.docType === "REFERRAL"
                ? text("Referral")
                : document.docType}
          </p>
        </div>
        <div>
          <h3>
            {resourceNames[booking.resourceId] ||
              (booking.type === "consultation"
                ? text("Doctor consultation")
                : text("Medical machine appointment"))}
          </h3>
          <p className="patient-secondary">
            {text("Request …")}
            <bdi>{booking.id.slice(-8)}</bdi>
          </p>
        </div>
        <div>
          <p>{patientStatus(document.status)}</p>
          <p className="patient-secondary">
            {document.createdAt
              ? new Intl.DateTimeFormat(locale, {
                  dateStyle: "medium",
                }).format(new Date(document.createdAt))
              : text("Upload date unavailable")}
          </p>
        </div>
      </div>
      {document.correctionReason && (
        <p>
          {text("Reception’s correction request:")}{" "}
          <bdi>{document.correctionReason}</bdi>
        </p>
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
          {text("Open related appointment")}
        </SButton>
      </div>
    </li>
  );
}
