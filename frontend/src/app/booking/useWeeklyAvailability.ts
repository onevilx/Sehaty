import { useCallback, useEffect, useState } from "react";
import { addDays } from "./booking-time";
import type {
  BookingRequest,
  DayAvailability,
  Resource,
  Slot,
} from "./booking-types";

/** One request per clinic-local date. One failed day does not hide the other days. */
export function useWeeklyAvailability(
  resource: Resource | null,
  week: string,
  request: BookingRequest,
) {
  const [days, setDays] = useState<Record<string, DayAvailability>>({});
  const [reloadKey, setReloadKey] = useState(0);
  const refresh = useCallback(() => setReloadKey((value) => value + 1), []);

  useEffect(() => {
    if (!resource || !week) return;
    const controller = new AbortController();
    let active = true;
    const dates = Array.from({ length: 7 }, (_, index) => addDays(week, index));
    setDays(
      Object.fromEntries(
        dates.map((date) => [date, { slots: [], loading: true, error: null }]),
      ),
    );

    for (const date of dates) {
      void request<Slot[]>(
        `/resources/${encodeURIComponent(resource.id)}/slots?date=${date}`,
        { signal: controller.signal },
      )
        .then((slots) => {
          if (active)
            setDays((previous) => ({
              ...previous,
              [date]: { slots, loading: false, error: null },
            }));
        })
        .catch((cause) => {
          if (active) {
            const error =
              cause instanceof Error
                ? cause.message
                : "The request could not be completed. Please try again.";
            setDays((previous) => ({
              ...previous,
              [date]: { slots: [], loading: false, error },
            }));
          }
        });
    }

    return () => {
      active = false;
      controller.abort();
    };
  }, [resource, week, request, reloadKey]);

  return { days, refresh };
}
