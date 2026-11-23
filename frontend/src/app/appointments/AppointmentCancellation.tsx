import { usePatientTranslation, patientMessage } from "../../i18n/patient";
import { useEffect, useRef, useState } from "react";
import * as AlertDialog from "@radix-ui/react-alert-dialog";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import { SButton } from "../../components/ui/SButton";
import type { PatientBooking } from "./types";

const CANCELLABLE_STATUSES = ["DRAFT", "SUBMITTED", "IN_REVIEW", "APPROVED"];
const CANCELLATION_CUTOFF_MS = 20 * 60 * 1000;

/** Display guidance only. The backend checks ownership, state and server time. */
function cancellationUnavailable(booking: PatientBooking, now: number) {
  if (!booking.slot) {
    return booking.status === "DRAFT"
      ? null
      : "Appointment time unavailable. Refresh appointments to check cancellation eligibility.";
  }
  const start = Date.parse(booking.slot.startAt);
  if (!Number.isFinite(start))
    return "Appointment time unavailable. Refresh appointments.";
  return start - now <= CANCELLATION_CUTOFF_MS
    ? "Cancellation is unavailable within 20 minutes of the appointment or after it starts."
    : null;
}

interface AppointmentCancellationProps {
  booking: PatientBooking;
  onRefresh: () => void;
}

export default function AppointmentCancellation({
  booking,
  onRefresh,
}: AppointmentCancellationProps) {
  const { text } = usePatientTranslation();

  const request = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const canCancel = hasPermission("update", "booking");
  const [open, setOpen] = useState(false);
  const [pending, setPending] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [now, setNow] = useState(Date.now);
  const busy = useRef(false);
  const eligibleStatus = CANCELLABLE_STATUSES.includes(booking.status);

  useEffect(() => {
    if (!eligibleStatus || !booking.slot) return;
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, [eligibleStatus, booking.slot?.startAt]);

  if (!eligibleStatus || !canCancel) return null;
  const unavailable = cancellationUnavailable(booking, now);

  async function cancel() {
    if (busy.current || !canCancel) return;
    // Recheck at click time in case the confirmation dialog crossed the cutoff.
    const reason = cancellationUnavailable(booking, Date.now());
    if (reason) {
      setError(reason);
      return;
    }
    busy.current = true;
    setPending(true);
    setError(null);
    try {
      await request(`/booking/${encodeURIComponent(booking.id)}/cancel`, {
        method: "POST",
        body: JSON.stringify({ expectedStatus: booking.status }),
      });
      setOpen(false);
      // Reload authoritative data, including status filters/counts and documents.
      onRefresh();
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : text("Could not cancel this appointment."),
      );
    } finally {
      busy.current = false;
      setPending(false);
    }
  }

  return (
    <section
      className="patient-cancellation"
      aria-label={text("Appointment cancellation")}
    >
      {unavailable && (
        <p className="patient-secondary">{patientMessage(unavailable)}</p>
      )}
      <AlertDialog.Root
        open={open}
        onOpenChange={(next) => {
          if (!busy.current) {
            setOpen(next);
            if (next) setError(null);
          }
        }}
      >
        <AlertDialog.Trigger
          className="patient-cancel-trigger"
          disabled={Boolean(unavailable)}
        >
          {text("Cancel appointment")}
        </AlertDialog.Trigger>
        <AlertDialog.Portal>
          <AlertDialog.Overlay className="patient-confirm-overlay" />
          <AlertDialog.Content className="doctor-theme patient-appointments patient-confirm-dialog">
            <AlertDialog.Title>
              {text("Cancel this appointment?")}
            </AlertDialog.Title>
            <AlertDialog.Description>
              {text(
                "Your booking will be marked cancelled. Its history and uploaded documents will be preserved. You will need another booking if you want an appointment later.",
              )}
            </AlertDialog.Description>
            {unavailable && <p role="status">{patientMessage(unavailable)}</p>}
            {error && (
              <p role="alert">
                {patientMessage(error)}{" "}
                {text(
                  "Refresh appointments to check the current status before retrying.",
                )}
              </p>
            )}
            <div className="patient-confirm-actions">
              <AlertDialog.Cancel
                className="patient-keep-trigger"
                disabled={pending}
              >
                {text("Keep appointment")}
              </AlertDialog.Cancel>
              <SButton
                variant="destructive"
                loading={pending}
                disabled={Boolean(unavailable)}
                onClick={() => void cancel()}
              >
                {pending ? text("Cancelling…") : text("Confirm cancellation")}
              </SButton>
              {error && (
                <SButton
                  variant="secondary"
                  disabled={pending}
                  onClick={() => {
                    setOpen(false);
                    onRefresh();
                  }}
                >
                  {text("Refresh appointments")}
                </SButton>
              )}
            </div>
          </AlertDialog.Content>
        </AlertDialog.Portal>
      </AlertDialog.Root>
    </section>
  );
}
