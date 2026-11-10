import { useTranslation } from "react-i18next";
import { VisitDetails } from "./VisitDetails";
import type { VisitContext } from "./types";
import symbol from "../../assets/brand/sehaty-symbol-dark.svg";

/** The MVP shares these two fields after completion; it has no private-note model. */
export function VisitDocument({
  clinic,
  scheduledAt,
  scheduledLocal,
  doctor,
  patient,
  note,
  instructions,
  preview = false,
}: VisitContext & {
  doctor?: string;
  patient?: string;
  note: string;
  instructions: string;
  preview?: boolean;
}) {
  const { t } = useTranslation();
  return (
    <article
      className="visit-document workspace-note"
      data-testid={preview ? "visit-summary-preview" : "visit-summary"}
    >
      <div className="visit-document-brand">
        <span className="visit-document-symbol">
          <img src={symbol} alt="" />
        </span>
        <strong>{clinic?.name || t("app.name")}</strong>
      </div>
      {preview ? (
        <h3 className="visit-document-title">{t("doctor.summary")}</h3>
      ) : (
        <h1 className="visit-document-title">{t("doctor.summary")}</h1>
      )}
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
      <VisitDetails
        clinic={clinic}
        scheduledAt={scheduledAt}
        scheduledLocal={scheduledLocal}
        className={
          preview ? "visit-document-details" : "workspace-visit-details"
        }
      />
      <section>
        <h3>{t("doctor.note")}</h3>
        <p>{note || "—"}</p>
      </section>
      <section>
        <h3>{t("doctor.instructions")}</h3>
        <p>{instructions || "—"}</p>
      </section>
    </article>
  );
}
