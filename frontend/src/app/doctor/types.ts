export interface Patient {
  id: string;
  fullName: string;
  avatarUrl: string | null;
}
export interface Document {
  id: string;
  fileName: string;
  status: string;
  docType: string;
}
export interface Note {
  id: string;
  note: string;
  instructions: string;
  updatedAt: string;
  clinicalReason?: string;
  clinicalHistory?: string;
  clinicalExamination?: string;
  clinicalAssessment?: string;
  clinicalPlan?: string;
  nextSteps?: string;
  sharedReason?: string | null;
  state?: "DRAFT" | "FINALIZING" | "FINALIZED";
  version?: number;
  finalizedAt?: string | null;
}
export interface VisitContext {
  scheduledAt: string | null;
  scheduledLocal: string | null;
  scheduledEndLocal?: string | null;
  clinic: { id: string; name: string; timezone: string } | null;
}
export interface VisitView extends VisitContext {
  booking: {
    id: string;
    status: string;
    type: string;
    reason: string | null;
    createdAt: string;
  };
  patient: Patient | null;
  doctor: Patient | null;
  documents: Document[];
  resource: { id: string; name: string; avatarUrl?: string | null };
  queueEntry: { id: string; status: string; enqueuedAt?: string } | null;
  consultation: Note | null;
  timeline?: { startedAt: string | null; completedAt: string | null };
  canEdit: boolean;
  canFinalize?: boolean;
  report?: { id: string; finalizedAt: string | null; version: number } | null;
}

export interface FinalizedReport extends VisitContext {
  id: string;
  bookingId: string;
  note: string;
  instructions: string;
  nextSteps: string;
  sharedReason: string | null;
  finalizedAt: string;
  version: number;
  patient: Patient | null;
  doctor: { fullName: string; avatarUrl?: string | null };
}
export interface ConsultationHistoryRow extends VisitContext {
  id: string;
  type: string;
  status: string;
  patient: Patient | null;
  resource: { id: string; name: string; avatarUrl?: string | null };
  report: { id: string; finalizedAt: string | null } | null;
}
export interface ConsultationHistory {
  items: ConsultationHistoryRow[];
  resource: { id: string; name: string; avatarUrl?: string | null };
  clinic: { id: string; name: string; timezone: string };
  doctor: Patient | null;
  page: number;
  hasMore: boolean;
}
export interface DayBoard {
  date: string;
  timezone: string;
  clinic: { id: string; name: string };
  resource: { id: string; name: string; avatarUrl?: string | null };
  schedule: { id: string; startTime: string; endTime: string }[];
  slots: {
    id: string;
    startAt: string;
    endAt: string;
    startLocal: string;
    endLocal: string;
    status: string;
  }[];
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

