import { IdentityLabel } from "../../components/ui/IdentityAvatar";
import { ShellIcon } from "../../components/layout/ShellIcon";
import * as Dialog from "@radix-ui/react-dialog";
import { SButton } from "../../components/ui/SButton";
import {
  receptionText,
  receptionLocale,
  receptionError,
  useReceptionTranslation,
} from "./reception-i18n";
import { Check, Search } from "lucide-react";
import { useEffect, useMemo, useState } from "react";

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

function formatArrivalTime(value: string | null, timeZone: string) {
  if (!value) return receptionText("Time pending");

  return new Intl.DateTimeFormat(receptionLocale(), {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone,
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
  const { timeZone } = useReceptionTranslation();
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
    <Dialog.Root
      open={isOpen}
      onOpenChange={(open) => {
        if (!open && !checkingInId) onClose();
      }}
    >
      <Dialog.Overlay className="today-checkin-backdrop">
        <Dialog.Content asChild aria-describedby="today-checkin-description">
          <section
            className="today-checkin-dialog"
            role="dialog"
            aria-modal="true"
            aria-labelledby="today-checkin-title"
          >
            <header>
              <div>
                <Dialog.Title asChild>
                  <h2 id="today-checkin-title">
                    {receptionText("Check in patient")}
                  </h2>
                </Dialog.Title>
                <Dialog.Description asChild>
                  <p id="today-checkin-description">
                    {receptionText(
                      "Find an approved appointment and verify the arrival.",
                    )}
                  </p>
                </Dialog.Description>
              </div>
              <button
                type="button"
                className="shell-icon-button"
                aria-label={receptionText("Close check-in")}
                onClick={onClose}
              >
                <ShellIcon name="close" />
              </button>
            </header>

            <label className="today-checkin-search">
              <Search size={18} aria-hidden="true" />
              <input
                type="search"
                value={query}
                placeholder={receptionText(
                  "Search patient or booking reference",
                )}
                onChange={(event) => setQuery(event.target.value)}
              />
            </label>

            <div
              className="today-checkin-results"
              aria-label={receptionText("Approved arrivals")}
            >
              {filteredArrivals.length === 0 ? (
                <p className="today-checkin-empty">
                  {receptionText("No approved arrivals match this search.")}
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
                      {formatArrivalTime(arrival.slotStartAt, timeZone)}
                    </span>
                    <span>
                      <strong>
                        <IdentityLabel
                          name={arrival.patientName}
                          src={arrival.patientAvatarUrl}
                          size={28}
                        />
                      </strong>
                      <small>
                        <IdentityLabel
                          name={arrival.resourceName}
                          src={arrival.resourceAvatarUrl}
                          type={arrival.resourceType}
                          size={24}
                        />
                      </small>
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
                <strong>{receptionText("Confirm arrival")}</strong>
                <label>
                  <input
                    type="checkbox"
                    checked={identityVerified}
                    onChange={(event) =>
                      setIdentityVerified(event.target.checked)
                    }
                  />
                  {receptionText("Patient identity and appointment verified")}
                </label>
                <label>
                  <input
                    type="checkbox"
                    checked={presenceConfirmed}
                    onChange={(event) =>
                      setPresenceConfirmed(event.target.checked)
                    }
                  />
                  {receptionText("Patient is physically present at the clinic")}
                </label>
              </div>
            )}

            {errorMessage && (
              <p className="today-checkin-error" role="alert">
                {receptionError(errorMessage)}
              </p>
            )}

            <footer>
              <SButton
                variant="secondary"
                type="button"
                className="today-secondary-button"
                onClick={onClose}
              >
                {receptionText("Cancel")}
              </SButton>
              <SButton
                variant="primary"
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
                  ? receptionText("Checking in…")
                  : receptionText("Confirm check-in")}
              </SButton>
            </footer>
          </section>
        </Dialog.Content>
      </Dialog.Overlay>
    </Dialog.Root>
  );
}

