export type QueueEntryStatus = "WAITING" | "CALLED" | "IN_PROGRESS";

export interface ReceptionQueueEntry {
  id: string;
  bookingId: string;
  patientName: string;
  scheduledAt: string | null;
  position: number;
  currentRank: number;
  peopleAhead: number;
  status: QueueEntryStatus;
  enqueuedAt: string;
  estimatedMinutes: number;
}

export interface ReceptionQueueResource {
  id: string;
  name: string;
  type: "DOCTOR" | "MACHINE";
  status: "ONLINE" | "OFFLINE" | "PAUSED" | "BROKEN" | "MAINTENANCE";
  avgServiceMin: number;
  entries: ReceptionQueueEntry[];
}

export interface ApprovedArrival {
  id: string;
  patientName: string;
  resourceName: string;
  slotStartAt: string | null;
}

export type QueueConnectionState =
  | "connected"
  | "reconnecting"
  | "disconnected"
  | "stale";
