export type ReviewFilter =
  | "all"
  | "needs-review"
  | "in-review"
  | "waiting"
  | "ready"
  | "completed";

export const REVIEW_FILTERS: Array<{
  labelKey: string;
  value: ReviewFilter;
}> = [
  { labelKey: "reviews.filters.all", value: "all" },
  { labelKey: "reviews.filters.needsReview", value: "needs-review" },
  { labelKey: "reviews.filters.inReview", value: "in-review" },
  { labelKey: "reviews.filters.waiting", value: "waiting" },
  { labelKey: "reviews.filters.ready", value: "ready" },
  { labelKey: "reviews.filters.completed", value: "completed" },
];

export interface ReviewRequest {
  id: string;
  reference: string;
  patientName: string;
  initials: string;
  resourceName: string;
  appointmentTime: string;
  status: "Submitted" | "In review";
  workflow: Exclude<ReviewFilter, "all">;
  documentNote: string;
  checkedDocuments: number;
  totalDocuments: number;
  submittedAgo: string;
}

export const REVIEW_REQUESTS: ReviewRequest[] = [
  {
    id: "review-1",
    reference: "SH-0930",
    patientName: "Lina Mansouri",
    initials: "LM",
    resourceName: "Youssef Talai",
    appointmentTime: "7 Nov · 09:30",
    status: "In review",
    workflow: "waiting",
    documentNote: "Waiting for a clearer identity copy",
    checkedDocuments: 0,
    totalDocuments: 1,
    submittedAgo: "Sent 42 min",
  },
  {
    id: "review-2",
    reference: "SH-1015",
    patientName: "Omar Bennani",
    initials: "OB",
    resourceName: "ECG Machine",
    appointmentTime: "7 Nov · 10:15",
    status: "In review",
    workflow: "in-review",
    documentNote: "Required documents need review",
    checkedDocuments: 0,
    totalDocuments: 2,
    submittedAgo: "Sent 38 min",
  },
  {
    id: "review-3",
    reference: "SH-1030",
    patientName: "Meryem Alaoui",
    initials: "MA",
    resourceName: "Ultrasound Machine",
    appointmentTime: "7 Nov · 10:30",
    status: "Submitted",
    workflow: "needs-review",
    documentNote: "Medical referral missing",
    checkedDocuments: 0,
    totalDocuments: 1,
    submittedAgo: "Sent 34 min",
  },
  {
    id: "review-4",
    reference: "SH-1100",
    patientName: "Nadia El Amrani",
    initials: "NE",
    resourceName: "Abderrahmane Abdoullah",
    appointmentTime: "7 Nov · 11:00",
    status: "Submitted",
    workflow: "ready",
    documentNote: "All required documents checked",
    checkedDocuments: 1,
    totalDocuments: 1,
    submittedAgo: "Sent 21 min",
  },
];
