# Dev2 slots checkpoint for Dev3

> **Workflow update — 22 October 2026:** [The new agreement](DEV2_DEV3_BOOKING_WORKFLOW.md) supersedes Documents Before Hold. Read the [API contract](DEV2_DEV3_BOOKING_API_CONTRACT.md) and [sequence diagrams](DEV2_DEV3_BOOKING_SEQUENCES.md). The capability/test/branch notes below remain historical evidence; they do not prove the new integration is delivered. Exact draft creation and hold binding remain undecided.

Updated: 17 October 2026. Source branch: `dev2-HMSTRX`.

This is a working integration checkpoint, not completion of all B4 work. The same NestJS application and database host both domains. Dev2 owns resource/schedule/slot rules; Dev3 owns Booking and Document rules.

## Delivery and integration

This checkpoint activates the existing admin generation endpoint, synchronizes one resource's selected week, and preserves protected rows. Earlier commits on this branch contain the calculator, Clinic timezone migration, Schedule CRUD, resource APIs, and hold/release/book operations. Take the branch history and dependencies into account; the three changed generation files alone are not a standalone package.

Remote Dev3 inspected after fetch: `origin/Dev3_(davidAeolus)` at `cd05116`. It contains `POST /booking`, `GET /booking/mine`, and owner-scoped `GET /booking/:id`. Draft creation sets `slotId: null`. The updated patient flow acquires a hold before information and document entry; exact draft creation timing and tentative slot association still need agreement. No Submit implementation was found in that service.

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

Only offer future AVAILABLE slots to the patient. Availability is a snapshot; hold is the authoritative claim. Refresh on 409. Expired holds can be displayed as AVAILABLE before cleanup updates the stored row. New hold acquisition now checks that the entire interval exactly matches the current schedule, duration and Clinic timezone. Expired-hold recovery, current-schedule validation and claiming use one Serializable transaction. Slots with any linked Booking are not claimable. A P2034 abort returns 409 and requires the client to refresh/retry; hold does not automatically retry.

### Request examples for Dev3

Use a local base URL such as `http://localhost:3000`. Replace IDs and tokens with actual responses. These examples describe current endpoints; they do not create a final submitted Booking.

```http
GET /resources?status=ONLINE&page=1&pageSize=10
GET /resources/RESOURCE_ID
GET /resources/RESOURCE_ID/slots?date=2026-10-19
```

After selecting a future AVAILABLE interval, acquire this hold **before** the patient completes booking information and documents:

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

This draft route is on Dev3's branch, not implemented by the Dev2 checkpoint. Current code sets `slotId` null but does not associate or validate a hold. The new journey is hold → information/documents → submit. Whether tentative selection belongs in another field/record, and exactly when the empty draft is created, remain team decisions; do not attach a draft to Slot without considering Dev2's linked-booking hold restriction.

Timestamps are UTC (`Z`). Display them using the clinic IANA timezone, never a fixed offset. The public listing's date filter now means the Clinic's local date. It selects starts at or after local midnight and before the next local midnight, with both boundaries converted to UTC. Resource and slot listing responses do not currently include clinic timezone metadata. A timezone metadata contract and boundary verification remain pending. Invalid Clinic timezone/date returns 400; missing Resource returns 404.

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

`kept` counts matching unprotected stored rows. `protected` counts rows retained for safety. `existing` counts desired candidates already matched by stored rows; it can overlap conceptually with the other counters. `conflicts` counts skipped desired intervals. It is not the number of affected patients. The product owner excluded `needsReview` from the MVP. A preserved BOOKED row can remain outside current work hours without a dedicated review entry.

## Final Submit is still a joint dependency

Dev3 should reuse drafts, private documents, ownership checks, and reads. Hold expiry preserves saved draft information and completed uploads; a failed expired submission needs a new hold. Do not use two frontend requests to perform final submission and slot confirmation. See the new decision register before implementing binding or reselection.

The updated target order is confirmed; draft timing, binding, retry and deadline details remain unresolved:

```text
Search -> resource details -> fresh availability -> select time
  -> acquire five-minute hold
  -> complete/save booking information and upload required documents
     (DRAFT must exist before upload; exact creation timing/binding TBD)
  -> ONE Submit request to Dev3 before expiry
  -> ONE database transaction:
       validate draft, documents, patient, Slot/Resource match
       confirm held Slot using Dev2 rules and the same tx
       change Booking to SUBMITTED and persist slotId
  -> commit both, or roll back both
```

`SlotsModule` now exports `SlotsService`. Dev3 imports `SlotsModule` into its module and injects `SlotsService`; it must not register another independent service instance. The shared helper is implemented with this exact argument order:

```ts
await this.slotsService.confirmForBooking(
  tx,
  selectedSlotId,
  booking.resourceId,
  patientId,
  holdToken,
);
```

Dev3 must obtain `tx` from its existing Prisma transaction, `booking.resourceId` from the owned draft loaded by the server, and `patientId` from verified identity. The helper requires a transaction and Resource ID, then reuses the conditional `book()` operation with both. It checks owner/token, HELD, expiry, future start, matching Resource and ONLINE status; it clears hold data on success. It does not open or commit a transaction, validate documents, or save the Booking. Let errors escape the transaction callback so Slot and Booking changes roll back together. Submit integration, duplicate-submit handling and real-database rollback verification remain Dev2/Dev3 delivery gates.

The standalone `/slots/:id/book` route remains Slot-only and creates no Booking. Cancellation/rejection restoration is also pending; temporary hold release cannot release a BOOKED slot. Existing holds acquired before a schedule edit remain protected: the current confirmation operation does not revalidate the schedule. Agree this behavior with Dev3 rather than assuming new-hold validation revokes existing holds.

## Verification and known gaps

The previous generation checkpoint passed `npm run build` and 10 suites / 59 tests. Those test results predate the current hold/confirmation/local-date changes. Automated tests are explicitly deferred by the product owner for this checkpoint; do not report the old 59-test result as current verification. Existing hold tests need transaction/current-schedule mocks, local-listing tests need Clinic timezone fixtures, and the database hold-concurrency fixture needs real schedules. Those updates and database transaction/concurrency checks are pending.

User-run Postman checks demonstrated initial creation, repeated generation without extra rows, replacement after changed hours, BOOKED preservation, overlapping-candidate rejection, HELD preservation, and removal after an obsolete hold expired. New checks demonstrated rejection of an old slot after saving changed hours without Generate, subsequent synchronization, successful holding of a valid new slot, and release. Simultaneous operations, duration-change rejection, local-day boundaries, and joint Booking rollback have not been verified in this checkpoint. No raw access or hold tokens are included here.

Local fixture, if using the same development database: Resource `115f0591-7271-46e3-acc5-7607648ddeeb`, Clinic `clinic-main`, MACHINE, duration 30. Last reported state for 19 October: a BOOKED interval 11:20-11:40 and two intervals 17:00-18:00. The 17:00-17:30 hold was subsequently released. Fixture IDs and states are local and may change. Login/register through Dev1; no shared password is embedded in this guide. Old seed-only Slots without matching recurring schedules now fail new-hold validation; create schedules and run Generate for fresh fixtures.

Still pending before B4 completion:

- Clinic timezone metadata in public read contracts and local-day boundary verification.
- Dev3 Submit integration with the implemented confirmation helper, duplicate-submit handling, and joint rollback verification.
- Cancellation/rejection restoration policy and helper using the caller transaction.
- Verify new-hold schedule validation under simultaneous edits, duration changes and timezone changes. Existing HELD reservations remain protected; their final-confirmation policy must be agreed.
- Dedicated tests for linked Booking rows, past/BLOCKED slots, timezone transitions, concurrent generation, generation versus hold/book, and rollback failures.
- Fresh creation-time eligibility review for candidates calculated earlier in a long operation; conditional deletion already captures a newer time.

Cleanup removed the unused `loadOverlappingSlots()` helper, the unused retained-row array from stored-slot classification, and the unused Resource-service import. Other helpers are called internally or deliberately exported for Dev3.

## Main-branch integration caution

A read-only preview of committed Dev2 HEAD against the refreshed `origin/main` found conflict candidates in `.gitignore`, backend package files, `backend/prisma/schema.prisma`, and `backend/src/app.module.ts`. Main and Dev2 also carry competing initial migrations; resolving the schema text alone does not make both migration histories safe to apply. Reconcile these in an integration branch before merging to main. No main merge or schema reconciliation is included in this checkpoint. The preview excludes uncommitted safety changes and is not a certified final merge result.

Older guides and the existing lifecycle HTML may describe separate regeneration. This delivery uses the single Generate decision above; those older documents are not the current synchronization contract.
