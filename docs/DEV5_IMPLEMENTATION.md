# Dev5 MVP implementation

Dev5 owns notifications, analytics, shared realtime, the doctor workspace,
consultation notes, scoped patient history, shared UI/i18n and platform wiring.
This implementation follows `Dev5.md`; it does not add schedule editing,
queue reordering, prescriptions, autosave, a medical-record platform or a second
component library.

## Ownership and authorization

- Dev1 supplies authentication and JWT identity. Clients never select a trusted
  user, doctor or resource ID.
- Dev2's `findDoctorResourceByUserId` supplies the doctor's linked DOCTOR resource
  and current DOCTOR clinic membership. The current application uses `clinic-main`.
- Dev3 owns booking/document writes. Doctor APIs select only authorized booking,
  patient and document data. The current main schema has no booking-reason field;
  the workspace displays the actual visit type rather than inventing a reason.
- Dev4 owns queue transitions. The frontend calls the existing call/start/complete
  APIs. Saving a consultation never changes Booking or QueueEntry directly.
- Dev5 writes Consultation, Notification and its own AnalyticsVisit read model.

A doctor can read patients currently assigned to their resource or previously
seen through their own consultation. Other doctors' notes are hidden. Saving
requires a current resource/membership check and an IN_PROGRESS booking; completed
notes are read-only. The save transaction is serializable and the booking ID is
unique. Patient summaries require that patient's own DONE booking.

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /notifications` | JWT user | Newest 50 notifications |
| `GET /notifications/unread-count` | JWT user | Total unread count, including older items |
| `POST /notifications/:id/read` | Owner | Mark one read |
| `POST /notifications/read-all` | JWT user | Mark own notifications read |
| `GET /analytics/summary` | Admin | Clinic-local day metrics |
| `GET /analytics/export` | Admin | JSON summary |
| `GET /doctor/day?date=YYYY-MM-DD` | Linked doctor | Schedule, slots, bookings and queue |
| `GET /doctor/week?date=YYYY-MM-DD` | Linked doctor | Seven clinic-local days, starting Monday |
| `GET /doctor/patients?q=` | Linked doctor | Name search within doctor scope |
| `GET /doctor/patients/:id` | Linked doctor | Allowed visits/documents/own notes |
| `GET /doctor/consultations/:bookingId` | Linked doctor | Authorized visit and own note |
| `PUT /doctor/consultations/:bookingId` | Linked doctor | Save `{ note, instructions }` |
| `GET /visits` | Patient | Own completed summaries |
| `GET /visits/:bookingId` | Patient owner | Completed visit summary |

Frontend routes: `/notifications`, `/admin/analytics`, `/doctor`,
`/doctor/consultations/:bookingId`, `/doctor/patients`,
`/doctor/patients/:patientId`, `/visits`, `/visits/:bookingId`.

## Analytics measurement coverage

The shared QueueEntry schema has no call/completion timestamps. AnalyticsVisit
records actual event-receipt times from `patient.called` and
`consultation.completed`, using atomic, idempotent inserts. It never estimates
wait by subtracting an old queue time from the current clock. Duplicate events
preserve the first measurement. Metrics cover activity recorded after this
migration/deployment; historical wait/completion times cannot be reconstructed.
Bookings use clinic-local day boundaries, including daylight-saving changes.
No measured wait is returned as `null`, and the dashboard shows an empty value.

## Realtime

`SocketProvider` supplies the access JWT through `auth.token`, updates the
connection when the token changes, and clears credentials and buffers on logout.
The server disconnects a socket at access-token expiry. A forced server
disconnection triggers one refresh attempt per token; a late refresh cannot
reconnect a logged-out session. Personal rooms come only from JWT `sub`.

The doctor board joins only the server-resolved resource. After reconnection it
rejoins and reloads REST data. Notifications similarly reload after reconnecting.
See `backend/DEV4_API_CONTRACTS.md` for the shared event payloads.

## Run and verify

Copy `.env.example` to `.env` only for a new setup; preserve existing database
credentials and volumes when updating. Configure the existing local TLS
certificate files as described in README. Frontend API/socket variables are
build-time values; the default uses the same-origin nginx proxies.

```sh
docker compose up -d --build
docker compose exec backend npx prisma migrate status
```

Backend startup applies migrations before listening. The additive Dev5 migration
creates Consultation and AnalyticsVisit; it does not reset existing tables.

```sh
cd backend
npm ci
npm test -- --runInBand
npm run build
cd ../frontend
npm ci
npm test
npm run build
npm run test:e2e
```

The browser suite requires local Docker services, the `clinic-main` clinic,
existing RBAC roles, and installed Google Chrome. It creates disposable accounts
and appointment fixtures, performs real login and the doctor/patient/admin
flows, and removes its fixtures in `afterAll`. Do not run it against production.

```sh
docker compose exec backend npm run verify:realtime
```

The realtime verification starts an isolated local Nest listener using real
Prisma services and PostgreSQL inside one rollback-only transaction. JWTs use an
ephemeral test secret and do not exercise the login endpoint; the browser suite
covers actual login. Fixtures, chat messages, notes and notifications are rolled
back. Run this verification in development/test only.

## Design reference and integration status

Official Figma file: https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ
Doctor desktop frame: `3271:446`; Arabic RTL frame: `3271:2044`.
The design is being inspected through the user's authenticated Chrome because
the Figma connector requires reauthentication. Functional browser checks do not
constitute a claim of completed visual matching. The doctor design uses a weekly
schedule with live queue state inside slots; visual alignment remains in progress.

Work is tracked in #49 and #67–#72. Keep issues open until their remaining
acceptance checks and the official design review pass.
