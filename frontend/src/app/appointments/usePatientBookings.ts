import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import type { PatientBooking } from "./types";

/** Load the owned Booking array; resource names are optional display enrichment. */
export function usePatientBookings() {
  const request = useAuthenticatedRequest();
  const [bookings, setBookings] = useState<PatientBooking[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [reload, setReload] = useState(0);
  const [resourceNames, setResourceNames] = useState<Record<string, string>>(
    {},
  );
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
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load appointments.",
          );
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
  useEffect(() => {
    let active = true;
    const controller = new AbortController();
    for (const id of new Set(
      bookings.map((booking) => booking.resourceId).filter(Boolean),
    )) {
      void request<{ name: string }>(`/resources/${encodeURIComponent(id)}`, {
        signal: controller.signal,
      })
        .then((resource) => {
          if (active)
            setResourceNames((names) => ({ ...names, [id]: resource.name }));
        })
        .catch(() => {});
    }
    return () => {
      active = false;
      controller.abort();
    };
  }, [bookings, request]);
  return {
    bookings,
    resourceNames,
    loading,
    error,
    refresh: () => setReload((value) => value + 1),
  };
}
