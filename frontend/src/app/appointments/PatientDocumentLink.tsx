import { usePatientTranslation, patientMessage } from "../../i18n/patient";
import { useEffect, useRef, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { SButton } from "../../components/ui/SButton";

/** Keep private signed URLs in this component's memory, never in browser storage. */
interface PatientDocumentLinkProps {
  bookingId: string;
  documentId: string;
  fileName?: string;
}

export default function PatientDocumentLink({
  bookingId,
  documentId,
  fileName,
}: PatientDocumentLinkProps) {
  const { text } = usePatientTranslation();

  const request = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const canRead = hasPermission("read", "document");
  const [link, setLink] = useState<{ url: string; expiresAt: number } | null>(
    null,
  );
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const lifetime = useRef<AbortController | null>(null);
  const [downloading, setDownloading] = useState(false);

  useEffect(() => {
    const controller = new AbortController();
    lifetime.current = controller;
    setLink(null);
    setError(null);
    setBusy(false);
    setDownloading(false);
    return () => controller.abort();
  }, [bookingId, documentId, request, canRead]);

  useEffect(() => {
    if (!link) return;
    const timeout = window.setTimeout(
      () => setLink(null),
      Math.max(0, link.expiresAt - Date.now()),
    );
    return () => window.clearTimeout(timeout);
  }, [link]);

  async function signedLink(controller: AbortController) {
    const signed = await request<{ url: string; expiresInSeconds: number }>(
      `/booking/${encodeURIComponent(bookingId)}/documents/${encodeURIComponent(documentId)}`,
      { signal: controller.signal },
    );
    const url = new URL(signed.url);
    if (
      !["http:", "https:"].includes(url.protocol) ||
      !Number.isFinite(signed.expiresInSeconds) ||
      signed.expiresInSeconds <= 0
    ) {
      throw new Error("The document link is invalid. Please try again.");
    }
    return {
      url: url.href,
      expiresAt: Date.now() + signed.expiresInSeconds * 1000,
    };
  }

  async function prepareLink() {
    if (!canRead) return;
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted || busy || downloading) return;
    setBusy(true);
    setError(null);
    setLink(null);
    try {
      const signed = await signedLink(controller);
      if (!controller.signal.aborted) setLink(signed);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : text("Could not open document."),
        );
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function download() {
    if (!canRead) return;
    const controller = lifetime.current;
    if (!controller || controller.signal.aborted || busy || downloading) return;
    setDownloading(true);
    setError(null);
    try {
      const signed = await signedLink(controller);
      // Fetch storage bytes without sending the application's JWT or cookies.
      const response = await fetch(signed.url, {
        signal: controller.signal,
        credentials: "omit",
        referrerPolicy: "no-referrer",
      });
      if (!response.ok) throw new Error("Download failed. Please try again.");
      const blob = await response.blob();
      if (controller.signal.aborted) return;
      const objectUrl = URL.createObjectURL(blob);
      const anchor = document.createElement("a");
      anchor.href = objectUrl;
      anchor.download = fileName || "document";
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      window.setTimeout(() => URL.revokeObjectURL(objectUrl), 1000);
    } catch (cause) {
      if (!controller.signal.aborted)
        setError(
          cause instanceof Error
            ? cause.message
            : text("Download failed. Please try again."),
        );
    } finally {
      if (!controller.signal.aborted) setDownloading(false);
    }
  }

  return (
    <div className="patient-private-link">
      <div className="patient-file-actions">
        {link && canRead ? (
          <a
            className="patient-document-link"
            href={link.url}
            target="_blank"
            rel="noopener noreferrer"
            referrerPolicy="no-referrer"
          >
            {text("Open document securely ↗")}
          </a>
        ) : (
          <SButton
            className="patient-button"
            variant="secondary"
            loading={busy}
            disabled={downloading || !canRead}
            onClick={() => void prepareLink()}
          >
            {busy ? text("Preparing preview…") : text("View document")}
          </SButton>
        )}
        <SButton
          className="patient-button"
          variant="secondary"
          loading={downloading}
          disabled={busy || !canRead}
          onClick={() => void download()}
        >
          {text("Download")}
        </SButton>
      </div>
      {error && <p role="alert">{patientMessage(error)}</p>}
    </div>
  );
}
