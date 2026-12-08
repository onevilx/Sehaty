export interface PatientBooking {
  id: string;
  resourceId: string;
  type: string;
  reason: string | null;
  rejectionReason?: string | null;
  status: string;
  createdAt: string;
  slot: { startAt: string; endAt: string } | null;
}

export interface PatientDocument {
  id: string;
  docType: string;
  fileName: string;
  mimeType: string;
  status: string;
  createdAt?: string;
  correctionReason?: string | null;
  reviewVersion?: number;
  deleting?: boolean;
}

export interface BookingDocumentGroup {
  booking: PatientBooking;
  documents: PatientDocument[];
}

