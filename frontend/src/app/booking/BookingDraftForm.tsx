import { usePatientTranslation, patientStatus } from "../../i18n/patient";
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
  const { text } = usePatientTranslation();

  const ownHold = workspace.active && Boolean(workspace.token);
  if (!workspace.booking) return null;
  return (
    <>
      <FormField
        label={text("Reason for your appointment (optional)")}
        htmlFor="booking-reason"
        hint={text(
          "Up to 1000 characters. Save your information before leaving.",
        )}
      >
        <textarea
          id="booking-reason"
          className="booking-reason"
          rows={3}
          maxLength={MAX_BOOKING_REASON_LENGTH}
          value={workspace.reason}
          disabled={Boolean(workspace.busy) || !workspace.canEdit}
          onChange={(event) => workspace.setReason(event.target.value)}
        />
      </FormField>
      <SButton
        className="patient-button"
        variant="secondary"
        disabled={Boolean(workspace.busy) || !workspace.canEdit}
        onClick={() => void workspace.save()}
      >
        {text("Save information")}
      </SButton>
      <h2>{text("Documents for your visit")}</h2>
      {workspace.required?.map((docType) => (
        <div className="booking-document-card" key={docType}>
          <div className="booking-document-heading">
            <img src={documentIcon} alt="" />
            <div>
              <h3>{getDocumentLabel(docType)}</h3>
              <p className="booking-small patient-secondary">
                {text("Required")}
              </p>
            </div>
          </div>
          {workspace.documents
            .filter((doc) => doc.docType === docType)
            .map((doc) => (
              <div className="booking-uploaded-file" key={doc.id}>
                <p>
                  <bdi>{doc.fileName}</bdi>
                </p>
                <p className="booking-small">
                  {doc.deleting
                    ? text("Removal pending")
                    : patientStatus(doc.status)}
                </p>
                <PatientDocumentLink
                  bookingId={workspace.booking!.id}
                  documentId={doc.id}
                  fileName={doc.fileName}
                />
                <SButton
                  className="patient-button"
                  variant="ghost"
                  disabled={
                    Boolean(workspace.busy) || !ownHold || !workspace.canRemove
                  }
                  onClick={() => {
                    if (
                      window.confirm(
                        text("Remove {{fileName}} from this draft?", {
                          fileName: doc.fileName,
                        }),
                      )
                    )
                      void workspace.remove(doc.id);
                  }}
                >
                  {doc.deleting
                    ? text("Retry removing file")
                    : text("Remove file")}
                </SButton>
              </div>
            ))}
          {!workspace.documents.some((doc) => doc.docType === docType) && (
            <p className="patient-secondary">{text("No file added yet.")}</p>
          )}
          <FormField
            label={text("Upload {{docType}}", {
              docType: getDocumentLabel(docType),
            })}
            htmlFor={`upload-${docType}`}
          >
            <input
              id={`upload-${docType}`}
              type="file"
              accept=".pdf,.jpg,.jpeg,.png,.docx"
              disabled={
                !ownHold || Boolean(workspace.busy) || !workspace.canUpload
              }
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
        {text("PDF, JPEG, PNG or DOCX. 10 MiB maximum per file.")}
      </p>
    </>
  );
}
