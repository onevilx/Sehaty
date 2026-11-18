import { ChevronDown, ChevronUp } from "lucide-react";
import { useTranslation } from "react-i18next";

import type { ApprovedArrival } from "./queue-types";

interface ArrivalsDeskProps {
  arrivals: ApprovedArrival[];
  isOpen: boolean;
  isLoading: boolean;
  checkingInId: string | null;
  errorMessage: string | null;
  onToggle: () => void;
  onCheckIn: (bookingId: string) => Promise<void>;
}

function formatAppointmentTime(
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

export function ArrivalsDesk({
  arrivals,
  isOpen,
  isLoading,
  checkingInId,
  errorMessage,
  onToggle,
  onCheckIn,
}: ArrivalsDeskProps) {
  const { t, i18n } = useTranslation("reception");
  const locale = (i18n.language || "en").startsWith("ar")
    ? "ar-MA"
    : "en-GB";

  return (
    <section className={isOpen ? "arrivals-desk open" : "arrivals-desk"}>
      <div className="arrivals-desk-summary">
        <strong>{t("today.arrivalsDesk.title")}</strong>
        <span>{t("today.arrivalsDesk.subtitle")}</span>
        <button
          type="button"
          className="arrivals-desk-toggle"
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          {isOpen
            ? t("today.arrivalsDesk.hide")
            : t("today.arrivalsDesk.view")}
          {isOpen ? (
            <ChevronDown size={16} aria-hidden="true" />
          ) : (
            <ChevronUp size={16} aria-hidden="true" />
          )}
        </button>
      </div>

      {isOpen && (
        <div className="arrivals-desk-content">
          {errorMessage && (
            <p className="arrivals-desk-error" role="alert">
              {errorMessage}
            </p>
          )}

          {isLoading ? (
            <p className="arrivals-desk-empty">
              {t("today.arrivalsDesk.loading")}
            </p>
          ) : arrivals.length === 0 ? (
            <p className="arrivals-desk-empty">
              {t("today.arrivalsDesk.empty")}
            </p>
          ) : (
            <div className="arrivals-desk-list">
              {arrivals.map((arrival) => (
                <article key={arrival.id} className="arrival-row">
                  <div>
                    <strong>{arrival.patientName}</strong>
                    <span>{arrival.resourceName}</span>
                  </div>
                  <time dateTime={arrival.slotStartAt ?? undefined}>
                    {formatAppointmentTime(
                      arrival.slotStartAt,
                      locale,
                      t("today.fallback.timeNotAssigned"),
                    )}
                  </time>
                  <button
                    type="button"
                    disabled={checkingInId !== null}
                    onClick={() => void onCheckIn(arrival.id)}
                  >
                    {checkingInId === arrival.id
                      ? t("today.checkIn.checkingIn")
                      : t("today.checkIn.shortAction")}
                  </button>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
