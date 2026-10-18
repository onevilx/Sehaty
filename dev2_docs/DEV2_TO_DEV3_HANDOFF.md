# Dev 2 → Dev 3 Handoff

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

Dev 3 should wait before using this as the final production booking action because creation of Dev 3's `Booking` record is not yet coordinated atomically with the slot change.

Expired holds are recovered automatically every minute. The public slot list also treats an expired hold as `AVAILABLE` before cleanup runs, and the hold endpoint performs a final defensive recovery when the user selects it.

## What is not ready yet

The slot confirmation rules are ready. The remaining integration requirement is safe coordination between Dev 3's `Booking` creation and Dev 2's slot confirmation.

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

1. An agreed backend workflow for creating a `Booking` and confirming its slot together.
2. Stable validation and error responses.
3. Schedule-generated slots instead of seed-only availability.

## Final booking responsibility for Dev 3

Dev 3 owns the final booking endpoint/service because Dev 3 owns the `Booking` model and its business rules.

The frontend should send one final booking request to Dev 3's backend flow. That flow must coordinate these two database changes in one Prisma transaction:

```text
1. Create the Booking record.
2. Change the correctly held slot from HELD to BOOKED.
```

Both changes must succeed, or both must be rolled back. The frontend must not call two independent final-confirmation endpoints.

Dev 2 owns the slot rules: authenticated owner, matching hold token, unexpired hold, online resource, atomic status change, and hold-data cleanup. Dev 2 will coordinate with Dev 3 to make that slot operation usable inside Dev 3's transaction without moving Booking business logic into the slots module.

Before integration, Dev 3 should share the final Booking service method, DTO, and transaction shape with Dev 2.

## Tracking

- [Phase 1 overview](https://github.com/onevilx/Sehaty/issues/1)
- [Secure release](https://github.com/onevilx/Sehaty/issues/5)
- [Secure booking confirmation](https://github.com/onevilx/Sehaty/issues/6)
- [Expired-hold recovery](https://github.com/onevilx/Sehaty/issues/7)
- [Lifecycle tests](https://github.com/onevilx/Sehaty/issues/8)
