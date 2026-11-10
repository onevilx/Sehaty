import { ArrowLeft } from "lucide-react";
import { VisitDocument } from "./VisitDocument";
import { useEffect, useRef, useState } from "react";
import { Link, useNavigate, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useLoad } from "./useLoad";
import type { VisitView } from "./types";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { DocumentList } from "./DocumentList";
import { VisitDetails } from "./VisitDetails";
import { BookingReason } from "./BookingReason";

export default function ConsultationPage() {
  const { bookingId = "" } = useParams();
  const { t } = useTranslation();
  const { data, loading, error, reload } = useLoad<VisitView>(
    `/doctor/consultations/${encodeURIComponent(bookingId)}`,
  );
  const request = useAuthenticatedRequest();
  const navigate = useNavigate();
  const [note, setNote] = useState("");
  const [instructions, setInstructions] = useState("");
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<"saved" | "error" | null>(null);
  const initialized = useRef("");
  useEffect(() => {
    if (data && (initialized.current !== bookingId || !dirty)) {
      setNote(data.consultation?.note || "");
      setInstructions(data.consultation?.instructions || "");
      initialized.current = bookingId;
    }
  }, [data, bookingId, dirty]);
  const save = async (complete: boolean) => {
    if (!data?.canEdit) return;
    setBusy(true);
    setFeedback(null);
    try {
      await request(`/doctor/consultations/${encodeURIComponent(bookingId)}`, {
        method: "PUT",
        body: JSON.stringify({ note, instructions }),
      });
      if (complete) {
        if (!data.queueEntry) throw new Error("No active queue entry");
        await request(
          `/queue/${encodeURIComponent(data.queueEntry.id)}/complete`,
          { method: "POST" },
        );
        navigate("/doctor");
      } else {
        await reload();
        setDirty(false);
        setFeedback("saved");
      }
    } catch {
      setFeedback("error");
      await reload();
    } finally {
      setBusy(false);
    }
  };
  if (loading && !data)
    return <InlineState type="loading" title={t("common.loading")} />;
  if (error || !data)
    return (
      <InlineState
        type="error"
        title={t("common.error")}
        message={t("common.requestFailed")}
        action={{ label: t("common.retry"), onClick: () => void reload() }}
      />
    );
  return (
    <section className="doctor-page consultation-studio">
      <header className="doctor-page-heading">
        <h1>{t("doctor.consultation")}</h1>
        <p>{t("shell.summaryHelp")}</p>
      </header>
      <div className="consultation-context workspace-card">
        <div>
          <small>{t("doctor.patient")}</small>
          <h2>{data.patient?.fullName}</h2>
        </div>
        <VisitDetails
          clinic={data.clinic}
          scheduledAt={data.scheduledAt}
          scheduledLocal={data.scheduledLocal}
        />
        <div>
          <small>{t("doctor.role")}</small>
          <strong>{data.doctor?.fullName || data.resource.name}</strong>
        </div>
        <StatusBadge status={data.queueEntry?.status || data.booking.status} />
      </div>
      <form
        className="consultation-form"
        onSubmit={(event) => {
          event.preventDefault();
          void save(false);
        }}
      >
        <div className="consultation-columns">
          <section className="consultation-panel">
            <header>
              <h2>{t("doctor.consultation")}</h2>
              <p>{t("doctor.sharedNoteHelp")}</p>
            </header>
            <div className="consultation-panel-body workspace-form">
              <BookingReason reason={data.booking.reason} />
              <DocumentList bookingId={bookingId} documents={data.documents} />
              <label>
                {t("doctor.note")}
                <textarea
                  rows={8}
                  maxLength={10000}
                  value={note}
                  readOnly={!data.canEdit}
                  disabled={busy}
                  onChange={(event) => {
                    setNote(event.target.value);
                    setDirty(true);
                    setFeedback(null);
                  }}
                />
              </label>
              <label>
                {t("doctor.instructions")}
                <textarea
                  rows={5}
                  maxLength={10000}
                  value={instructions}
                  readOnly={!data.canEdit}
                  disabled={busy}
                  onChange={(event) => {
                    setInstructions(event.target.value);
                    setDirty(true);
                    setFeedback(null);
                  }}
                />
              </label>
              {!data.canEdit && <p>{t("doctor.readOnly")}</p>}
            </div>
          </section>
          <section className="consultation-panel consultation-preview">
            <header>
              <h2>{t("doctor.summary")}</h2>
              <p>{t("shell.summaryHelp")}</p>
            </header>
            <div className="consultation-panel-body">
              {dirty && (
                <p className="consultation-preview-badge">
                  {t("shell.preview")}
                </p>
              )}
              <VisitDocument
                clinic={data.clinic}
                scheduledAt={data.scheduledAt}
                scheduledLocal={data.scheduledLocal}
                doctor={data.doctor?.fullName}
                patient={data.patient?.fullName}
                note={note}
                instructions={instructions}
                preview
              />
            </div>
          </section>
        </div>
        <footer className="consultation-actions">
          <Link className="workspace-back-link" to="/doctor">
            <ArrowLeft size={16} aria-hidden="true" />
            {t("doctor.back")}
          </Link>
          {feedback && (
            <p role="status">
              {t(feedback === "saved" ? "doctor.saved" : "common.actionFailed")}
            </p>
          )}
          <div className="workspace-actions">
            <SButton
              type="submit"
              variant="secondary"
              loading={busy}
              disabled={!data.canEdit}
            >
              {t("common.save")}
            </SButton>
            <SButton
              type="button"
              disabled={busy || !data.canEdit || !data.queueEntry}
              onClick={() => void save(true)}
            >
              {t("doctor.complete")}
            </SButton>
          </div>
        </footer>
      </form>
    </section>
  );
}
