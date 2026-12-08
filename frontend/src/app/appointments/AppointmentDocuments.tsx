import { EmptyState } from "../../components/ui/EmptyState";
import { getDocumentLabel } from "../booking/booking-labels";
import {
  usePatientTranslation,
  patientMessage,
  patientStatus,
} from "../../i18n/patient";
import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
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
  const { text } = usePatientTranslation();

  const request = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const canRead = hasPermission("read", "document");
  const [documents, setDocuments] = useState<PatientDocument[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    if (!canRead) {
      setDocuments([]);
      setLoading(false);
      setError("You do not have the required permissions");
      return;
    }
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
              : text("Could not load documents."),
          );
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
      controller.abort();
    };
  }, [bookingId, request, reload, canRead]);

  if (!canRead) return null;

  return (
    <section
      className="patient-documents"
      aria-label={text("Documents for this visit")}
    >
      <h3>{text("Documents for this visit")}</h3>
      <p className="patient-secondary">
        {text("These files are available to view or download.")}
      </p>
      {loading ? (
        <p role="status">{text("Loading documents…")}</p>
      ) : (
        <>
          {error && (
            <div role="alert">
              <p>{patientMessage(error)}</p>
              <SButton
                className="patient-button"
                variant="secondary"
                onClick={() => setReload((value) => value + 1)}
              >
                {text("Retry documents")}
              </SButton>
            </div>
          )}
          {!error && documents.length === 0 && (
            <EmptyState density="compact" title={text("No documents uploaded for this visit.")} />
          )}
          {documents.map((doc) => (
            <div className="patient-info-box" key={doc.id}>
              <div className="patient-document-label">
                <img src={documentIcon} alt="" width="24" height="24" />
                <div>
                  <h4>{getDocumentLabel(doc.docType)}</h4>
                  <p>
                    <bdi>{doc.fileName}</bdi>
                  </p>
                  <p className="patient-secondary">
                    {patientStatus(doc.status)}
                  </p>
                </div>
              </div>
              {doc.correctionReason && (
                <p>
                  {text("Reception’s correction request:")}{" "}
                  <bdi>{doc.correctionReason}</bdi>
                </p>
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

