import { useEffect, useState } from "react";

import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { AppCard } from "../../components/ui/AppCard";
import { InlineState } from "../../components/ui/InlineState";
import { SButton } from "../../components/ui/SButton";
import { StatusBadge } from "../../components/ui/StatusBadge";

interface PatientBooking {
  id: string;
  resourceId: string;
  type: string;
  reason: string | null;
  status: string;
  createdAt: string;
  slot: { startAt: string; endAt: string } | null;
}

function formatDate(value: string): string {
  return new Intl.DateTimeFormat(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  }).format(new Date(value));
}

export default function AppointmentsPage() {
  const request = useAuthenticatedRequest();
  const [bookings, setBookings] = useState<PatientBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);

  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setError(null);

    async function loadBookings() {
      try {
        const result = await request<PatientBooking[]>("/booking/mine", {
          signal: controller.signal,
        });
        if (active) setBookings(result);
      } catch (cause) {
        if (active) {
          setError(cause instanceof Error ? cause.message : "Unable to load appointments.");
        }
      } finally {
        if (active) setLoading(false);
      }
    }

    void loadBookings();
    return () => {
      active = false;
      controller.abort();
    };
  }, [request, reload]);

  return (
    <section aria-labelledby="appointments-heading" style={{ maxWidth: "900px", margin: "0 auto" }}>
      <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", gap: "16px", flexWrap: "wrap" }}>
        <div>
          <h1 id="appointments-heading">My appointments</h1>
          <p className="mut">Your saved drafts and appointments. Times use your device’s timezone ({Intl.DateTimeFormat().resolvedOptions().timeZone}).</p>
        </div>
        <SButton variant="secondary" disabled={loading} onClick={() => setReload((value) => value + 1)}>
          Refresh
        </SButton>
      </div>

      {loading ? (
        <div role="status"><InlineState type="loading" title="Loading appointments…" /></div>
      ) : error ? (
        <div role="alert">
          <InlineState type="error" title="Could not load appointments" message={error}
            action={{ label: "Try again", onClick: () => setReload((value) => value + 1) }} />
        </div>
      ) : bookings.length === 0 ? (
        <InlineState type="empty" title="No appointments yet" message="Your bookings and saved drafts will appear here." />
      ) : (
        <ul aria-label="Your appointments" style={{ listStyle: "none", padding: 0, display: "grid", gap: "12px" }}>
          {bookings.map((booking) => (
            <li key={booking.id}>
              <AppCard>
                <article>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                    <h2 style={{ fontSize: "18px" }}>{booking.type === "consultation" ? "Doctor consultation" : booking.type === "machine" ? "Medical machine appointment" : booking.type}</h2>
                    <StatusBadge status={booking.status} />
                  </div>
                  {booking.slot ? (
                    <p><time dateTime={booking.slot.startAt}>{formatDate(booking.slot.startAt)}</time> – <time dateTime={booking.slot.endAt}>{formatDate(booking.slot.endAt)}</time></p>
                  ) : <p>No appointment time selected.</p>}
                  <p>{booking.reason || "No booking reason provided."}</p>
                  <p className="mut" style={{ fontSize: "12px", overflowWrap: "anywhere" }}>Booking reference: {booking.id}</p>
                </article>
              </AppCard>
            </li>
          ))}
        </ul>
      )}
    </section>
  );
}
