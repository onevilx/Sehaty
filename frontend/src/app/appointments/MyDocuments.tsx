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
  resourceNames: Record<string, string>;
  onOpenBooking: (id: string) => void;
}

export default function MyDocuments({
  bookings,
  resourceNames,
  onOpenBooking,
}: MyDocumentsProps) {
  const { i18n } = useTranslation();
  const { results, failed, loading, refresh } = useMyDocuments(bookings);

  const [query, setQuery] = useState("");
  const [docType, setDocType] = useState("ALL");

  const files = results.flatMap(({ booking, documents }) =>
    documents.map((document) => ({ booking, document })),
  );
  const normalizedQuery = query.trim().toLocaleLowerCase(i18n.language);
  const visible = files.filter(({ booking, document }) => {
    const matchesType = docType === "ALL" || document.docType === docType;
    const searchable =
      `${document.fileName} ${document.docType} ${booking.id} ${booking.reason ?? ""} ${resourceNames[booking.resourceId] ?? ""}`.toLocaleLowerCase(
        i18n.language,
      );
    return matchesType && searchable.includes(normalizedQuery);
  });

  return (
    <section
      className="patient-all-documents"
      aria-labelledby="my-documents-heading"
    >
      <header className="patient-document-heading">
        <div>
          <h2 id="my-documents-heading">
            Your files, connected to your visits.
          </h2>
          <p className="patient-secondary">
            View uploaded files and open the visit they belong to.
          </p>
        </div>
        {!loading && (
          <span>
            {files.length} documents{failed.length > 0 ? " loaded" : ""}
          </span>
        )}
      </header>
      <div className="patient-document-controls">
        <FormField
          label="Search files or appointments"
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
              placeholder="Search files or appointments"
            />
          </div>
        </FormField>
        <div
          className="patient-document-filters"
          role="group"
          aria-label="Filter document types"
        >
          {[
            ["ALL", "All"],
            ["ID", "Identity"],
            ["REFERRAL", "Referral"],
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
              ? "All documents"
              : docType === "ID"
                ? "Identity documents"
                : "Referrals"}
          </span>
          <SButton
            className="patient-button"
            variant="secondary"
            onClick={() => {
              setQuery("");
              setDocType("ALL");
            }}
          >
            Clear
          </SButton>
        </div>
      </div>
      {loading ? (
        <div role="status">
          <InlineState type="loading" title="Loading your documents…" />
        </div>
      ) : (
        <>
          {failed.length > 0 && (
            <div role="alert" className="patient-partial-error">
              <p>
                Documents for {failed.length} appointment(s) could not be
                loaded. Other files remain available.
              </p>
              <SButton
                className="patient-button"
                variant="secondary"
                onClick={refresh}
              >
                Retry failed document loads
              </SButton>
            </div>
          )}
          {visible.length === 0 ? (
            <InlineState
              type="empty"
              title={
                files.length > 0
                  ? "No matching documents"
                  : failed.length
                    ? "No documents could be displayed"
                    : "No documents uploaded yet"
              }
              message={
                files.length > 0
                  ? "Try a different search or clear the filters."
                  : "Files uploaded for your bookings will appear here."
              }
            />
          ) : (
            <ul
              className="patient-file-list"
              aria-label="Your booking documents"
            >
              {visible.map(({ booking, document }) => (
                <DocumentFileCard
                  key={`${booking.id}:${document.id}`}
                  booking={booking}
                  document={document}
                  resourceNames={resourceNames}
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
