# Dev2 slots checkpoint for Dev3

Updated: 15 October 2026. Source branch: `dev2-HMSTRX`.

This is a working integration checkpoint, not completion of all B4 work. The same NestJS application and database host both domains. Dev2 owns resource/schedule/slot rules; Dev3 owns Booking and Document rules.

## Delivery and integration

This checkpoint activates the existing admin generation endpoint, synchronizes one resource's selected week, and preserves protected rows. Earlier commits on this branch contain the calculator, Clinic timezone migration, Schedule CRUD, resource APIs, and hold/release/book operations. Take the branch history and dependencies into account; the three changed generation files alone are not a standalone package.

Remote Dev3 inspected after fetch: `origin/Dev3_(davidAeolus)` at `cd05116`. It contains `POST /booking`, `GET /booking/mine`, and owner-scoped `GET /booking/:id`. Draft creation sets `slotId: null`; this agrees with acquiring the temporary hold after documents are complete. No Submit implementation was found in that service.

Two merge concerns need coordination:

- Dev3's `CreateBookingDto.resourceId` uses `@IsUUID()`. Dev2 accepts string resource IDs, and some seed IDs are not UUIDs. Agree on nonempty-string validation with resource existence checks, or use UUID-created fixtures during integration. The test resource below is a UUID.
- Dev3's schema still has string Resource/Slot statuses and no Clinic timezone, Schedule model, or hold fields. Reconcile schema and migration histories deliberately; do not overwrite either schema or run reset against a shared database. This checkpoint adds no new schema migration, but its earlier branch dependencies do.

## APIs Dev3 consumes

| Request | Auth | Contract |
| --- | --- | --- |
| `GET /resources?status=ONLINE&page=1&pageSize=10` | Public | `{ items, total, page, pageSize }`; Resource types `DOCTOR` / `MACHINE`; camelCase fields. |
| `GET /resources/:id` | Public | Resource details; missing resource 404. |
| `GET /resources/:id/slots?date=YYYY-MM-DD` | Public | Array of `{ id, resourceId, startAt, endAt, status }`, sorted by start. Contains several statuses and may contain past rows. |
| `POST /slots/:id/hold` | Patient JWT in booking flow | No body. Returns `{ id, status: HELD, holdToken, holdExpiresAt }`; five-minute hold; unavailable or ineligible slot 409. |
| `POST /slots/:id/release` | Same owner's JWT | Body `{ "holdToken": "..." }`; returns AVAILABLE; failed owner/token/state check 403. |
| `POST /slots/:id/book` | Same owner's JWT | Same token body; checks HELD, owner, token, expiry, ONLINE resource; returns BOOKED or 409. Slot-only operation, not final Booking integration. |

POST success is currently 201. Missing/invalid authentication is 401; DTO validation may return 400. Keep hold tokens out of URLs and logs. Do not send the patient ID in the request body: identity comes from the JWT.

Only offer future AVAILABLE slots to the patient. Availability is a snapshot; hold is the authoritative claim. Refresh on 409. Expired holds can be displayed as AVAILABLE before cleanup updates the stored row.

### Request examples for Dev3

Use a local base URL such as `http://localhost:3000`. Replace IDs and tokens with actual responses. These examples describe current endpoints; they do not create a final submitted Booking.

```http
GET /resources?status=ONLINE&page=1&pageSize=10
GET /resources/RESOURCE_ID
GET /resources/RESOURCE_ID/slots?date=2026-10-19
```

After the patient finishes documents and selects a future AVAILABLE interval:

```http
POST /slots/SLOT_ID/hold
Authorization: Bearer PATIENT_ACCESS_TOKEN
```

No body. Example response, with placeholders for temporary secrets and dates:

```json
{
  "id": "SLOT_ID",
  "status": "HELD",
  "holdToken": "RETURNED_64_CHARACTER_HEX_TOKEN",
  "holdExpiresAt": "SERVER_RETURNED_ISO_TIMESTAMP"
}
```

If the patient changes their mind, release the hold using the same identity:

```http
POST /slots/SLOT_ID/release
Authorization: Bearer PATIENT_ACCESS_TOKEN
Content-Type: application/json

{ "holdToken": "RETURNED_64_CHARACTER_HEX_TOKEN" }
```

The standalone status-confirmation endpoint accepts the same body:

```http
POST /slots/SLOT_ID/book
Authorization: Bearer PATIENT_ACCESS_TOKEN
Content-Type: application/json

{ "holdToken": "RETURNED_64_CHARACTER_HEX_TOKEN" }
```

Its success is `{ "id": "SLOT_ID", "status": "BOOKED" }`. Use this only for slot-layer testing until joint Submit integration is delivered. It does not create or submit Dev3's Booking. Do not call it independently from the production booking wizard's final Submit action.

For Dev3's existing draft endpoint, a MACHINE maps to Booking type `machine`, while a DOCTOR maps to `consultation`:

```http
POST /booking
Authorization: Bearer PATIENT_ACCESS_TOKEN
Content-Type: application/json

{ "resourceId": "UUID_RESOURCE_ID", "type": "machine" }
```

This draft route is on Dev3's branch, not implemented by the Dev2 checkpoint. Keep `slotId` null while drafting and uploading documents; the future atomic Submit action attaches the held slot.

Timestamps are UTC (`Z`). Display them using the clinic IANA timezone, never a fixed offset. **Current limitation:** the public listing's date filter still uses UTC day boundaries, not clinic-local boundaries. Resource and slot listing responses do not currently include clinic timezone metadata. Calendar acceptance remains pending that fix and an agreed metadata contract.

## Admin generation: one operation

`POST /resources/:resourceId/slots/generate`, admin JWT, body:

```json
{ "weekStart": "2026-10-19" }
```

Monday is required. The server loads the resource's current schedules, duration, and Clinic timezone. It calculates future slots and loads stored intervals overlapping the clinic-local Monday-to-next-Monday range.

- Exact free matches retain their IDs.
- Obsolete future AVAILABLE slots can be deleted only if they have no linked Bookings and lie entirely inside the selected week.
- Already-started slots, HELD, BOOKED, BLOCKED, linked-booking rows, and cross-week rows are preserved.
- New intervals are skipped if they overlap retained rows or another accepted new interval.
- Deletion and insertion use one Serializable transaction. P2034 retries the complete operation up to three total attempts. A deletion-count mismatch rolls back and returns 409; it is not automatically retried. Other database errors, including P2002, are not custom-retried.

There is no separate Regenerate endpoint. Generate now synchronizes availability; it can remove stale free slot IDs. Clients must reload availability and handle a stale slot selection.

For example, if all times are future, changing a 20-minute schedule from 09:00-10:00 to 11:00-12:00 removes the two old AVAILABLE rows, preserves a BOOKED 09:20-09:40 row, and creates three new rows. Counts: created 3, deleted 2, kept 0, protected 1, existing 0, conflicts 0. The old booked appointment is not moved. Repeating Generate keeps the three free new rows and creates/deletes zero.

Current response fields:

```json
{
  "resourceId": "RESOURCE_ID",
  "weekStart": "2026-10-19",
  "weekEnd": "2026-10-25",
  "timezone": "Africa/Casablanca",
  "created": 0,
  "deleted": 1,
  "kept": 2,
  "protected": 1,
  "existing": 2,
  "conflicts": 2
}
```

`kept` counts matching unprotected stored rows. `protected` counts rows retained for safety. `existing` counts desired candidates already matched by stored rows; it can overlap conceptually with the other counters. `conflicts` counts skipped desired intervals. It is not the number of affected patients. `needsReview` is not implemented yet. A preserved BOOKED row can remain outside current work hours without a dedicated review entry.

## Final Submit is still a joint dependency

Dev3 should continue drafts, documents, ownership checks, and reads. Do not use two frontend requests to perform final submission and slot confirmation.

The agreed target remains:

```text
Draft + documents complete
  -> select fresh availability
  -> acquire five-minute hold
  -> ONE Submit request to Dev3
  -> ONE database transaction:
       validate draft, documents, patient, Slot/Resource match
       confirm held Slot using Dev2 rules and the same tx
       change Booking to SUBMITTED and persist slotId
  -> commit both, or roll back both
```

Dev2's current `book()` uses the global Prisma service. A confirmation helper accepting Dev3's transaction client is still pending. It must include a fresh future-start check and Resource matching. The standalone route changes Slot status but creates no Booking. Cancellation/rejection restoration is also pending; temporary hold release cannot release a BOOKED slot.

## Verification and known gaps

Fresh checks for this delivery: `npm run build` passed; `npm test -- --runInBand` passed 10 suites / 59 tests. The first test run was blocked by sandbox socket permissions; the rerun outside the sandbox passed. These are existing tests, not dedicated automated generation coverage. The real-database concurrency suite was not run for this delivery.

User-run Postman checks demonstrated initial creation, repeated generation without extra rows, replacement after changed hours, BOOKED preservation, overlapping-candidate rejection, HELD preservation, and removal after an obsolete hold expired. No raw access or hold tokens are included here.

Local fixture, if using the same development database: Resource `115f0591-7271-46e3-acc5-7607648ddeeb`, Clinic `clinic-main`, MACHINE, duration 30. Last reported state for 19 October: a BOOKED interval 11:20-11:40 and two AVAILABLE intervals 15:00-16:00. Fixture IDs and states are local and may change. Login/register through Dev1; no shared password is embedded in this guide.

Still pending before B4 completion:

- `needsReview` and correct distinction between outside working hours and a changed slot grid.
- Clinic-local listing date boundaries and timezone metadata.
- Booking confirmation and restoration helpers using the caller transaction.
- Closing the schedule-save-to-Generate gap: current hold/book operations do not validate current schedules, so stale free slots may still be claimed before synchronization. No pause/version mechanism has been implemented.
- Dedicated tests for linked Booking rows, past/BLOCKED slots, timezone transitions, concurrent generation, generation versus hold/book, and rollback failures.
- Fresh creation-time eligibility review for candidates calculated earlier in a long operation; conditional deletion already captures a newer time.
- Removal of the unused `loadOverlappingSlots()` helper after final review.

Older guides and the existing lifecycle HTML may describe separate regeneration. This delivery uses the single Generate decision above; those older documents are not the current synchronization contract.
