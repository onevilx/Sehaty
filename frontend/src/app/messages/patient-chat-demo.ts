import type { PatientBooking } from "../appointments/types";
import type { ChatMessage } from "../reception/chat-types";

export const DEMO_PATIENT_ID = "demo-patient";

function relativeDate(daysFromToday: number, hour: number, minute: number) {
  const date = new Date();
  date.setDate(date.getDate() + daysFromToday);
  date.setHours(hour, minute, 0, 0);
  return date.toISOString();
}

export const DEMO_PATIENT_BOOKINGS: PatientBooking[] = [
  {
    id: "demo-care-youssef",
    resourceId: "demo-resource-youssef",
    type: "consultation",
    reason: "Document review",
    status: "SUBMITTED",
    createdAt: relativeDate(0, 9, 18),
    slot: null,
  },
  {
    id: "demo-care-abderrahmane",
    resourceId: "demo-resource-abderrahmane",
    type: "consultation",
    reason: "Follow-up visit",
    status: "IN_REVIEW",
    createdAt: relativeDate(-1, 15, 10),
    slot: null,
  },
  {
    id: "demo-care-ultrasound",
    resourceId: "demo-resource-ultrasound",
    type: "machine",
    reason: "Ultrasound",
    status: "DONE",
    createdAt: relativeDate(-15, 10, 30),
    slot: {
      startAt: relativeDate(-15, 10, 30),
      endAt: relativeDate(-15, 11, 0),
    },
  },
];

export const DEMO_RESOURCE_NAMES: Record<string, string> = {
  "demo-resource-youssef": "Youssef Talai",
  "demo-resource-abderrahmane": "Abderrahmane Abdoullah",
  "demo-resource-ultrasound": "Ultrasound Machine",
};

export const DEMO_CONVERSATION_PREVIEWS: Record<
  string,
  { preview: string; latestAt: string }
> = {
  "demo-care-youssef": {
    preview: "You: I’ll check the file and reply here.",
    latestAt: relativeDate(0, 9, 18),
  },
  "demo-care-abderrahmane": {
    preview: "Reception: We’ll update you here after the review.",
    latestAt: relativeDate(-1, 15, 10),
  },
  "demo-care-ultrasound": {
    preview: "Reception: Your uploaded files are still in your visit.",
    latestAt: relativeDate(-15, 10, 30),
  },
};

export const DEMO_CHAT_MESSAGES: Record<string, ChatMessage[]> = {
  "demo-care-youssef": [
    {
      id: "demo-doc-request",
      bookingId: "demo-care-youssef",
      sessionId: "demo-session-youssef",
      senderId: "demo-reception",
      text: "Identity document\nReason · The image is blurry.",
      kind: "doc_request",
      sentAt: relativeDate(0, 9, 16),
    },
    {
      id: "demo-patient-reply",
      bookingId: "demo-care-youssef",
      sessionId: "demo-session-youssef",
      senderId: DEMO_PATIENT_ID,
      text: "I’ll check the file and reply here.",
      kind: "text",
      sentAt: relativeDate(0, 9, 18),
    },
  ],
  "demo-care-abderrahmane": [
    {
      id: "demo-review-update",
      bookingId: "demo-care-abderrahmane",
      sessionId: "demo-session-abderrahmane",
      senderId: "demo-reception",
      text: "We received your request. We’ll update you here after the review.",
      kind: "text",
      sentAt: relativeDate(-1, 15, 10),
    },
  ],
  "demo-care-ultrasound": [
    {
      id: "demo-completed-update",
      bookingId: "demo-care-ultrasound",
      sessionId: "demo-session-ultrasound",
      senderId: "demo-reception",
      text: "Your visit is complete. Your uploaded files remain available in the appointment.",
      kind: "text",
      sentAt: relativeDate(-15, 10, 30),
    },
  ],
};

