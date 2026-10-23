# Dev 2–Dev 3 API Integration Contract

Updated: 22 October 2026. Read with the [confirmed workflow and decision register](DEV2_DEV3_BOOKING_WORKFLOW.md) and [sequence diagrams](DEV2_DEV3_BOOKING_SEQUENCES.md).

**Status labels:** **Current** means observed in source; **Required** means the team's confirmed target; **Proposal** is not approved or implemented. No new business policy is established by an example body below.

## 1. Cross-module rules

- **Required:** resource → availability → selected time → five-minute hold → booking information/documents → atomic submit → reception review.
- **Required:** authenticated identity supplies patient ID. Do not accept patient identity from a form field.
- **Required:** tokens remain private and out of URLs/logs. Access JWT and hold token are different credentials; the JWT identifies the user, while the hold token identifies a temporary slot claim.
- **Required:** final submission is one Dev 3 request and one shared SQL transaction. The browser must not independently call slot booking and booking submission.
- **Open:** exact DRAFT creation point, hold-to-booking binding, selected-slot persistence, save/update fields, concurrency/idempotency, and deadline boundary. See D1–D13 in the workflow document.

Direct API base is `http://localhost:3000`; Nginx base is `https://localhost/api`. Payloads currently use camelCase, despite older snake_case examples.

## 2. Current Dev 2 HTTP APIs

| Method and path | Current authentication | Current contract |
| --- | --- | --- |
| `GET /resources?status=ONLINE&page=1&pageSize=10&q=...` | Public | `{items, total, page, pageSize}`. Optional type/status/search/sort filters are validated |
| `GET /resources/:id` | Public | Resource record or 404 |
| `GET /resources/:id/slots?date=YYYY-MM-DD` | Public | Array of `{id, resourceId, startAt, endAt, status}` |
| `POST /slots/:id/hold` | Valid JWT | No body; 201 with `{id, status:"HELD", holdToken, holdExpiresAt}` |
| `POST /slots/:id/release` | Valid JWT | Body `{holdToken}`; matching owner/token/HELD required; 201 with `{id, status:"AVAILABLE"}` |
| `POST /slots/:id/book` | Valid JWT | Body `{holdToken}`; slot-only operation; 201 with `{id, status:"BOOKED"}`. Not the final patient submit action |

Current slot routes check JWT but do not add a patient-role guard. The patient journey uses a patient identity; do not describe a stricter Dev 2 role restriction as already implemented.

Resource `type` is `DOCTOR` or `MACHINE`. Booking types are `consultation` and `machine`, respectively. Dev 2 accepts string IDs; CreateBookingDto currently requires UUID format. Resolve this identifier contract before connecting all seeded/catalog resources.

### Availability and hold semantics

- The date filter uses the clinic's IANA timezone; timestamps are returned in UTC. Public responses do not currently provide the complete clinic-timezone metadata needed by a finished booking UI.
- Slot reads can contain non-AVAILABLE statuses and already-started intervals. Offer only eligible future availability; hold acquisition performs the authoritative validation.
- Expired HELD rows can be displayed as AVAILABLE before scheduled cleanup changes their stored state.
- Hold acquisition checks current schedule/duration/timezone eligibility, future start, resource ONLINE, and absence of linked bookings in a Serializable transaction.
- The hold lasts five minutes from server acquisition. Return `holdExpiresAt` to the UI; do not invent a fresh five-minute window upon receiving the response or refreshing the page.
- The current hold token is a 64-character lowercase hexadecimal string. Release/book DTOs validate this shape.
- Hold contention/ineligibility or P2034 returns 409; the client should refresh availability. Acquisition has no generic automatic retry loop.
- Release does not release an already BOOKED slot. Confirmation/cancellation are separate operations.

Example current hold response, with no real secrets:

```json
{
  "id": "SELECTED_SLOT_ID",
  "status": "HELD",
  "holdToken": "REDACTED_64_CHARACTER_HEX_TOKEN",
  "holdExpiresAt": "SERVER_RETURNED_ISO_TIMESTAMP"
}
```

The redacted token above is explanatory, not a value that passes validation.

## 3. Current Dev 3 APIs

All current routes below require patient-role JWT authentication.

| Method and path | Current request/response | New-workflow limitation |
| --- | --- | --- |
| `POST /booking` | Body `{resourceId, type}` → 201 DRAFT record, `slotId:null` | No hold fields or validation; no resource-existence/type-consistency check |
| `GET /booking/mine` | 200 owned bookings, newest first | No dedicated resume/binding recovery contract |
| `GET /booking/:id` | 200 owned booking, otherwise 404 | Does not include documents automatically; staff access is not implemented |
| `GET /booking/requirements?type=consultation` | 200 `{type, required:["ID"]}` | Current query only accepts `type`; adding resourceId/other keys is not supported |
| `GET /booking/requirements?type=machine` | 200 `{type, required:["ID","REFERRAL"]}` | Resource/insurance/follow-up conditions need agreement |
| `POST /booking/:id/documents` | Multipart `docType`, `file` → 201 metadata plus `url`, `expiresInSeconds:300` | Checks owned DRAFT, not active hold or hold association |
| `GET /booking/:id/documents` | 200 metadata array after ownership check | Retained uploads can be listed independently of hold state |
| `GET /booking/:id/documents/:docId` | 200 `{url, expiresInSeconds:300}` | URL is a temporary bearer capability, not a login/session token |
| `DELETE /booking/:id/documents/:docId` | 200 empty body after owned-DRAFT checks | Submission/edit synchronization is not yet integrated |

The global ValidationPipe rejects unknown fields. Sending `slotId`, `holdToken`, `patientId`, or booking information not present in CreateBookingDto to the existing create route is not an integration mechanism; it currently causes 400.

### Preserved document rules

PDF, JPEG, PNG and DOCX content detection, declared-MIME matching, a 10 MiB file limit, private MinIO storage, random object keys, five-minute signed previews, and booking/document ownership checks remain in effect. Expiry of a slot hold does not delete those objects or their metadata. SQL transactions do not include MinIO writes; incomplete uploads and upload/delete versus submit coordination require their own agreed protocol.

## 4. Existing transaction-compatible helper

**Current Dev 2 export:** SlotsModule exports SlotsService. A future BookingModule integration should import that module and inject the exported service, rather than providing a second SlotsService instance.

```ts
await slotsService.confirmForBooking(
  tx,
  selectedSlotId,
  booking.resourceId,
  patientId,
  holdToken,
);
```

| Argument | Caller responsibility |
| --- | --- |
| `tx` | Actual client supplied by Dev 3's Prisma transaction callback |
| `selectedSlotId` | Agreed selection, checked against the draft/hold association |
| `booking.resourceId` | Read from the server-owned draft; not blindly copied from the submit body |
| `patientId` | Verified JWT subject, checked against draft ownership |
| `holdToken` | Securely supplied/associated according to D2; never logged |

Current helper behavior:

- Requires a supplied transaction argument and resource ID; delegates to `book()` using that client and expected resource.
- Conditionally changes a slot from HELD to BOOKED only for the matching patient/token, unexpired hold, future start, matching resource, and ONLINE resource.
- Clears the hold owner/token/expiry fields on success; returns `{id, status:"BOOKED"}`.
- Returns 409 when conditional confirmation cannot succeed.
- Does not open/commit a transaction, check booking ownership, bind a hold to a booking ID, validate documents, persist the Booking, or emit a submission event.
- Checks expiration at the confirmation operation. Final-commit deadline semantics and existing holds after schedule edits remain D10 decisions; the helper currently does not revalidate the schedule at confirmation.

Dev 3 must allow any confirmation or booking-persistence error to escape the transaction callback so all its SQL changes roll back.

## 5. Target final submit: required behavior, proposed transport

**Required behavior:** validate an owned DRAFT, persisted required documents, agreed booking information, and valid associated hold; confirm the slot and change that same draft to SUBMITTED together. Do not create an unrelated second Booking for the same patient action.

`POST /booking/:id/submit` is the planned route in the Dev 3 assignment. It does not currently exist. The exact payload, response and error taxonomy remain unapproved.

**Proposal for discussion only**, if the team chooses to submit the raw hold token from limited client memory:

```json
{
  "slotId": "SELECTED_SLOT_ID",
  "holdToken": "REDACTED_HOLD_TOKEN"
}
```

Do not implement this example without resolving the association/recovery decisions. It must not authorize use of any same-user hold against any same-resource draft merely because those two checks pass. Patient/resource IDs and target status should be derived by the server, not accepted as authority from this body. An idempotency key may be needed, but its header/body placement and retention are undecided.

### Transaction responsibilities

1. Load/validate the owned draft, information and persisted document completeness using the agreed consistency/locking strategy.
2. Verify the hold-to-draft association and server deadline under the chosen policy.
3. Call Dev 2's helper with the same `tx`.
4. Persist the draft's final `slotId` and `status: SUBMITTED` under conditional/invariant checks that prevent competing submissions.
5. Commit all changes, or roll them all back.
6. Only after commit, return the agreed success representation and perform agreed notification/reception handoff. Lost response/event delivery handling still needs a policy.

Serializable isolation plus conditional updates is a **proposal**, not a settled guarantee. A transaction alone does not define idempotency or eliminate every same-user/multi-draft race; assess unique constraints, lock/read sets and retries jointly.

### Failure contract to finalize

| Situation | Current fact | Target decision |
| --- | --- | --- |
| Missing/invalid JWT | Existing guards return 401 | Preserve authentication requirement |
| Another patient's draft | Existing reads return 404 | Preserve owner privacy in submit/binding paths |
| Invalid/missing documents | Upload/checklist validation exists; submit does not | Define completeness statuses and final error shape/code |
| Expired, wrong-owner, wrong-token, wrong-resource hold | Helper returns 409 on failed conditional update | Keep rollback; define user-facing reason codes without exposing secrets |
| Draft was already submitted | No submit handler | Decide idempotent success versus explicit conflict, including different payloads |
| P2034 or concurrent document/slot change | Hold handles P2034; no submit policy exists | Decide bounded retry versus refresh/retry response; preserve all-or-nothing SQL state |
| Successful commit but response lost | No recovery contract | Read actual booking state; do not acquire a second confirmed booking blindly |

If submission fails because the hold expired, saved draft fields and completed uploads remain. A new hold must be obtained before the next submission attempt. Do not emit booking cancellation/rejection or delete attachments for this case.

## 6. Contract sign-off checklist

- [ ] Dev 2/3 agree DRAFT timing, binding, tentative slot storage and slot replacement rules.
- [ ] Dev 3/product agree information fields and resource-derived document conditions.
- [ ] Dev 2/3 agree deadline semantics, concurrency invariants and retries.
- [ ] Frontend agrees countdown, upload-in-flight, refresh/multi-tab and lost-response UX.
- [ ] Dev 3/4/5 agree document-status completeness, post-commit events and review handoff.
- [ ] Dedicated-database tests verify rollback, expiry retention, double submit and cross-draft token use before API status is marked delivered.
