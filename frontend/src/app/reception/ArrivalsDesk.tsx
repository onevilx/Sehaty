import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { SButton } from "../../components/ui/SButton";
import {
  receptionText,
  receptionLocale,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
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

function formatAppointmentTime(value: string | null, timeZone: string) {
  if (!value) return receptionText("Time not assigned");

  return new Intl.DateTimeFormat(receptionLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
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
  const { timeZone } = useReceptionTranslation();
  return (
    <section className={isOpen ? "arrivals-desk open" : "arrivals-desk"}>
      <div className="arrivals-desk-summary">
        <strong>{receptionText("Arrivals & check-in desk")}</strong>
        <span>{receptionText("Approved visits · not yet checked in")}</span>
        <SButton
          variant="ghost"
          type="button"
          className="arrivals-desk-toggle"
          aria-expanded={isOpen}
          onClick={onToggle}
        >
          {isOpen
            ? receptionText("Hide approved arrivals")
            : receptionText("View approved arrivals")}
          {isOpen ? (
            <ChevronDown size={16} aria-hidden="true" />
          ) : (
            <ChevronUp size={16} aria-hidden="true" />
          )}
        </SButton>
      </div>

      {isOpen && (
        <div className="arrivals-desk-content">
          {errorMessage && (
            <p className="arrivals-desk-error" role="alert">
              {receptionError(errorMessage)}
            </p>
          )}

          {isLoading ? (
            <p className="arrivals-desk-empty">
              {receptionText("Loading approved arrivals…")}
            </p>
          ) : arrivals.length === 0 ? (
            <p className="arrivals-desk-empty">
              {receptionText("No approved patients are waiting to check in.")}
            </p>
          ) : (
            <div className="arrivals-desk-list">
              {arrivals.map((arrival) => (
                <article key={arrival.id} className="arrival-row">
                  <div>
                    <strong>
                      <IdentityLabel
                        name={arrival.patientName}
                        src={arrival.patientAvatarUrl}
                        size={28}
                      />
                    </strong>
                    <span>
                      <IdentityLabel
                        name={arrival.resourceName}
                        src={arrival.resourceAvatarUrl}
                        type={arrival.resourceType}
                        size={24}
                      />
                    </span>
                  </div>
                  <time dateTime={arrival.slotStartAt ?? undefined}>
                    {formatAppointmentTime(arrival.slotStartAt, timeZone)}
                  </time>
                  <SButton
                    variant="secondary"

                    type="button"
                    disabled={checkingInId !== null}
                    onClick={() => void onCheckIn(arrival.id)}
                  >
                    {checkingInId === arrival.id
                      ? receptionText("Checking in…")
                      : receptionText("Check in")}
                  </SButton>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}

