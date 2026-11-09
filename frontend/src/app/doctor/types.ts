export interface Patient {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}
export interface Document {
  id: string;
  fileName: string;
  fileUrl: string;
  status: string;
  docType: string;
}
export interface Note {
  id: string;
  note: string;
  instructions: string;
  updatedAt: string;
}
export interface VisitView {
  booking: { id: string; status: string; type: string; createdAt: string };
  patient: Patient | null;
  doctor: Patient | null;
  documents: Document[];
  resource: { id: string; name: string };
  queueEntry: { id: string; status: string } | null;
  consultation: Note | null;
  canEdit: boolean;
}
export interface DayBoard {
  date: string;
  timezone: string;
  clinic: { id: string; name: string };
  resource: { id: string; name: string };
  schedule: { id: string; startTime: string; endTime: string }[];
  slots: { id: string; startAt: string; endAt: string; status: string }[];
  bookings: {
    id: string;
    slotId: string | null;
    status: string;
    type: string;
    patient: Patient | null;
  }[];
  queue: { id: string; bookingId: string; status: string; position: number }[];
}

export interface WeekBoard {
  startDate: string;
  timezone: string;
  resource: DayBoard["resource"];
  clinic: DayBoard["clinic"];
  days: DayBoard[];
}
