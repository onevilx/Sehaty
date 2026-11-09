# Dev 4 Reception, Queue, and Realtime Contracts

This document describes the HTTP and Socket.IO contracts implemented by Dev 4.
The backend listens on port `3000` by default and does not currently use a
global `/api` prefix.

## Authentication

### HTTP

Protected HTTP requests must include the access token:

```http
Authorization: Bearer <access-token>
```

### Socket.IO

The access token is supplied during the Socket.IO handshake:

```javascript
const socket = io('http://localhost:3000', {
  transports: ['websocket'],
  auth: {
    token: accessToken,
  },
});
```

The server verifies the JWT, stores its payload on the socket, and automatically
joins the socket to `user:<jwt.sub>`. Missing, malformed, or expired tokens cause
the socket to be disconnected. Clients must not send a user ID to authenticate
and cannot choose another user's personal room.

## Reception HTTP API

### Get the next review

```http
GET /reviews/next
```

- Roles: `receptionist`, `admin`
- Returns the oldest booking whose status is `SUBMITTED` or `IN_REVIEW`.
- Returns `null` when the review list is empty.

### Get a review booking

```http
GET /reviews/:bookingId
```

- Roles: `receptionist`, `admin`
- Returns `404` when the booking does not exist.

### Apply a review action

```http
POST /reviews/:bookingId/action
Content-Type: application/json

{
  "action": "start_review | approve | reject",
  "reason": "Optional reason with at least three characters"
}
```

- Roles: `receptionist`, `admin`
- Uses the booking FSM to validate the transition.
- Invalid transitions return `409 Conflict`.
- Approval emits `booking.approved` for the patient.
- Rejection emits `booking.rejected`, including the optional reason.

### Check a patient into the queue

```http
POST /reviews/:bookingId/queue
```

- Roles: `receptionist`, `admin`
- The booking must be `APPROVED` and its resource must be `ONLINE`.
- Repeated requests return the existing active entry and do not create another
  queue entry or notification.
- A new entry changes the booking to `IN_QUEUE` and emits
  `patient.checked_in`.

Example response:

```json
{
  "queueEntry": {
    "id": "queue-entry-id",
    "bookingId": "booking-id",
    "resourceId": "resource-id",
    "position": 8,
    "status": "WAITING",
    "enqueuedAt": "2026-11-08T10:00:00.000Z"
  },
  "currentRank": 2,
  "peopleAhead": 1,
  "estimatedMinutes": 15
}
```

`position` is the permanent ordering value assigned when the entry is created.
`currentRank` and `peopleAhead` are calculated from active entries and may
change as the queue progresses.

## Staff Queue HTTP API

### Get a resource queue snapshot

```http
GET /queue/:resourceId
```

- Roles: `receptionist`, `doctor`, `admin`
- Doctors can access only resources assigned to their user account.
- Receptionists and administrators can access all resource queues.
- The snapshot contains only `WAITING`, `CALLED`, and `IN_PROGRESS` entries.

### Call a patient

```http
POST /queue/:entryId/call
```

- Roles: `doctor`, `admin`
- Doctors must be assigned to the entry's resource.
- Transition: `WAITING -> CALLED`.
- Emits `patient.called` after the atomic update succeeds.

### Start a consultation

```http
POST /queue/:entryId/start
```

- Roles: `doctor`, `admin`
- Transition: `QueueEntry CALLED -> IN_PROGRESS`.
- The associated booking changes from `IN_QUEUE` to `IN_PROGRESS` in the same
  transaction.
- Emits `consultation.started` after the transaction succeeds.

### Complete a consultation

```http
POST /queue/:entryId/complete
```

- Roles: `doctor`, `admin`
- Transition: `QueueEntry IN_PROGRESS -> DONE`.
- The associated booking changes from `IN_PROGRESS` to `DONE` in the same
  transaction.
- Emits `consultation.completed` and refreshes the remaining patients' ranks.

Repeated, stale, or concurrent lifecycle actions return `409 Conflict` and do
not emit another lifecycle notification.

## Patient Queue Status API

```http
GET /bookings/:bookingId/queue-status
```

- Role: `patient`
- The patient ID always comes from the verified JWT.
- A patient can read only their own booking.
- Missing and non-owned bookings both return `404 Booking not found` to avoid
  revealing whether another patient's booking exists.
- This endpoint never returns another patient's queue entry or booking ID.

Before check-in:

```json
{
  "bookingId": "booking-id",
  "status": "NOT_CHECKED_IN",
  "currentRank": null,
  "peopleAhead": null,
  "estimatedMinutes": null
}
```

While waiting:

```json
{
  "bookingId": "booking-id",
  "status": "WAITING",
  "currentRank": 2,
  "peopleAhead": 1,
  "estimatedMinutes": 15
}
```

For `CALLED`, `IN_PROGRESS`, and `DONE`, `currentRank` is `null`, while
`peopleAhead` and `estimatedMinutes` are `0`.

## Notification HTTP API

All notification endpoints use the authenticated user's ID from the JWT.

| Method | Route | Purpose |
| --- | --- | --- |
| `GET` | `/notifications` | Return the current user's newest 50 notifications |
| `POST` | `/notifications/:id/read` | Mark one owned notification as read |
| `POST` | `/notifications/read-all` | Mark all current-user notifications as read |

## Socket.IO Queue Events

### `join-queue`

Direction: client to server.

```json
{
  "resourceId": "resource-id"
}
```

Only `receptionist`, `doctor`, and `admin` sockets may request a queue.
Following the Dev3 booking integration, administrators and receptionists require
a matching live ADMIN or RECEPTIONIST membership in the resource's clinic.
That staff grant still applies when the account also has the doctor role; a JWT
role alone does not grant access to another clinic. Other doctors must have a linked
DOCTOR resource and current DOCTOR clinic membership, resolved through
`ResourcesService.findDoctorResourceByUserId(jwt.sub)`. The requested resource ID
must match that resource before fetching the queue or joining
`resource:<resourceId>`. Failed lookups and mismatched IDs are denied.
Patients cannot use this event.

### `queue-snapshot`

Direction: server to the socket that successfully used `join-queue`.

```json
{
  "resource": {
    "id": "resource-id",
    "name": "Doctor name",
    "status": "ONLINE",
    "avgServiceMin": 15
  },
  "entries": []
}
```

### `queue-updated`

Direction: server to authorized sockets in `resource:<resourceId>`.

The payload has the same shape as `queue-snapshot`. It is sent after check-in,
call, start, and completion operations. It is a staff event and must not be
broadcast to patient personal rooms.

### `queue-status-updated`

Direction: server to the affected patient's `user:<userId>` room.

The payload has the same shape as `GET /bookings/:bookingId/queue-status`. It is
sent when the patient's state changes and when queue progress changes their
rank.

### `notification`

Direction: server to the affected user's `user:<userId>` room.

```json
{
  "id": "notification-id",
  "userId": "patient-id",
  "type": "patient.called",
  "payload": {
    "bookingId": "booking-id",
    "message": "It's your turn! Please proceed to the consultation room."
  },
  "isRead": false,
  "createdAt": "2026-11-08T10:05:00.000Z"
}
```

Implemented patient notification types:

- `booking.approved`
- `booking.rejected`
- `patient.checked_in`
- `patient.called`
- `consultation.started`
- `consultation.completed`

## Reconnection and Recovery

Socket rooms are connection-specific. After reconnecting:

1. Supply the current JWT again in `auth.token`.
2. Staff clients emit `join-queue` again for the visible resource.
3. Patient clients call `GET /bookings/:bookingId/queue-status` to recover the
   latest queue state.
4. Clients call `GET /notifications` to recover notifications missed while
   disconnected.

Do not rely only on Socket.IO events as permanent application state. Queue state
and notifications are persisted and recoverable through HTTP.

## Verified Scenarios

- Stable per-resource queue ordering with unique database constraints.
- Dynamic rank, people-ahead, and estimated waiting calculations.
- Booking ownership protection for patient queue status.
- Doctor assignment protection for staff queue operations.
- Atomic and concurrency-protected call, start, and completion transitions.
- Patient-specific `WAITING -> CALLED -> IN_PROGRESS -> DONE` realtime updates.
- Realtime and persisted lifecycle notifications with booking context.
- HTTP recovery after Socket.IO disconnection.
