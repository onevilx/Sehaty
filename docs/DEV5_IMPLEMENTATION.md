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
  patient and document metadata. Private object keys are not returned by Dev5 APIs;
  previews use Dev3's authorized signed-URL endpoint. The appointment reason comes
  from Dev3's nullable Booking.reason field and appears read only in the booking
  popup and consultation. Existing bookings without a reason show a translated
  empty state; visit type remains a separate value.
- Dev4 owns queue transitions. The frontend calls the existing call/start/complete
  APIs. Saving a consultation never changes Booking or QueueEntry directly.
- Dev5 writes Consultation, Notification and its own AnalyticsVisit read model.

A doctor can read approved or later assigned appointments, and patients previously
seen through their own consultation. Drafts and reception reviews remain private.
This follows the doctor read states in Dev3 BookingAccessService. Other doctors' notes are hidden. Saving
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
flows, and removes its fixtures and private MinIO object in `afterAll`. It also verifies
that signed document previews work through HTTPS and unsigned requests fail.
Do not run it against production.

```sh
docker compose exec backend npm run verify:realtime
docker compose exec backend npm run verify:doctor-concurrency
```

The realtime verification starts an isolated local Nest listener using real
Prisma services and PostgreSQL inside one rollback-only transaction. JWTs use an
ephemeral test secret and do not exercise the login endpoint; the browser suite
covers actual login. Fixtures, chat messages, notes and notifications are rolled
back. Run this verification in development/test only.

## Design reference and integration status

Official Figma file: https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ
Doctor desktop frame: `3271:446`; Arabic RTL frame: `3271:2044`.
The design was inspected through the user's authenticated Chrome because
the Figma connector still requires reauthentication. The doctor design supplies a
weekly schedule with live queue state inside slots. The agreed completion scope
is Dev5.md; functional browser checks are not a claim of full visual matching.

Work is tracked in #49 and #67–#72. Issues remain open for review of draft PR #74.

## Private document proxy

Dev3 stores private MinIO object keys, not public document URLs. Doctor preview
buttons request `GET /booking/:id/staff/documents/:docId` with the existing access
JWT. That service checks current booking and clinic access before signing. The
HTTPS proxy preserves the signed URI, query and original Host for
`/sehaty-documents/` and the existing `/sihaty-documents/` bucket. A custom bucket
name requires a matching nginx location. Public avatar routes remain separate.

If a bind-mounted nginx configuration was replaced during a Git update, recreate
only that local container to refresh its file mount and upstream addresses:

```sh
docker compose up -d --no-deps --force-recreate nginx
```

## Verified design references and agreed MVP scope

The doctor workspace uses the official EN/AR lockups and compact symbol exported
from Figma, with native SVG dimensions preserved. Source nodes and placements are
in `frontend/src/assets/brand/README.md`. Inspected properties include canvas
`#F5F5EE`, sidebar `#104F46`, highlight `#DDEC94`, border `#D3DED4`, primary text
`#19372E`, secondary text `#486255`, 244/72 px sidebar modes, Space Grotesk for
Latin and Tajawal for Arabic. The booking popup is anchored to its actual slot,
clamped to the viewport and returns keyboard focus when dismissed.

The user confirmed `Dev5.md` as the source of truth. Consultation notes and
instructions are shared with the booking patient after completion, as the doctor
form explains. The newer Figma private-draft/report fields and versioned
finalization are outside this MVP. Figma supplies visual references where they
fit the agreed scope; full matching of those expanded screens is not a completion
requirement for this implementation.

After the latest main merge, queue staff access requires the corresponding live
clinic membership. Submission notifications follow that same clinic/role scope,
including when a user has multiple JWT roles. Tests also deny orphaned staff
accounts and hide pre-approval bookings from doctor read APIs.

## MVP verification checkpoint — 2026-11-09

The user confirmed that Dev5.md defines the scope. Its final checklist now records
verified implementation status. Notifications, admin analytics, authenticated
realtime, doctor scheduling/actions, shared consultation notes, scoped patient
history, EN/FR/AR and Docker wiring are implemented in draft PR #74.

The consultation, visit history and patient summary use the booking slot's
scheduled date and actual clinic. Last visit means the latest completed scheduled
visit, not booking creation. Missing historical dates stay empty. The server also
returns display-only clinic-local wall times alongside canonical UTC instants;
clients localize those display values without recomputing timezone rules. This
avoids the observed one-hour difference between Node and the installed Chrome
for Africa/Casablanca. Queue actions and stored timestamps still use canonical
IDs and instants.

`verify:doctor-concurrency` uses separate real PostgreSQL transactions and a
barrier to overlap first saves. One wins and one returns 409; only one owned row
exists. It also pauses a real scope lookup while reassigning its disposable
resource and verifies that concurrent stale/replacement writes cannot take over
the note. These are test fixtures only; the implementation never reassigns a
Resource. All generated fixture rows are removed in `finally` and cleanup is
checked. This differs from `verify:realtime`, whose writes are rolled back.

Dev3's optional appointment reason was integrated from main commit `1da6acd`.
The authorized consultation response includes `booking.reason`; the doctor popup
and consultation display it as escaped text, preserving line breaks. Dev5 does
not add a Booking write or an editing control. EN/FR/AR include reason and
missing-reason labels. Existing null values remain valid.

Final validation after integration: 213 backend tests, 72 frontend tests, both
production builds, 38 actual Nest/JWT/PostgreSQL checks and all five HTTPS browser
flows passed. The reason checks cover the authorized value, null values, denied
access, plain-text rendering and both doctor views. All 12 migrations are applied
locally, including Dev3's additive reason migration; existing data was not reset.
The separate concurrency verification above also passed before this read-only
field integration. Historical analytics measurement limits remain applicable.
No PR has been merged by this work.

## Visual follow-up — patient pages

A populated manual preview exposed presentation gaps that the functional checks
had not caught: Tailwind's heading reset left patient-page titles at body size,
and inactive sidebar links could inherit the older global blue hover color.
Doctor-scoped styles now restore heading hierarchy and keep sidebar hover/focus
within the doctor palette. My patients reuses FormField, SInput, SAvatar and
SButton for the search panel and patient rows, with responsive clinic-local visit
dates and a translated no-completed-visit state. Breadcrumbs identify the current
patient or consultation section. Backend reads and authorization are unchanged.

Verified after rebuilding the frontend: all 72 frontend tests and five HTTPS
browser flows pass. Additional browser inspection verified the 30px patient title,
search filtering, sidebar hover color, and Arabic layout at 390px without page
overflow. Desktop and Arabic mobile screenshots were inspected. These checks
address the reported views; they do not assert complete Figma visual matching.

The next manual screenshots exposed the same raw-control presentation in Dev1's
Profile and Settings pages. Those existing views now reuse FormField, SInput and
SButton with a shared, scoped account stylesheet for cards, responsive form rows,
file selection, roles and feedback. The shared doctor shell labels profile,
settings and notifications correctly in the breadcrumb and highlights the active
footer link. This is frontend presentation integration in Dev1-owned screens;
profile/2FA requests, state, validation and backend code remain unchanged.

All 72 existing frontend tests, including the profile, avatar and 2FA behavior
suites, pass; the production frontend build passes. Browser inspection checked
profile read-only/dirty states, current breadcrumbs and responsive layouts at
390px in RTL. The 2FA challenge/cancel UI was inspected with an intercepted fake
response: no real code email was sent and the doctor's 2FA was not changed. The
existing English labels in those Dev1 screens were preserved in this UI pass.


## Shared action and public-page follow-up — 2026-11-09

The booking popup now groups metadata, reason, documents and actions, keeps status
badges compact, and explains when an approved appointment still needs reception
check-in. Call/Start remain restricted to the existing queue states. Consultation
and patient-history links use the same shared button appearance as actions;
back links, preview loading, keyboard focus and refresh states are consistent.

The existing SButton implementation supplies the shared SButtonLink variant,
loading state and native spinner. Navigation stays an anchor; ordinary buttons
no longer submit a surrounding form by default. Submit controls explicitly keep
`type="submit"`. Three component tests cover those behavior contracts.

On small screens the anchored popup uses bottom placement, including in RTL.
This fixes an observed negative horizontal position from desktop left placement.
The browser regression checks viewport bounds, Escape dismissal and restored
trigger focus. A separate inspection confirmed an approved booking has the
check-in hint and no Call action; its Arabic 390px popup stays inside the viewport.
Disposable inspection fixtures were removed; the user's local preview was kept.

The public landing page reuses the exported EN/AR logos and shared controls with
scoped doctor-brand styles. EN/FR/AR text, keyboard skip navigation and 320/390px
layouts are verified. Hardcoded provider availability, operating hours and
invented live statistics were removed. Account links use the existing login and
registration routes. This page is not a claim of exact Figma matching or of
implementing teammates' booking/search/queue frontend screens.

Latest frontend verification: 75 tests in 15 files, production Docker/Vite build,
and six HTTPS browser flows passed. These six include the existing five Dev5
flows and public-page keyboard/account navigation, translations, original logo
geometry and narrow RTL bounds. Desktop and Arabic mobile screenshots of the
landing and popup were inspected. The rebuilt frontend is served locally through
nginx; backend services and existing preview data were preserved. Vite still
reports its non-failing bundle-size warning.

The user explicitly narrowed this follow-up to Dev5.md. Dev1's login/register
screens and authentication logic were not changed. The separately diagnosed
missing auth palette and unwired provider buttons remain Dev1 work. The clinic
settings shell now disables its unwired Save action and explains unavailability;
clinic mutation APIs and the search/queue destination stubs remain owner work.
PR #74 remains a draft and the tracking issues stay open for review.
