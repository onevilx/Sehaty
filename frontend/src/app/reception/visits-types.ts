export type VisitBookingStatus =
  | "SUBMITTED"
  | "IN_REVIEW"
  | "APPROVED"
  | "REJECTED"
  | "CANCELLED"
  | "IN_QUEUE"
  | "IN_PROGRESS"
  | "DONE";

export interface ReceptionVisit {
  id: string;
  patientId: string;
  resourceId: string;
  slotId: string;
  type: string;
  status: VisitBookingStatus;
  createdAt: string;
  patientName: string | null;
  patientAvatarUrl?: string | null;
  resourceName: string | null;
  resourceAvatarUrl?: string | null;
  resourceType?: string | null;
  slotStartAt: string | null;
  documents: Array<{
    docType: string;
    status: string;
    correctionReason: string | null;
  }>;
}

export interface ReceptionVisitPage {
  items: ReceptionVisit[];
  total: number;
  page: number;
  pageSize: number;
}

export interface ReceptionVisitDetails {
  booking: {
    id: string;
    patientId: string;
    resourceId: string;
    slotId: string | null;
    type: string;
    reason: string | null;
    status: VisitBookingStatus;
    createdAt: string;
  };
  patient: {
    id: string;
    fullName: string;
    avatarUrl?: string | null;
  } | null;
  resource: {
    id: string;
    clinicId: string;
    name: string;
    avatarUrl?: string | null;
    type: string;
  };
  slot: {
    id: string;
    resourceId: string;
    startAt: string;
    endAt: string;
    status: string;
  } | null;
  documents: Array<{
    id: string;
    docType: string;
    fileName: string;
    mimeType: string;
    status: string;
    correctionReason: string | null;
    reviewVersion: number;
    reviewedBy: string | null;
    reviewedAt: string | null;
    createdAt: string;
  }>;
}

export interface ReceptionPatient {
  id: string;
  name: string;
  avatarUrl?: string | null;
  reference: string;
  contact: string | null;
  appointments: ReceptionVisit[];
  nextVisit: ReceptionVisit | null;
  latestActivity: VisitBookingStatus;
}

