import { FormField } from "../../components/ui/FormField";
import { SButton } from "../../components/ui/SButton";
import PatientDocumentLink from "../appointments/PatientDocumentLink";
import documentIcon from "../../assets/booking/document.svg";
import { getDocumentLabel } from "./booking-labels";
import { MAX_BOOKING_REASON_LENGTH } from "./booking-validation";
import type { BookingWorkspaceState } from "./useBookingWorkspace";

interface BookingDraftFormProps {
  workspace: BookingWorkspaceState;
}

export default function BookingDraftForm({ workspace }: BookingDraftFormProps) {
  const ownHold = workspace.active && Boolean(workspace.token);
  if (!workspace.booking) return null;
  return (
    <>
      <FormField
        label="Reason for your appointment (optional)"
        htmlFor="booking-reason"
        hint="Up to 1000 characters. Save your information before leaving."
      >
        <textarea
          id="booking-reason"
          className="booking-reason"
          rows={3}
          maxLength={MAX_BOOKING_REASON_LENGTH}
          value={workspace.reason}
          disabled={Boolean(workspace.busy)}
          onChange={(event) => workspace.setReason(event.target.value)}
        />
      </FormField>
      <SButton
        className="patient-button"
        variant="secondary"
        disabled={Boolean(workspace.busy)}
        onClick={() => void workspace.save()}
      >
        Save information
      </SButton>
      <h2>Documents for your visit</h2>
      {workspace.required?.map((docType) => (
        <div className="booking-document-card" key={docType}>
          <div className="booking-document-heading">
            <img src={documentIcon} alt="" />
            <div>
              <h3>{getDocumentLabel(docType)}</h3>
              <p className="booking-small patient-secondary">Required</p>
            </div>
          </div>
          {workspace.documents
            .filter((doc) => doc.docType === docType)
            .map((doc) => (
              <div className="booking-uploaded-file" key={doc.id}>
                <p>{doc.fileName}</p>
                <p className="booking-small">
                  {doc.deleting
                    ? "Removal pending"
                    : doc.status.toLowerCase().replace(/_/g, " ")}
                </p>
                <PatientDocumentLink
                  bookingId={workspace.booking!.id}
                  documentId={doc.id}
                  fileName={doc.fileName}
                />
                <SButton
                  className="patient-button"
                  variant="ghost"
                  disabled={Boolean(workspace.busy) || !ownHold}
                  onClick={() => {
                    if (
                      window.confirm(`Remove ${doc.fileName} from this draft?`)
                    )
                      void workspace.remove(doc.id);
                  }}
                >
                  {doc.deleting ? "Retry removing file" : "Remove file"}
                </SButton>
              </div>
            ))}
          {!workspace.documents.some((doc) => doc.docType === docType) && (
            <p className="patient-secondary">No file added yet.</p>
          )}
          <FormField
            label={`Upload ${getDocumentLabel(docType)}`}
            htmlFor={`upload-${docType}`}
          >
            <input
              id={`upload-${docType}`}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.docx"
              disabled={!ownHold || Boolean(workspace.busy)}
              onChange={(event) => {
                const file = event.target.files?.[0];
                event.target.value = "";
                if (file) void workspace.upload(docType, file);
              }}
            />
          </FormField>
        </div>
      ))}
      <p className="booking-small patient-secondary">
        PDF, JPEG, PNG or DOCX. 10 MiB maximum per file.
      </p>
    </>
  );
}
