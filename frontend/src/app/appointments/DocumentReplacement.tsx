import { usePatientTranslation, patientMessage } from "../../i18n/patient";
import { useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { FileUpload, type UploadProgress } from "../../components/ui/FileUpload";
import { SButton } from "../../components/ui/SButton";
import { DOCUMENT_FILE_ACCEPT, validateUpload } from "../booking/booking-validation";
import type { PatientDocument } from "./types";

interface DocumentReplacementProps {
  bookingId: string;
  document: PatientDocument;
  onReplaced: (document: PatientDocument) => void;
  onRefresh: () => void;
}

/** Only mounted for a requested correction; the backend rechecks eligibility. */
export default function DocumentReplacement({
  bookingId,
  document,
  onReplaced,
  onRefresh,
}: DocumentReplacementProps) {
  const { text } = usePatientTranslation();

  const request = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const canReplace = hasPermission("create", "document");
  const [pending, setPending] = useState(false);
  const hasVersion =
    Number.isInteger(document.reviewVersion) &&
    document.reviewVersion! >= 0 &&
    document.reviewVersion! <= 2147483646;

  async function replace(file: File, onUploadProgress: UploadProgress) {
    setPending(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("expectedVersion", String(document.reviewVersion));
      const updated = await request<PatientDocument>(
        `/booking/${encodeURIComponent(bookingId)}/documents/${encodeURIComponent(document.id)}/replacement`,
        { method: "PUT", body, onUploadProgress },
      );
      // Keep the existing document visible until replacement has succeeded.
      onReplaced(updated);
      onRefresh();
    } finally {
      setPending(false);
    }
  }

  return (
    <div className="patient-document-replacement">
      <p>
        {text(
          "The replacement will be sent to reception for review. No new booking submission is needed.",
        )}
      </p>
      {!hasVersion ? (
        <p role="alert">
          {text(
            "Document version unavailable. Refresh documents before replacing this file.",
          )}
        </p>
      ) : (
        <FileUpload
          label={text("Replacement for {{fileName}}", { fileName: document.fileName })}
          accept={DOCUMENT_FILE_ACCEPT}
          requirements={text("PDF, JPEG, PNG or DOCX. 10 MiB maximum per file.")}
          submitLabel={text("Send replacement")}
          failureHint={text("Refresh documents before retrying if the request outcome is uncertain.")}
          disabled={!canReplace}
          validate={validateUpload}
          formatError={(error) => patientMessage(error instanceof Error ? error.message : text("Could not replace the document."))}
          onUpload={replace}
        />
      )}
      <SButton
        className="patient-button"
        variant="secondary"
        disabled={pending}
        onClick={onRefresh}
      >
        {text("Refresh documents")}
      </SButton>
    </div>
  );
}
