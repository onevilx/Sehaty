import { Check, Search, X } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";

import type { ApprovedArrival } from "./queue-types";

interface TodayCheckInDialogProps {
  arrivals: ApprovedArrival[];
  initialBookingId?: string | null;
  checkingInId: string | null;
  errorMessage: string | null;
  isOpen: boolean;
  onCheckIn: (bookingId: string) => Promise<void>;
  onClose: () => void;
}

function formatArrivalTime(
  value: string | null,
  locale: string,
  fallback: string,
) {
  if (!value) return fallback;

  return new Intl.DateTimeFormat(locale, {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "Africa/Casablanca",
  }).format(new Date(value));
}

export function TodayCheckInDialog({
  arrivals,
  initialBookingId,
  checkingInId,
  errorMessage,
  isOpen,
  onCheckIn,
  onClose,
}: TodayCheckInDialogProps) {
  const { t, i18n } = useTranslation("reception");
  const locale = (i18n.language || "en").startsWith("ar")
    ? "ar-MA"
    : "en-GB";
  const [query, setQuery] = useState("");
  const [selectedBookingId, setSelectedBookingId] = useState<string | null>(
    initialBookingId ?? null,
  );
  const [identityVerified, setIdentityVerified] = useState(false);
  const [presenceConfirmed, setPresenceConfirmed] = useState(false);

  useEffect(() => {
    if (!isOpen) return;

    setSelectedBookingId(initialBookingId ?? null);
    setIdentityVerified(false);
    setPresenceConfirmed(false);
    setQuery("");
  }, [initialBookingId, isOpen]);

  const filteredArrivals = useMemo(() => {
    const normalizedQuery = query.trim().toLowerCase();
    if (!normalizedQuery) return arrivals;

    return arrivals.filter((arrival) =>
      [arrival.patientName, arrival.resourceName, arrival.id]
        .join(" ")
        .toLowerCase()
        .includes(normalizedQuery),
    );
  }, [arrivals, query]);

  const selectedArrival = arrivals.find(
    (arrival) => arrival.id === selectedBookingId,
  );
  const canConfirm =
    Boolean(selectedArrival) && identityVerified && presenceConfirmed;

  if (!isOpen) return null;

  return (
    <div className="today-checkin-backdrop" role="presentation">
      <section
        className="today-checkin-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby="today-checkin-title"
      >
        <header>
          <div>
            <h2 id="today-checkin-title">{t("today.checkIn.title")}</h2>
            <p>{t("today.checkIn.description")}</p>
          </div>
          <button
            type="button"
            className="today-icon-button"
            aria-label={t("today.checkIn.close")}
            onClick={onClose}
          >
            <X size={20} aria-hidden="true" />
          </button>
        </header>

        <label className="today-checkin-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={query}
            placeholder={t("today.checkIn.searchPlaceholder")}
            aria-label={t("today.checkIn.searchLabel")}
            onChange={(event) => setQuery(event.target.value)}
          />
        </label>

        <div
          className="today-checkin-results"
          aria-label={t("today.checkIn.resultsLabel")}
        >
          {filteredArrivals.length === 0 ? (
            <p className="today-checkin-empty">
              {t("today.checkIn.noMatches")}
            </p>
          ) : (
            filteredArrivals.map((arrival) => (
              <button
                key={arrival.id}
                type="button"
                className={
                  arrival.id === selectedBookingId
                    ? "today-checkin-result selected"
                    : "today-checkin-result"
                }
                onClick={() => {
                  setSelectedBookingId(arrival.id);
                  setIdentityVerified(false);
                  setPresenceConfirmed(false);
                }}
              >
                <span>
                  {formatArrivalTime(
                    arrival.slotStartAt,
                    locale,
                    t("today.fallback.timePending"),
                  )}
                </span>
                <span>
                  <strong>{arrival.patientName}</strong>
                  <small>{arrival.resourceName}</small>
                </span>
                {arrival.id === selectedBookingId && (
                  <Check size={18} aria-hidden="true" />
                )}
              </button>
            ))
          )}
        </div>

        {selectedArrival && (
          <div className="today-checkin-verification">
            <strong>{t("today.checkIn.confirmTitle")}</strong>
            <label>
              <input
                type="checkbox"
                checked={identityVerified}
                onChange={(event) => setIdentityVerified(event.target.checked)}
              />
              {t("today.checkIn.identityVerified")}
            </label>
            <label>
              <input
                type="checkbox"
                checked={presenceConfirmed}
                onChange={(event) => setPresenceConfirmed(event.target.checked)}
              />
              {t("today.checkIn.presenceConfirmed")}
            </label>
          </div>
        )}

        {errorMessage && (
          <p className="today-checkin-error" role="alert">
            {errorMessage}
          </p>
        )}

        <footer>
          <button type="button" className="today-secondary-button" onClick={onClose}>
            {t("today.checkIn.cancel")}
          </button>
          <button
            type="button"
            className="today-primary-button"
            disabled={!canConfirm || checkingInId === selectedBookingId}
            onClick={async () => {
              if (!selectedBookingId) return;
              await onCheckIn(selectedBookingId);
              onClose();
            }}
          >
            {selectedBookingId && checkingInId === selectedBookingId
              ? t("today.checkIn.checkingIn")
              : t("today.checkIn.confirm")}
          </button>
        </footer>
      </section>
    </div>
  );
}
