# Dev 2 → Dev 3 Handoff

> **Updated patient order — 22 October 2026:** Search → resource details → availability → select time → five-minute hold → booking information/documents → atomic submit → reception. See the [current workflow](../backend/docs/DEV2_DEV3_BOOKING_WORKFLOW.md), [API contract](../backend/docs/DEV2_DEV3_BOOKING_API_CONTRACT.md), and [diagrams](../backend/docs/DEV2_DEV3_BOOKING_SEQUENCES.md). This older capability/test snapshot predates generation and the exported confirmation helper; do not treat its “not ready” list or past test results as current verification. Draft creation timing and secure hold binding are unresolved.

Dev 2 branch: `dev2-HMSTRX`

## Ready for Dev 3 now

### Get bookable resources

```http
GET /resources?status=ONLINE&page=1&pageSize=10&sort=name
```

This returns doctors and machines. The response currently uses camelCase, for example:

```json
{
  "items": [
    {
      "id": "machine-ultrasound",
      "type": "MACHINE",
      "name": "Ultrasound",
      "status": "ONLINE",
      "avgServiceMin": 20
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 10
}
```

### Get slots for a resource

```http
GET /resources/:resourceId/slots?date=YYYY-MM-DD
```

Example response:

```json
[
  {
    "id": "slot-id",
    "resourceId": "machine-ultrasound",
    "startAt": "2026-09-12T08:00:00.000Z",
    "endAt": "2026-09-12T08:30:00.000Z",
    "status": "AVAILABLE"
  }
]
```

Only allow the patient to select an `AVAILABLE` slot.

### Hold a selected slot

```http
POST /slots/:slotId/hold
Authorization: Bearer <access_token>
```

No request body is needed.

Successful response:

```json
{
  "id": "slot-id",
  "status": "HELD",
  "holdToken": "<temporary-secret-token>",
  "holdExpiresAt": "2026-09-12T10:05:00.000Z"
}
```

Dev 3 can use `holdExpiresAt` for a five-minute countdown. Keep `holdToken` in the active booking flow and never log it or put it in a URL.

### Release a hold when the patient cancels or changes slots

```http
POST /slots/:slotId/release
Authorization: Bearer <access_token>
Content-Type: application/json
```

```json
{
  "holdToken": "<temporary-secret-token>"
}
```

This verifies the authenticated owner and token, returns the slot to `AVAILABLE`, and clears the hold data. Release was also verified against a `BOOKED` slot: it returned `403` and the slot remained `BOOKED`.

### Securely confirm a held slot

```http
POST /slots/:slotId/book
Authorization: Bearer <access_token>
Content-Type: application/json
```

```json
{
  "holdToken": "<temporary-secret-token>"
}
```

At the slot layer, this endpoint is authenticated and checks the hold owner, token, expiration, and resource status. It changes `HELD` to `BOOKED` atomically and clears all temporary hold data.

The endpoint passed the happy-path test plus missing JWT, malformed token, wrong owner, wrong token, expired hold, and offline-resource tests.

Simultaneous hold attempts are covered by both unit tests and a real-database
concurrency test; exactly one requester can win an AVAILABLE Slot.

Dev 3 should wait before using this as the final production booking action because submission of Dev 3's owned draft is not yet coordinated atomically with the slot change.

Expired holds are recovered automatically every minute. The public slot list also treats an expired hold as `AVAILABLE` before cleanup runs, and the hold endpoint performs a final defensive recovery when the user selects it.

## What is not ready yet

The slot confirmation rules are ready. The remaining integration requirement is safe coordination between transition of Dev 3's owned DRAFT to SUBMITTED and Dev 2's slot confirmation.

Also not ready:

- Schedule-based slot generation
- The final stabilized Resource search/detail contract, including query validation
  and Clinic filtering

## Current integration flow

```text
GET /resources?status=ONLINE
        ↓
GET /resources/:id/slots?date=YYYY-MM-DD
        ↓
POST /slots/:id/hold with JWT
        ↓
save holdToken and show countdown
        ↓
patient cancels or changes slot
        ↓
POST /slots/:id/release with JWT + holdToken
```

Dev 3 can build this part now. Coordinate with Dev 2 before connecting the final booking action.

## What Dev 2 still needs to give Dev 3

1. An agreed backend workflow for submitting an owned DRAFT and confirming its associated slot together.
2. Stable validation and error responses.
3. Schedule-generated slots instead of seed-only availability.

## Final booking responsibility for Dev 3

Dev 3 owns the final booking endpoint/service because Dev 3 owns the `Booking` model and its business rules.

The frontend should send one final booking request to Dev 3's backend flow. That flow must coordinate these two database changes in one Prisma transaction:

```text
1. Validate the owned DRAFT, saved information, required documents and associated hold.
2. Change the correctly held slot from HELD to BOOKED using the shared transaction.
3. Persist the same Booking as SUBMITTED with its final slotId.
```

All database changes must succeed together or roll back together. Expiry without successful submission retains the DRAFT and completed uploads; obtain a new hold before retrying. The frontend must not call two independent final-confirmation endpoints.

Dev 2 owns the slot rules: authenticated owner, matching hold token, unexpired hold, online resource, atomic status change, and hold-data cleanup. The current SlotsModule already exports `SlotsService.confirmForBooking(tx, slotId, resourceId, patientId, holdToken)` for this purpose. Booking business logic remains in Dev 3. Its helper contract and remaining gaps are documented in the linked current API contract.

Before integration, Dev 3 should share the final Booking service method, DTO, and transaction shape with Dev 2.

## Tracking

- [Phase 1 overview](https://github.com/onevilx/Sehaty/issues/1)
- [Secure release](https://github.com/onevilx/Sehaty/issues/5)
- [Secure booking confirmation](https://github.com/onevilx/Sehaty/issues/6)
- [Expired-hold recovery](https://github.com/onevilx/Sehaty/issues/7)
- [Lifecycle tests](https://github.com/onevilx/Sehaty/issues/8)
