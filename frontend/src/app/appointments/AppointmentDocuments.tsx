import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { SButton } from "../../components/ui/SButton";
import documentIcon from "../../assets/patient/document.svg";

import type { PatientDocument } from "./types";
import PatientDocumentLink from "./PatientDocumentLink";
import DocumentReplacement from "./DocumentReplacement";

interface AppointmentDocumentsProps {
  bookingId: string;
  bookingStatus?: string;
}

export default function AppointmentDocuments({
  bookingId,
  bookingStatus,
}: AppointmentDocumentsProps) {
  const request = useAuthenticatedRequest();
  const [documents, setDocuments] = useState<PatientDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);
    setDocuments([]);
    void request<PatientDocument[]>(`/booking/${bookingId}/documents`, {
      signal: controller.signal,
    })
      .then((result) => {
        if (active) setDocuments(result);
      })
      .catch((cause) => {
        if (active)
          setError(
            cause instanceof Error
              ? cause.message
              : "Could not load documents.",
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [bookingId, request, reload]);

  return (
    <section
      className="patient-documents"
      aria-label="Documents for this visit"
    >
      <h3>Documents for this visit</h3>
      <p className="patient-secondary">
        These files are available to view or download.
      </p>
      {loading ? (
        <p role="status">Loading documents…</p>
      ) : (
        <>
          {error && (
            <div role="alert">
              <p>{error}</p>
              <SButton
                className="patient-button"
                variant="secondary"
                onClick={() => setReload((value) => value + 1)}
              >
                Retry documents
              </SButton>
            </div>
          )}
          {!error && documents.length === 0 && (
            <p>No documents uploaded for this visit.</p>
          )}
          {documents.map((doc) => (
            <div className="patient-info-box" key={doc.id}>
              <div className="patient-document-label">
                <img src={documentIcon} alt="" width="24" height="24" />
                <div>
                  <h4>
                    {doc.docType === "ID"
                      ? "Identity document"
                      : doc.docType === "REFERRAL"
                        ? "Referral"
                        : doc.docType}
                  </h4>
                  <p>{doc.fileName}</p>
                  <p className="patient-secondary">
                    {doc.status.replace(/_/g, " ").toLowerCase()}
                  </p>
                </div>
              </div>
              {doc.correctionReason && (
                <p>Reception’s correction request: {doc.correctionReason}</p>
              )}
              <PatientDocumentLink
                bookingId={bookingId}
                documentId={doc.id}
                fileName={doc.fileName}
              />
              {bookingStatus === "IN_REVIEW" &&
                doc.status === "CORRECTION_REQUIRED" &&
                !doc.deleting && (
                  <DocumentReplacement
                    bookingId={bookingId}
                    document={doc}
                    onReplaced={(updated) =>
                      setDocuments((current) =>
                        current.map((item) =>
                          item.id === updated.id ? updated : item,
                        ),
                      )
                    }
                    onRefresh={() => setReload((value) => value + 1)}
                  />
                )}
            </div>
          ))}
        </>
      )}
    </section>
  );
}
