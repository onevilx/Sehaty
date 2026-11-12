import type {
  BookingRequest,
  Clinic,
  HoldMetadata,
  PatientBooking,
  PatientDocument,
  Resource,
} from "./booking-types";

interface LoadBookingContextOptions {
  request: BookingRequest;
  resourceId: string | null;
  bookingId: string | null;
  signal: AbortSignal;
}

/** Read the existing API contracts; this function does not create or hold anything. */
export async function loadBookingContext({
  request,
  resourceId,
  bookingId,
  signal,
}: LoadBookingContextOptions) {
  const booking = bookingId
    ? await request<PatientBooking>(
        `/booking/${encodeURIComponent(bookingId)}`,
        { signal },
      )
    : null;
  const selectedResourceId = booking?.resourceId || resourceId;

  if (
    !selectedResourceId ||
    (booking && resourceId && booking.resourceId !== resourceId)
  ) {
    throw new Error("This draft belongs to a different resource.");
  }

  const [resource, clinic] = await Promise.all([
    request<Resource>(`/resources/${encodeURIComponent(selectedResourceId)}`, {
      signal,
    }),
    request<Clinic>("/clinic", { signal }),
  ]);

  if (resource.clinicId !== clinic.id) {
    throw new Error(
      "This resource is outside the current clinic. Return to Find Care and select a resource for this clinic.",
    );
  }

  const type = resource.type === "DOCTOR" ? "consultation" : "machine";
  const [requirements, documents, hold] = await Promise.all([
    request<{ required: string[] }>(`/booking/requirements?type=${type}`, {
      signal,
    }),
    booking
      ? request<PatientDocument[]>(`/booking/${booking.id}/documents`, {
          signal,
        })
      : Promise.resolve([]),
    booking?.status === "DRAFT"
      ? request<HoldMetadata>(`/booking/${booking.id}/hold`, { signal })
      : Promise.resolve(null),
  ]);

  return {
    booking,
    resource,
    clinic,
    documents,
    hold,
    requiredDocumentTypes: requirements.required,
  };
}
