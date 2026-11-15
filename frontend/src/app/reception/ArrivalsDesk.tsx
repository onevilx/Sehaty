import { ChevronDown, ChevronUp } from "lucide-react";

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

function formatAppointmentTime(value: string | null) {
  if (!value) return "Time not assigned";

  return new Intl.DateTimeFormat("en-GB", {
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
  return (
    <section className={isOpen ? "arrivals-desk open" : "arrivals-desk"}>
      <div className="arrivals-desk-summary">
        <strong>Arrivals &amp; check-in desk</strong>
        <span>Approved visits · not yet checked in</span>
        <button
          type="button"
          className="arrivals-desk-toggle"
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          {isOpen ? "Hide approved arrivals" : "View approved arrivals"}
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
            <p className="arrivals-desk-empty">Loading approved arrivals…</p>
          ) : arrivals.length === 0 ? (
            <p className="arrivals-desk-empty">
              No approved patients are waiting to check in.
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
                    {formatAppointmentTime(arrival.slotStartAt)}
                  </time>
                  <button
                    type="button"
                    disabled={checkingInId !== null}
                    onClick={() => void onCheckIn(arrival.id)}
                  >
                    {checkingInId === arrival.id ? "Checking in…" : "Check in"}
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
