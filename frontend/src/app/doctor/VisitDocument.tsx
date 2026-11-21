import { useTranslation } from "react-i18next";
import { getDateLocale } from '../../i18n/languages';
import type { VisitContext } from "./types";
import symbol from "../../assets/visit-summaries/report-symbol.svg";

/** This component accepts only the explicitly patient-facing report fields. */
export function VisitDocument({
  clinic,
  scheduledLocal,
  doctor,
  patient,
  note,
  instructions,
  nextSteps = "",
  sharedReason,
  bookingId,
  preview = false,
  headingLevel = 1,
  title,
}: VisitContext & {
  doctor?: string;
  patient?: string;
  note: string;
  instructions: string;
  nextSteps?: string;
  sharedReason?: string | null;
  bookingId?: string;
  preview?: boolean;
  headingLevel?: 1 | 2;
  title?: string;
}) {
  const { t, i18n } = useTranslation();
  const Title = preview ? "h3" : headingLevel === 2 ? "h2" : "h1";
  const date = scheduledLocal
    ? new Date(`${scheduledLocal}Z`).toLocaleDateString(getDateLocale(i18n.language), {
        timeZone: "UTC",
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "—";
  return (
    <article
      className="visit-document workspace-note"
      data-testid={preview ? "visit-summary-preview" : "visit-summary"}
    >
      <div className="visit-document-brand">
        <span className="visit-document-symbol">
          <img src={symbol} width={36} height={36} alt="" aria-hidden="true" />
        </span>
        <div>
          <strong>{clinic?.name || t("app.name")}</strong>
          <small>{t("studio.clinicalCare")}</small>
        </div>
      </div>
      <Title className="visit-document-title">{title ?? t("doctor.summary")}</Title>
      <dl className="visit-document-people">
        {patient && (
          <div>
            <dt>{t("doctor.patient")}</dt>
            <dd>{patient}</dd>
          </div>
        )}
        <div>
          <dt>{t("doctor.role")}</dt>
          <dd>{doctor || "—"}</dd>
        </div>
      </dl>
      <dl className="visit-document-details">
        <div>
          <dt>{t("studio.consultationDate")}</dt>
          <dd>{date}</dd>
        </div>
        {bookingId && (
          <div>
            <dt>{t("studio.reference")}</dt>
            <dd title={bookingId}>{bookingId.slice(0, 8).toUpperCase()}</dd>
          </div>
        )}
      </dl>
      {sharedReason?.trim() && (
        <section>
          <h3>{t("studio.fields.clinicalReason.label")}</h3>
          <p>{sharedReason}</p>
        </section>
      )}
      <section>
        <h3>{t("studio.fields.note.label")}</h3>
        <p>{note || "—"}</p>
      </section>
      {instructions.trim() && (
        <section>
          <h3>{t("studio.fields.instructions.label")}</h3>
          <p>{instructions}</p>
        </section>
      )}
      {nextSteps.trim() && (
        <section>
          <h3>{t("studio.fields.nextSteps.label")}</h3>
          <p>{nextSteps}</p>
        </section>
      )}
    </article>
  );
}
