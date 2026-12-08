export const BOOKING_UPDATED_EVENT = 'booking.updated';

export interface BookingUpdatedEvent {
  booking_id: string;
  patient_id: string;
  resource_id: string;
  status: string;
  previous_status?: string;
}
