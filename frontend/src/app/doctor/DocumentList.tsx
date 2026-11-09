import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Document } from "./types";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { SButton } from "../../components/ui/SButton";

function DocumentPreview({
  bookingId,
  document,
}: {
  bookingId: string;
  document: Document;
}) {
  const { t } = useTranslation();
  const request = useAuthenticatedRequest();
  const [busy, setBusy] = useState(false);
  const [failed, setFailed] = useState(false);
  const preview = async () => {
    // Open during the user gesture; the authorized URL is resolved afterwards.
    const tab = window.open("about:blank", "_blank");
    if (tab) tab.opener = null;
    setBusy(true);
    setFailed(false);
    try {
      const result = await request<{ url: string }>(
        `/booking/${encodeURIComponent(bookingId)}/staff/documents/${encodeURIComponent(document.id)}`,
      );
      const url = new URL(result.url, window.location.origin);
      if (!["http:", "https:"].includes(url.protocol) || !tab)
        throw new Error("Preview unavailable");
      tab.location.replace(url.href);
    } catch {
      tab?.close();
      setFailed(true);
    } finally {
      setBusy(false);
    }
  };
  return (
    <li>
      <span>{document.fileName}</span>
      <StatusBadge status={document.status} />
      <SButton
        type="button"
        variant="secondary"
        disabled={busy}
        onClick={() => void preview()}
      >
        {t(busy ? "common.loading" : "doctor.previewDocument")}
      </SButton>
      {failed && <span role="alert">{t("common.requestFailed")}</span>}
    </li>
  );
}

export function DocumentList({
  bookingId,
  documents,
}: {
  bookingId: string;
  documents: Document[];
}) {
  const { t } = useTranslation();
  return (
    <section>
      <h2>{t("doctor.documents")}</h2>
      {!documents.length ? (
        <p>{t("doctor.noDocuments")}</p>
      ) : (
        <ul className="workspace-list">
          {documents.map((document) => (
            <DocumentPreview
              key={`${bookingId}:${document.id}`}
              bookingId={bookingId}
              document={document}
            />
          ))}
        </ul>
      )}
    </section>
  );
}
