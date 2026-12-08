import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { useEffect, useRef, useState } from "react";
import { Link, useParams } from "react-router";
import { useTranslation } from "react-i18next";
import { useAuth } from "../../auth/AuthContext";
import { useLoad } from "./useLoad";
import { useBookingUpdates } from "../../hooks/useBookingUpdates";
import type { VisitView, Note, FinalizedReport } from "./types";
import { ApiError } from "../../api/api-client";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { InlineState } from "../../components/ui/InlineState";
import { SButton, SButtonLink } from "../../components/ui/SButton";
import { StatusBadge } from "../../components/ui/StatusBadge";
import { VisitDocument } from "./VisitDocument";
import { StudioDialog } from "./StudioDialog";
import "../../styles/studio.css";

export const privateFields = [
  "clinicalReason",
  "clinicalHistory",
  "clinicalExamination",
  "clinicalAssessment",
  "clinicalPlan",
] as const;
export const publicFields = ["note", "instructions", "nextSteps"] as const;
type Field = (typeof privateFields)[number] | (typeof publicFields)[number];
type Draft = Record<Field, string> & { sharedReason: string | null };
const emptyDraft: Draft = {
  clinicalReason: "",
  clinicalHistory: "",
  clinicalExamination: "",
  clinicalAssessment: "",
  clinicalPlan: "",
  note: "",
  instructions: "",
  nextSteps: "",
  sharedReason: null,
};

export default function ConsultationPage() {
  const { bookingId = "" } = useParams();
  const { hasPermission } = useAuth();
  const canWrite = hasPermission("update", "booking");
  const { t, i18n } = useTranslation();
  const { data, loading, error, reload } = useLoad<VisitView>(
    `/doctor/consultations/${encodeURIComponent(bookingId)}`,
  );
  const request = useAuthenticatedRequest();
  useBookingUpdates(reload, { bookingId });
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [dirty, setDirty] = useState(false);
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [edit, setEdit] = useState<Field | null>(null);
  const [editText, setEditText] = useState("");
  const [review, setReview] = useState(false);
  const [shareReason, setShareReason] = useState(false);
  const [completed, setCompleted] = useState(false);
  const [reloadConfirm, setReloadConfirm] = useState(false);
  const version = useRef(0);
  const initialized = useRef("");
  const sharedSection = useRef<HTMLElement>(null);
  useEffect(() => {
    if (data && (initialized.current !== bookingId || !dirty)) {
      const record = data.consultation;
      const fields = { ...emptyDraft };
      for (const key of [...privateFields, ...publicFields])
        fields[key] =
          record?.[key] ??
          (!record && key === "clinicalReason"
            ? data.booking.reason || ""
            : "");
      fields.sharedReason = record?.sharedReason ?? null;
      setDraft(fields);
      version.current = record?.version ?? 0;
      initialized.current = bookingId;
    }
  }, [data, bookingId]);
  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [dirty]);
  const change = (values: Partial<Draft>) => {
    setDraft((current) => ({ ...current, ...values }));
    setDirty(true);
    setFeedback(null);
  };
  const persist = async () => {
    if (!canWrite || !data?.canEdit || busy) return false;
    setBusy(true);
    setFeedback(null);
    try {
      const saved = await request<Note>(
        `/doctor/consultations/${encodeURIComponent(bookingId)}`,
        {
          method: "PUT",
          body: JSON.stringify({ ...draft, version: version.current }),
        },
      );
      version.current = saved.version ?? version.current + 1;
      setDirty(false);
      setFeedback("studio.saved");
      await reload();
      return true;
    } catch (error) {
      setFeedback(
        error instanceof ApiError && error.status === 409
          ? "studio.conflict"
          : "studio.saveFailed",
      );
      return false;
    } finally {
      setBusy(false);
    }
  };
  const openReview = async () => {
    if (!canWrite || busy) return;
    if (!draft.note.trim()) {
      setFeedback("studio.summaryRequired");
      sharedSection.current?.scrollIntoView({ block: "start" });
      return;
    }
    const ready =
      data?.canFinalize || (!dirty && data?.consultation) || (await persist());
    if (ready) setReview(true);
  };
  const finalize = async () => {
    if (!canWrite || busy) return;
    setBusy(true);
    setFeedback(null);
    try {
      await request<FinalizedReport>(
        `/doctor/consultations/${encodeURIComponent(bookingId)}/finalize`,
        { method: "POST", body: JSON.stringify({ version: version.current }) },
      );
      setDirty(false);
      setReview(false);
      setCompleted(true);
      await reload();
    } catch {
      setFeedback("studio.finalizeFailed");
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
  const field = (key: Field) => (
    <div className="studio-field" key={key}>
      <h3>{t(`studio.fields.${key}.label`)}</h3>
      <p>{t(`studio.fields.${key}.help`)}</p>
      <button
        type="button"
        className="studio-field-value"
        aria-label={`${t("studio.edit")} ${t(`studio.fields.${key}.label`)}`}
        disabled={busy || !canWrite || !data.canEdit}
        onClick={() => {
          setEditText(draft[key]);
          setEdit(key);
        }}
      >
        <span>{draft[key] || t("studio.emptyField")}</span>
        <b>{t(canWrite && data.canEdit ? "studio.edit" : "studio.readOnly")}</b>
      </button>
    </div>
  );
  const scheduled = data.scheduledLocal
    ? new Date(`${data.scheduledLocal}Z`).toLocaleString(i18n.language, {
        timeZone: "UTC",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
        hour: "2-digit",
        minute: "2-digit",
        hour12: false,
      })
    : "—";
  const document = (
    <VisitDocument
      clinic={data.clinic}
      scheduledAt={data.scheduledAt}
      scheduledLocal={data.scheduledLocal}
      doctor={data.doctor?.fullName}
      patient={data.patient?.fullName}
      bookingId={bookingId}
      note={draft.note}
      instructions={draft.instructions}
      nextSteps={draft.nextSteps}
      sharedReason={draft.sharedReason}
      preview
    />
  );
  return (
    <section className="studio-screen doctor-experience">
      <header className="studio-page-heading">
        <h1>{t("studio.title")}</h1>
        <p>{t("studio.subtitle")}</p>
      </header>
      <div className="studio-context">
        <div>
          <small>{t("doctor.patient")}</small>
          <strong>
            <IdentityLabel
              name={data.patient?.fullName}
              src={data.patient?.avatarUrl}
              size={28}
            >
              {data.patient?.fullName || "—"}
            </IdentityLabel>
          </strong>
        </div>
        <div>
          <small>{t("studio.scheduled")}</small>
          <span>
            {scheduled}
            {data.scheduledEndLocal
              ? `–${data.scheduledEndLocal.slice(11, 16)}`
              : ""}
          </span>
        </div>
        <div>
          <small title={bookingId}>{bookingId.slice(0, 8).toUpperCase()}</small>
          <span>
            <IdentityLabel
              name={data.doctor?.fullName || data.resource.name}
              src={data.doctor?.avatarUrl}
              size={28}
            >
              {data.doctor?.fullName || data.resource.name}
            </IdentityLabel>
          </span>
        </div>
        <StatusBadge status={data.queueEntry?.status || data.booking.status} />
      </div>
      <div className="studio-columns">
        <section className="studio-panel studio-notes">
          <header>
            <div>
              <h2>{t("studio.privateTitle")}</h2>
              <p>{t("studio.privateSubtitle")}</p>
            </div>
            <button
              className="studio-jump"
              type="button"
              onClick={() =>
                sharedSection.current?.scrollIntoView({ block: "start" })
              }
            >
              {t("studio.jump")}
            </button>
          </header>
          <div className="studio-scroll">
            <div className="studio-notice">
              <strong>{t("studio.privateNotice")}</strong>
              <p>{t("studio.privateHelp")}</p>
            </div>
            {privateFields.map(field)}
            <section
              className="studio-sharing"
              ref={sharedSection}
              tabIndex={-1}
            >
              <h2>{t("studio.sharingTitle")}</h2>
              <p>{t("studio.sharingHelp")}</p>
              <SButton
                variant="secondary"
                disabled={!canWrite || !data.canEdit || busy || !draft.clinicalReason.trim()}
                onClick={() => setShareReason(true)}
              >
                {t("studio.reviewReason")}
              </SButton>
              {draft.sharedReason !== null && (
                <SButton
                  variant="ghost"
                  disabled={!canWrite || !data.canEdit || busy}
                  onClick={() => change({ sharedReason: null })}
                >
                  {t("studio.removeReason")}
                </SButton>
              )}
            </section>
            {publicFields.map(field)}
          </div>
        </section>
        <section className="studio-panel studio-preview">
          <header>
            <div>
              <h2>{t("studio.previewTitle")}</h2>
              <p>{t("studio.previewHelp")}</p>
            </div>
          </header>
          <div className="studio-scroll">
            <span className="studio-preview-badge">
              {t(data.report ? "studio.finalized" : "studio.previewBadge")}
            </span>
            {document}
          </div>
        </section>
      </div>
      <footer className="studio-footer">
        <Link className="workspace-back-link" to="/doctor">
          ‹ {t("studio.backSchedule")}
        </Link>
        <p>{t(data.report ? "studio.finalizedHelp" : "studio.draftHelp")}</p>
        <div className="studio-feedback" role="status">
          {feedback && t(feedback)}
          {feedback === "studio.conflict" && (
            <SButton variant="ghost" onClick={() => setReloadConfirm(true)}>
              {t("studio.reloadSaved")}
            </SButton>
          )}
        </div>
        <div className="workspace-actions">
          <SButton
            variant="secondary"
            loading={busy}
            disabled={!canWrite || !data.canEdit}
            onClick={() => void persist()}
          >
            {t("studio.save")}
          </SButton>
          <SButton
            disabled={!canWrite || busy || (!data.canEdit && !data.canFinalize)}
            onClick={() => void openReview()}
          >
            {t(
              data.canFinalize
                ? "studio.retryFinalize"
                : "studio.reviewComplete",
            )}
          </SButton>
        </div>
      </footer>
      <StudioDialog
        open={edit !== null}
        onOpenChange={(open) => {
          if (!open) setEdit(null);
        }}
        title={edit ? t(`studio.fields.${edit}.label`) : ""}
      >
        <p>{edit && t(`studio.fields.${edit}.help`)}</p>
        <label className="studio-editor-label">
          {edit && t(`studio.fields.${edit}.label`)}
          <textarea
            autoFocus
            rows={7}
            maxLength={10000}
            value={editText}
            onChange={(event) => setEditText(event.target.value)}
          />
        </label>
        <div className="workspace-actions">
          <SButton
            onClick={() => {
              if (canWrite && edit) change({ [edit]: editText });
              setEdit(null);
            }}
          >
            {t("studio.apply")}
          </SButton>
          <SButton variant="secondary" onClick={() => setEditText("")}>
            {t("studio.clear")}
          </SButton>
          <SButton variant="secondary" onClick={() => setEdit(null)}>
            {t("common.cancel")}
          </SButton>
        </div>
      </StudioDialog>
      <StudioDialog
        open={shareReason}
        onOpenChange={setShareReason}
        title={t("studio.shareReasonTitle")}
      >
        <p>{t("studio.shareReasonHelp")}</p>
        <p className="studio-reviewed-reason">{draft.clinicalReason}</p>
        <div className="workspace-actions">
          <SButton variant="secondary" onClick={() => setShareReason(false)}>
            {t("common.cancel")}
          </SButton>
          <SButton
            onClick={() => {
              change({ sharedReason: draft.clinicalReason });
              setShareReason(false);
            }}
          >
            {t("studio.includeReason")}
          </SButton>
        </div>
      </StudioDialog>
      <StudioDialog
        open={review}
        onOpenChange={(open) => {
          if (!busy) setReview(open);
        }}
        title={t("studio.confirmTitle")}
        className="studio-review-dialog"
      >
        <p>{t("studio.confirmHelp")}</p>
        {document}
        {feedback === "studio.finalizeFailed" && (
          <p role="alert">{t(feedback)}</p>
        )}
        <div className="workspace-actions">
          <SButton
            variant="secondary"
            disabled={busy}
            onClick={() => setReview(false)}
          >
            {t("studio.backEditing")}
          </SButton>
          <SButton disabled={!canWrite} loading={busy} onClick={() => void finalize()}>
            {t("studio.finalizeComplete")}
          </SButton>
        </div>
      </StudioDialog>
      <StudioDialog
        open={reloadConfirm}
        onOpenChange={setReloadConfirm}
        title={t("studio.reloadSaved")}
      >
        <p>{t("studio.reloadConfirm")}</p>
        <div className="workspace-actions">
          <SButton variant="secondary" onClick={() => setReloadConfirm(false)}>
            {t("common.cancel")}
          </SButton>
          <SButton
            onClick={async () => {
              setDirty(false);
              initialized.current = "";
              await reload();
              setReloadConfirm(false);
              setFeedback(null);
            }}
          >
            {t("studio.reloadSaved")}
          </SButton>
        </div>
      </StudioDialog>
      <StudioDialog
        open={completed}
        onOpenChange={(open) => {
          if (!open) setCompleted(false);
        }}
        title={t("studio.completedTitle")}
      >
        <p>{t("studio.completedHelp")}</p>
        <strong>
          <IdentityLabel
            name={data.patient?.fullName}
            src={data.patient?.avatarUrl}
            size={28}
          />
        </strong>
        <p title={bookingId}>
          {t("studio.reference")}: {bookingId.slice(0, 8).toUpperCase()}
        </p>
        <div className="workspace-actions">
          <SButtonLink
            to={`/doctor/consultations?booking=${encodeURIComponent(bookingId)}`}
          >
            {t("studio.viewHistory")}
          </SButtonLink>
          <SButtonLink variant="secondary" to="/doctor">
            {t("studio.backWorkspace")}
          </SButtonLink>
        </div>
      </StudioDialog>
    </section>
  );
}

