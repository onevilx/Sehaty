import { useId, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { SButton } from "../../components/ui/SButton";
import { validateUpload } from "../booking/booking-validation";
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
  const request = useAuthenticatedRequest();
  const inputId = useId();
  const busy = useRef(false);
  const [file, setFile] = useState<File | null>(null);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const hasVersion =
    Number.isInteger(document.reviewVersion) &&
    document.reviewVersion! >= 0 &&
    document.reviewVersion! <= 2147483646;

  async function replace() {
    if (busy.current || !file || !hasVersion) return;
    setError(null);
    try {
      validateUpload(file);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Choose a valid file.");
      return;
    }
    busy.current = true;
    setPending(true);
    try {
      const body = new FormData();
      body.append("file", file);
      body.append("expectedVersion", String(document.reviewVersion));
      const updated = await request<PatientDocument>(
        `/booking/${encodeURIComponent(bookingId)}/documents/${encodeURIComponent(document.id)}/replacement`,
        { method: "PUT", body },
      );
      // Keep the existing document visible until replacement has succeeded.
      onReplaced(updated);
      onRefresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Could not replace the document.",
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <div className="patient-document-replacement">
      <p>
        The replacement will be sent to reception for review. No new booking
        submission is needed.
      </p>
      {!hasVersion ? (
        <p role="alert">
          Document version unavailable. Refresh documents before replacing this
          file.
        </p>
      ) : (
        <>
          <label htmlFor={inputId}>Replacement for {document.fileName}</label>
          <input
            id={inputId}
            type="file"
            accept=".pdf,.jpg,.jpeg,.png,.docx"
            disabled={pending}
            onChange={(event) => {
              setFile(event.target.files?.[0] ?? null);
              setError(null);
            }}
          />
          <p className="patient-secondary">
            PDF, JPEG, PNG or DOCX; maximum 10 MiB.
          </p>
          <SButton
            className="patient-button"
            disabled={!file}
            loading={pending}
            onClick={() => void replace()}
          >
            {pending ? "Sending replacement…" : "Send replacement"}
          </SButton>
        </>
      )}
      {error && (
        <p role="alert">
          {error} Refresh documents before retrying if the request outcome is
          uncertain.
        </p>
      )}
      <SButton
        className="patient-button"
        variant="secondary"
        disabled={pending}
        onClick={onRefresh}
      >
        Refresh documents
      </SButton>
    </div>
  );
}
