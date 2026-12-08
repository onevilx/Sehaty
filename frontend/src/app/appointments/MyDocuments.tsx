import type { CareResource } from "../search/search-types";
import { usePatientTranslation } from "../../i18n/patient";
import { useMyDocuments } from "./useMyDocuments";
import DocumentFileCard from "./DocumentFileCard";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { FormField } from "../../components/ui/FormField";
import searchIcon from "../../assets/patient/search.svg";
import type { PatientBooking } from "./types";

interface MyDocumentsProps {
  bookings: PatientBooking[];
  resources: Record<string, CareResource>;
  onOpenBooking: (id: string) => void;
}

export default function MyDocuments({
  bookings,
  resources,
  onOpenBooking,
}: MyDocumentsProps) {
  const { text } = usePatientTranslation();

  const { i18n } = useTranslation();
  const { canRead, results, failed, loading, refresh } = useMyDocuments(bookings);

  const [query, setQuery] = useState("");
  const [docType, setDocType] = useState("ALL");

  const files = results.flatMap(({ booking, documents }) =>
    documents.map((document) => ({ booking, document })),
  );
  const normalizedQuery = query.trim().toLocaleLowerCase(i18n.language);
  const visible = files.filter(({ booking, document }) => {
    const matchesType = docType === "ALL" || document.docType === docType;
    const searchable =
      `${document.fileName} ${document.docType} ${booking.id} ${booking.reason ?? ""} ${resources[booking.resourceId]?.name ?? ""}`.toLocaleLowerCase(
        i18n.language,
      );
    return matchesType && searchable.includes(normalizedQuery);
  });

  if (!canRead) return <InlineState type="403" />;

  return (
    <section
      className="patient-all-documents"
      aria-labelledby="my-documents-heading"
    >
      <header className="patient-document-heading">
        <div>
          <h2 id="my-documents-heading">
            {text("Your files, connected to your visits.")}
          </h2>
          <p className="patient-secondary">
            {text("View uploaded files and open the visit they belong to.")}
          </p>
        </div>
        {!loading && (
          <span>
            {text(
              failed.length > 0
                ? "Loaded documents: {{count}}"
                : "Documents: {{count}}",
              { count: files.length },
            )}
          </span>
        )}
      </header>
      <div className="patient-document-controls">
        <FormField
          label={text("Search files or appointments")}
          htmlFor="patient-document-search"
        >
          <div className="patient-search-field">
            <span className="patient-search-icon">
              <img src={searchIcon} alt="" />
            </span>
            <input
              id="patient-document-search"
              type="search"
              value={query}
              onChange={(event) => setQuery(event.target.value)}
              placeholder={text("Search files or appointments")}
            />
          </div>
        </FormField>
        <div
          className="patient-document-filters"
          role="group"
          aria-label={text("Filter document types")}
        >
          {[
            ["ALL", text("All")],
            ["ID", text("Identity")],
            ["REFERRAL", text("Referral")],
          ].map(([value, label]) => (
            <SButton
              className="patient-button"
              key={value}
              variant="secondary"
              aria-pressed={docType === value}
              onClick={() => setDocType(value)}
            >
              {label}
            </SButton>
          ))}
        </div>
        <div className="patient-document-filter-summary">
          <span>
            {docType === "ALL"
              ? text("All documents")
              : docType === "ID"
                ? text("Identity documents")
                : text("Referrals")}
          </span>
          <SButton
            className="patient-button"
            variant="secondary"
            onClick={() => {
              setQuery("");
              setDocType("ALL");
            }}
          >
            {text("Clear")}
          </SButton>
        </div>
      </div>
      {loading ? (
        <div role="status">
          <InlineState type="loading" title={text("Loading your documents…")} />
        </div>
      ) : (
        <>
          {failed.length > 0 && (
            <div role="alert" className="patient-partial-error">
              <p>
                {text(
                  "Documents for {{count}} appointment(s) could not be loaded. Other files remain available.",
                  { count: failed.length },
                )}
              </p>
              <SButton
                className="patient-button"
                variant="secondary"
                onClick={refresh}
              >
                {text("Retry failed document loads")}
              </SButton>
            </div>
          )}
          {visible.length === 0 ? (
            (files.length > 0 || failed.length === 0) && (
              <InlineState
                type="empty"
                title={text(files.length ? "No matching documents" : "No documents uploaded yet")}
                message={text(files.length
                  ? "Try a different search or clear the filters."
                  : "Files uploaded for your bookings will appear here.")}
                action={files.length ? {
                  label: text("Clear filters"),
                  onClick: () => { setQuery(""); setDocType("ALL"); },
                } : undefined}
              />
            )
          ) : (
            <ul
              className="patient-file-list"
              aria-label={text("Your booking documents")}
            >
              {visible.map(({ booking, document }) => (
                <DocumentFileCard
                  key={`${booking.id}:${document.id}`}
                  booking={booking}
                  document={document}
                  resources={resources}
                  locale={i18n.language}
                  onOpenBooking={onOpenBooking}
                />
              ))}
            </ul>
          )}
        </>
      )}
    </section>
  );
}

