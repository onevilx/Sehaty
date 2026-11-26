import { useEffect, useState } from "react";
import { useAuthenticatedRequest } from "../../api/useAuthenticatedRequest";
import { useAuth } from "../../auth/AuthContext";
import type {
  PatientBooking,
  PatientDocument,
  BookingDocumentGroup,
} from "./types";

const DOCUMENT_REQUEST_BATCH_SIZE = 4;

/** Aggregate only the supplied owned Bookings; preserve partial successes. */
export function useMyDocuments(bookings: PatientBooking[]) {
  const request = useAuthenticatedRequest();
  const { hasPermission } = useAuth();
  const canRead = hasPermission("read", "document");
  const [results, setResults] = useState<BookingDocumentGroup[]>([]);
  const [failed, setFailed] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [reload, setReload] = useState(0);
  useEffect(() => {
    if (!canRead) {
      setResults([]);
      setFailed([]);
      setLoading(false);
      return;
    }
    let active = true;
    const controller = new AbortController();
    setLoading(true);
    setFailed([]);
    async function loadDocuments() {
      const loaded: BookingDocumentGroup[] = [];
      const errors: string[] = [];
      // Limit concurrent requests; never ask for documents outside the owned array.
      for (
        let offset = 0;
        offset < bookings.length && active;
        offset += DOCUMENT_REQUEST_BATCH_SIZE
      ) {
        await Promise.all(
          bookings
            .slice(offset, offset + DOCUMENT_REQUEST_BATCH_SIZE)
            .map(async (booking) => {
              try {
                const documents = await request<PatientDocument[]>(
                  `/booking/${encodeURIComponent(booking.id)}/documents`,
                  { signal: controller.signal },
                );
                loaded.push({ booking, documents });
              } catch {
                if (active) errors.push(booking.id);
              }
            }),
        );
      }
      if (active) {
        const order = new Map(
          bookings.map((booking, index) => [booking.id, index]),
        );
        setResults(
          loaded.sort(
            (a, b) =>
              (order.get(a.booking.id) ?? 0) - (order.get(b.booking.id) ?? 0),
          ),
        );
        setFailed(errors);
        setLoading(false);
      }
    }
    void loadDocuments();
    return () => {
      active = false;
      controller.abort();
    };
  }, [bookings, request, reload, canRead]);
  return {
    canRead,
    results: canRead ? results : [],
    failed,
    loading,
    refresh: () => setReload((value) => value + 1),
  };
}
