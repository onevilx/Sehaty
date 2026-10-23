# Dev 3 — Booking & Documents — Full Build Guide

> **Current booking agreement — 22 October 2026:** [Hold-before-information/documents workflow](../backend/docs/DEV2_DEV3_BOOKING_WORKFLOW.md), [API contract](../backend/docs/DEV2_DEV3_BOOKING_API_CONTRACT.md), and [sequence diagrams](../backend/docs/DEV2_DEV3_BOOKING_SEQUENCES.md). The patient holds a selected time for five minutes before completing information and uploads. Exact empty-DRAFT creation, token binding, slot changes, countdown recovery and retry policies remain unconfirmed. Original build-week labels below are development planning, not the patient runtime order.

> **Your mission:** let a patient build a booking step by step, upload the required documents, and submit it for review.
> **You own:** the booking wizard, the dynamic document-requirements rules, secure file upload/management, and the patient dashboard.
> **Points you earn for the team:** File upload & management (Minor, 1). You also produce the `bookings` data that makes the real-time, chat, and notification majors real.
> **You sit in the middle:** you *consume* Dev 2's catalog and *hand off* to Dev 4's reception. Get your booking object shape right and everything downstream flows.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the logged-in PATIENT id + auth guard
   Dev 2 gives YOU: resources + slots (to pick) + the /hold /book lock
   Dev 5 gives YOU: the file storage (MinIO) running in docker + design system + i18n

   YOU (Dev 3)  →  give Dev 4: the SUBMITTED booking + its documents (to review in chat)
                →  give Dev 4: a way to change the booking's status after review
                →  give Dev 5: an event every time a booking is created / submitted (to notify)
```

**Golden rule:** you write only to `bookings` and `documents`. Dev 4 does **not** edit your table directly — they call *your* status endpoint (see §3.3, the single most important contract in this whole project).

---

## 1. What you OWN

### Your database tables
`bookings`, `documents`.

### Your backend endpoints
```
GET  /booking/requirements        (what docs are needed for this booking type)
POST /booking                     (create a DRAFT booking)
POST /booking/:id/documents       (upload a file)
GET  /booking/:id/documents/:docId
DELETE /booking/:id/documents/:docId
POST /booking/:id/submit          (DRAFT → SUBMITTED, hands off to Dev 4)
GET  /booking/mine                (patient dashboard list)
GET  /booking/:id                 (single booking — also used by Dev 4, staff-readable)
PATCH /booking/:id/status         (Dev 4 calls this — see §3.3)
```

### Your frontend pages
`/book` (the multi-step wizard), `/booking/[id]` (status + documents + live ETA area), `/dashboard` (patient's list of bookings).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 2** | `GET /resources`, `GET /resources/:id/slots`, `POST /slots/:id/hold\|book`, `/periods/capacity` | **Mock these** with a hard-coded JSON list of 2 doctors + 1 machine and fake slots. Build the whole wizard against the mock, then flip to real. |
| **Dev 1** | Auth guard + current patient id | Mock `GET /users/me` returning a fixed patient. |
| **Dev 5** | **MinIO** (or Supabase Storage) running in docker-compose + bucket credentials | You can't upload without storage. Ask Dev 5 for this in **Week 0** — it's a Week‑0 infra item. |
| **Dev 5** | Design system + i18n | Plain HTML first. |

> Because Dev 2 is your biggest dependency, **agree on the resource + slot JSON shape with Dev 2 on day one** and mock it. This is what lets you build in parallel instead of waiting.

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 The booking object (Dev 4 and Dev 5 both read this)
```json
{
  "id": "bk-1",
  "patient_id": "user-uuid",
  "resource_id": "res-1",
  "slot_id": "slot-1",
  "type": "consultation",
  "status": "SUBMITTED",
  "period": null,
  "qr_token": "QR-abc123",
  "created_at": "2026-07-15T08:00:00Z"
}
```
Status lifecycle: `DRAFT → SUBMITTED → IN_REVIEW → APPROVED → IN_QUEUE → IN_PROGRESS → DONE` (or `REJECTED`, `CANCELLED`).

### 3.2 `GET /booking/:id` + its documents → Dev 4 (reception review)
When a receptionist opens a case, they call your `GET /booking/:id` and `GET /booking/:id/documents/...` to see what the patient uploaded. Return the booking + a document list:
```json
{ "booking": { ...as above... },
  "documents": [
    { "id": "doc-1", "doc_type": "ID", "file_name": "id.pdf", "status": "UPLOADED", "url": "https://.../signed" }
  ] }
```
Use **signed/temporary URLs** so only the reviewer can open the file.

### 3.3 ⚠️ `PATCH /booking/:id/status` → Dev 4 (THE key contract)
Dev 4 runs the review workflow, but **you own the `bookings` table**, so Dev 4 changes status by calling *you*, not by writing your table:
```
PATCH /booking/:id/status   body: { "status": "APPROVED" }   (staff only)
```
Your endpoint enforces **legal transitions only** (e.g. you can't go `DRAFT → DONE`). Agree this with Dev 4 in Week 0 and write down which statuses each of you sets:
- **You set:** `DRAFT`, `SUBMITTED` (and `CANCELLED` by the patient).
- **Dev 4 sets (via your endpoint):** `IN_REVIEW`, `APPROVED`, `REJECTED`, `IN_QUEUE`, `IN_PROGRESS`, `DONE`.

### 3.4 Events → Dev 5 (notifications)
Whenever a booking is created, submitted, or its status changes, **emit an internal event** Dev 5 listens for:
```json
{ "type": "booking.submitted", "user_id": "user-uuid", "booking_id": "bk-1", "resource_id": "res-1" }
```
Use NestJS's built-in `EventEmitter`. Dev 5 turns these into notifications — you don't build the notification, you just fire the event.

---

## 4. Pages — screen by screen

| Page | Route | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Booking wizard | `/book` | Patient | Search/resource details → availability → select exact date/time → five-minute hold → information/docs → atomic submit | Dev 2's picker + `GET /booking/requirements` + `POST /booking` + `/documents` + `/submit` |
| Booking detail | `/booking/[id]` | Patient | status timeline, uploaded docs, and the live ETA panel (Dev 4 fills the ETA) | `GET /booking/:id` |
| Patient dashboard | `/dashboard` | Patient | list of my bookings + statuses + "Book" button | `GET /booking/mine` |

---

## 5. API — endpoint by endpoint

**Current `GET /booking/requirements?type=machine`** returns `{type, required}`. It currently accepts only `type`; a resource-specific query contract is not implemented. Original scope ideas below must be distinguished from the two current type-based rules:
| Booking type | Required docs |
|---|---|
| Doctor consultation | ID |
| Machine test | ID + referral/prescription |
| Insured visit (not implemented; confirm conditions) | Proposed insurance card |
| Follow-up (not implemented; confirm conditions) | Proposed previous summary |

**Current `POST /booking`** creates a DRAFT from `{resourceId, type}` with `slotId: null`; it does not acquire/check a hold or generate a QR token. The new patient flow acquires the Dev 2 hold before information/docs. The exact point of empty-draft creation and secure hold association must be agreed before changing this endpoint. QR timing is outside this workflow agreement.

**`POST /booking/:id/documents`** → the **file upload module**. On the server you must:
- Accept **PDF / DOCX / images** only.
- **Sniff the real MIME type** (read the file's magic bytes) — don't trust the file extension.
- Enforce a **size limit**.
- Store the file in **MinIO** (private); keep only the file key + metadata in `documents`.
- Return a signed URL for preview.

**Planned `POST /booking/:id/submit`** must validate owned draft information, persisted required documents and the associated unexpired hold, then atomically confirm Slot HELD → BOOKED and Booking DRAFT → SUBMITTED with the same Prisma transaction. It is not implemented yet. Post-commit event/reception delivery and duplicate-submit responses need the agreed contract. If the hold expires without success, keep saved draft information and documents and require a new hold before retrying.

---

## 6. Your database tables in detail

```
bookings:  id, patient_id (Dev 1 user), resource_id (Dev 2 resource), slot_id (Dev 2 slot),
           type('consultation'|'machine'), status(the lifecycle above),
           period('MORNING'|'AFTERNOON'|'EVENING'|null), qr_token, created_at
documents: id, booking_id→bookings, doc_type, file_url(the storage key),
           file_name, mime_type, status('UPLOADED'|'APPROVED'|'REJECTED'), created_at
```

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for `bookings` + `documents`; agree the resource/slot shape with **Dev 2**, the status contract with **Dev 4**, and ask **Dev 5** for MinIO. Mock Dev 2's endpoints.

**Weeks 3–5 (Booking + Validation):**
- [ ] Booking wizard steps 1–3 against Dev 2's picker.
- [ ] `GET /booking/requirements` dynamic checklist.
- [ ] Secure upload (MIME sniff + size + private storage + delete + preview + progress bar).
- [ ] `POST /submit` + emit `booking.submitted`.
- [ ] `GET /booking/:id` + documents for Dev 4.
- [ ] `PATCH /booking/:id/status` for Dev 4.
- [ ] **Milestone: a booking goes from built → uploaded → submitted.**

**Weeks 8–9:** i18n + RTL check on the wizard, delete-document flow polish, dashboard polish.

---

## 8. Beginner tips & gotchas

- **File upload is where security bugs live** — this is the module evaluators poke hardest. Validate on the **server**, not just the browser. Sniff MIME by content. Cap the size. Store privately with owner-only access.
- **Never store the raw file in the database** — store it in MinIO and keep only the key + metadata.
- **A multi-step wizard is just state.** Keep the in-progress booking in React state (or a DRAFT row); only `submit` at the end. Don't over-engineer with a state library.
- **The status contract with Dev 4 is the thing that breaks teams.** Decide it in Week 0 and write it down: who sets which status. If both of you write the `bookings` table, you'll get race conditions and confusion.
- **Signed URLs** for documents keep patient files private — don't return public links.

---

## 9. Definition of done (your part)
A patient can build a booking, see the right document checklist, upload/preview/delete files securely, and submit. Dev 4 can read the submitted booking + documents and move it through its statuses via your endpoint. Dev 5 receives your events. When reception can review a real booking end to end, you're done.