# Sehaty — Dev 5 Simple Working Map

## Notification scope reduction — 2026-11-23

Dev2 withdrew the planned additional membership, resource and schedule
notification events. Their unused listeners, recipient policies, event types and
associated tests have been removed. They are no longer producer dependencies for
Dev5. The role-change listener, existing HTTP action confirmations, booking,
document/review, queue, consultation and Admin notifications, delivery and
deduplication remain in place. `clinic.member.access.changed` still revokes socket
access. The earlier #128/#129 producer plan below is superseded by this scope.

Verified: 532 backend tests across 58 suites and the Nest/Prisma build pass.
Three obsolete tests were removed with the withdrawn flows; the retained role
delivery, notification coverage/deduplication and clinic socket-revocation tests pass.

## Latest review — 2026-11-23

Pulled main through `4f35783`, including Dev1's merged role-change producer
(PR #130, issue #127 now closed). A real Admin role-update request now verifies
one generic notice for the affected user and no extra notice on an unchanged
retry. The later scope reduction above removes the additional Dev2 producer work.

The shared gateway now checks current `read queue` before personal
`queue-status-updated` delivery, including already connected sockets. QueueService
awaits that check. Booking rejection alerts store/send only the booking ID and
generic message; list, acknowledgement and deduplication responses also redact
older rejection payloads. Existing rows are not rewritten. The booking workflow
currently does NOT persist the rejection reason separately; retaining it on a
protected booking page remains an owner integration decision, not a finished feature.

Advanced Analytics has all four subject 21.2 p19 features: interactive charts,
automatic updates, CSV/JSON exports and custom date/resource filters. Chrome
verified a separate Reception account approving a booking while Admin stayed on
Analytics, followed by Doctor completion updating the completed count and outcome
chart within five seconds. A socket frame confirms event delivery rather than
the 30-second fallback. Reconnect fetched a resource change made while offline.
No Analytics redesign or missing-feature implementation was necessary.

Validation: 535 backend tests (58 suites), 487 frontend tests (58 files), 15 Chrome
scenarios and 40 realtime checks passed. Nest/Prisma and Compose production builds
passed. Disposable users and roles were cleaned up. These are implementation
checks, not awarded module points. This change includes the fixes, tests and
evidence; the user's separate `.env.example` edit is excluded.

### Release verification and fresh deployment rehearsal — 2026-11-23

The final code passed the same 535 backend tests, 487 frontend tests, 15 Chrome
scenarios and 40 realtime checks again, plus both production builds.
A separate Compose project with empty PostgreSQL/MinIO volumes applied all 18
migrations and bootstrapped its clinic, RBAC and Admin. HTTPS, frontend assets,
login/refresh, WSS authentication/updates, private multipart uploads and signed
downloads, Doctor finalization and patient-summary privacy all passed there.
Restart preserved accounts, password, notifications, stored documents and an
intentionally revoked permission. The disposable project published no host ports;
its containers, network, volumes and temporary credentials were removed afterward.
The normal local application and user data were retained.

This verifies fresh deployment in Docker's Linux containers on this Mac; a separate
Linux host was not tested. Protected rejection reasons in #132 and final team
acceptance remain separate from the notification scope reduction above.

## Unified realtime integration — 2026-11-22

Merged Dev4 PR #126 (`f40255a`) is integrated. Booking transitions now use the
same permission-checked `booking.updated` delivery for Patient, Reception and
Doctor. The separate `booking-updated` sender was replaced with delegation to the
shared current-state recipient policy, requiring current staff role AND matching
clinic membership, followed by the current read-booking grant check. Notification
lifecycle events remain intact and do not cause a second status invalidation.
Approved cancellation still removes the Doctor appointment correctly.

Reception review/detail/visit pages and arrivals listen to the same event.
Arrivals reload even before a QueueEntry exists and ignore outdated responses.
Socket.IO middleware verifies the JWT and current account before accepting the
connection; restricted operations retain Dev4's current-grant checks. Role/grant/
membership revocation disconnects remain in place. Expired handshake rejection
also invokes the shared frontend refresh flow.

Verified on the rebuilt app: 489 backend tests, 458 frontend tests, 19 browser
scenarios, 40 realtime checks, both builds and i18n audit (186 files / zero label
candidates). Dev4's two chat migrations applied successfully. Test users/roles
were cleaned up; shared grants and existing local settings were not reset.

Other owners' notification event producers and broader final team acceptance
remain separate from this verified integration.
See the implementation notes below for exact scope and evidence.

## Dev1 permission integration — 2026-11-22

Pulled merged PR #125 (`29357c2`) before this work. Notifications now enforce
current `read notification` / `update notification` grants. Doctor reads and
patient visit summaries require `read booking`; consultation save/finalize require
`update booking`, using Dev1's existing permission vocabulary. All current role,
assigned-doctor, clinic and ownership checks remain in force. Analytics retains
its current DB admin, analytics grant and clinic-membership checks.

The frontend uses the shared permission helper to clear inaccessible notification
state and disable unauthorized mark-read/Doctor editing actions, while keeping
the authenticated request helper's permission-refresh behavior. Read-only users
can open notification destinations without attempting to mark them read.

The two new Admin edit/delete routes have explicit notification policies. Their
state comparison checks editable profile fields and account existence separately
from role changes. Unchanged edits and failed deletions send no success notice;
confirmation payloads contain only entity/action, never profile or clinical values.

Dev5 personal `notification`, `booking.updated` and `analytics.updated` delivery
rechecks current read permission before every emission, including older sockets.
Chat/queue restricted-room revocation remains a Dev4 integration task; these HTTP
and personal-event checks do not implement room eviction. See the precise handoff
and verification at the top of `docs/DEV5_IMPLEMENTATION.md`.

This follow-up preserves the user's pre-existing `.env.example` edit separately
from the implementation commit. Shared-module completion still requires the
Dev4 integration described above.

## Remaining module fixes — 2026-11-21

Latest main `68861ea` (Dev3 booking/document fixes, issue #123) was integrated
before these changes. `/analytics/summary` now shares Overview's current admin,
analytics permission and clinic-membership check. Notification confirmations
compare meaningful persisted state; lifecycle/event retries use persisted
per-recipient keys, and Admin notifications open the existing booking review.
Booking changes invalidate authorized personal rooms with `booking.updated`;
Doctor Workspace, consultation history/details and Studio reload through REST
and recover after reconnect without overwriting unsaved clinical drafts.

The retained domain consumer handles Dev1 role changes. The additional Dev2
consumer plan was withdrawn in the scope reduction above. Dev3's merged
cancellation/replacement delivery was verified with
separate sessions. Dev4 owns Reception refresh integration and chat fixes.
English/French/Arabic and RTL are preserved. Friends/Presence, Organization and
User Interaction remain pending team decisions.

See the current integration contract and verification at the top of
`docs/DEV5_IMPLEMENTATION.md`. Full shared-module acceptance still depends on the
owner integrations listed above; passing Dev5 checks does not close those tasks.

## Subject 21.2 alignment — 2026-11-20

This update supersedes the earlier EN/AR-only decision and the old analytics MVP
limits below. The owner confirmed three languages are needed for the selected
multilingual module. Keep English, Arabic and French, including new notification
and export labels. Arabic still uses the shared mirrored RTL layout.

Dev5's compliance work adds automatic Analytics/Operations invalidation and REST
reloads, reconnect recovery, and filtered CSV/JSON export. Aggregate exports use
the same current permission and clinic-membership checks as the dashboard;
unmeasured historical service waits stay unavailable.

Notifications cover successful application CRUD actions in addition to the
existing clinical events. Generic action confirmations go to the verified actor;
chat alerts go to the booking patient or current clinic reception/admin staff.
Do not include chat text, medical notes, request bodies, passwords or documents
in generic notifications. Failed writes produce no success notification.

Compose publishes application access only through nginx HTTPS/WSS. Backend,
frontend proxy, database and storage ports remain internal. No audit log or new
public API module is introduced by this work. Domain CRUD remains with its owner.

See `docs/DEV5_SUBJECT_21_2.md` for the coverage policy, verification and remaining
team requirements. These changes do not certify the team's 125/100 target.

## Language scope update — 2026-11-14

Only English (`en`, LTR) and Arabic (`ar`, RTL) are supported. This owner update
supersedes earlier multilingual requirements. Language menus, profile/clinic
settings, translations and local prototypes use these two languages. Unsupported
browser preferences fall back to English. Deploy the new Prisma migration to
convert retired stored preferences to English without resetting accounts or data.

## Admin Overview scope update — 2026-11-14

The owner requested Dev2's newly ready official Figma **Admin Operations and
Analytics**. These two read-only admin views now replace the old summary page:

- Operations: clinic-day KPIs, patient flow, resource workload/capacity and
  attention states, including useful partial data when one source fails.
- Analytics: 7/30-day and custom dates, resource filtering, booking trends and
  exact values, outcomes, sortable resource totals, loading/empty/error states.
- Shared admin navigation, EN/AR, RTL and responsive layouts follow Figma.
- Cohorts use scheduled appointment dates in the clinic timezone. Historical
  average waiting time stays unavailable until actual service-start timestamps
  exist; the current queue's elapsed waiting time is a separate Operations KPI.
- Catalog/Schedule links retain resource/date selections. Their destination
  pages remain Dev2's scope. Legacy analytics summary/export endpoints remain.

Sources: [Operations](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=4168-22828),
[Analytics](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=4169-27524),
[Developer handoff](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=4175-30865).
Current contracts and validation are in `docs/DEV5_IMPLEMENTATION.md`.

## Current scope update — 2026-11-10

The project owner requested the official Figma doctor experience. This update
supersedes the older two-field consultation layout and My Patients primary
navigation described below. The ownership map and excluded infrastructure remain.

- **My Workspace**: schedule, slots, booking details, documents and Dev4 Call/Start.
- **Consultation Studio**: five private clinical fields; a separate public summary,
  recommendations and next steps; explicitly reviewed reason-sharing; Save Progress;
  public-only review; version-checked finalization through Dev4's QueueService.
- **My Consultations**: doctor-scoped history, patient/reference search, month/report
  filters, scheduled-date sorting, details drawer and finalized public report viewer.
- Patient summaries are published only after both queue completion and explicit
  report finalization. Private clinical fields remain visible only to their author.
- A scalar version prevents stale saves; frozen finalization can be retried after
  failure. This does not add a note revision-history system or autosave.
- Existing `/doctor/patients` routes remain secondary patient-history links.
  `/doctor/consultations` is the primary history destination.
- Platform scope also includes the requested official Figma landing and shared
  EN/AR shell. Authentication screens and other owners' domain mutations remain
  with their owners. Contact stays inactive at the owner's request.

Figma sources: [Workspace](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=3271-446),
[Studio](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=3366-35709),
[My Consultations](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=3394-2401).
Current contracts and verification are recorded at the top of
`docs/DEV5_IMPLEMENTATION.md`. The remaining sections preserve the earlier working map.


## Mission

Dev 5 owns:

```text
Platform
├─ Notifications
├─ Analytics
├─ Shared WebSocket
├─ Design System
├─ i18n + RTL
└─ Docker / nginx / MinIO

Doctor Workspace
├─ Doctor Day Board
├─ Consultation
└─ My Patients
```

Keep this small. Do not rebuild work owned by other devs.

---

# Ownership

```text
Dev 1 → Auth / User / Roles
Dev 2 → Clinic / Resource / Schedule / Slot
Dev 3 → Booking / Documents
Dev 4 → Reception / Chat / Queue backend
Dev 5 → Doctor UI + Platform
```

Golden rule:

```text
Dev 5 does NOT directly write:
User
Resource
Schedule
Slot
Booking
Document
QueueEntry
```

Dev 5 may read agreed data and call owner APIs.

---

# Part 1 — Notifications

## Keep

```text
GET  /notifications
POST /notifications/:id/read
POST /notifications/read-all
```

Notification model:

```text
id
userId
type
payload
isRead
createdAt
```

Events:

```text
booking.submitted → Reception/Admin
booking.approved  → Patient
booking.rejected  → Patient
patient.called    → Patient
```

Flow:

```text
Dev3 / Dev4 action
        |
        v
internal event
        |
        v
Dev5 Notifications
        |
        +--> save Notification
        |
        +--> WebSocket push
                   |
                   v
              user:<id>
```

Frontend:

```text
Bell
Unread count
/notifications
Mark read
Mark all read
Live new notification
```

## Drop

```text
email
SMS
push service
advanced pagination
retry engine
delivery receipts
notification preferences
notification delete/archive
```

---

# Part 2 — Analytics

Admin only.

One API:

```text
GET /analytics/summary
```

Return:

```text
bookingsToday
averageWaitMin
patientsSeenToday
doctorLoad[]
```

Dashboard:

```text
+-------------------+
| Bookings Today    |
|        17         |
+-------------------+

+-------------------+
| Average Wait      |
|      14 min       |
+-------------------+

+-------------------+
| Patients Seen     |
|        13         |
+-------------------+

Patients Seen per Doctor
Dr Ahmed  ████████ 8
Dr Sara   █████    5
```

Read only from:

```text
Booking      ← Dev 3
QueueEntry   ← Dev 4
Resource     ← Dev 2
Clinic TZ    ← Dev 2
```

## Drop

```text
BI system
complex filters
forecasting
clinic comparisons
heavy AnalyticsDaily jobs
cron aggregation
advanced reports
```

---

# Part 3 — Shared WebSocket

One gateway for the whole project.

```text
Frontend
   |
   v
Socket.IO + JWT
   |
   v
Shared Realtime Gateway
   |
   +--> user:<id>
   |
   +--> resource:<id>
```

Main events:

```text
notification.created
queue.update
chat.message
chat.typing
```

Rules:

```text
JWT required
user id comes from JWT
user joins own room automatically
resource room requires authorization
no arbitrary join-room
```

REST stays source of truth.

```text
WebSocket disconnect
      |
      v
Reconnect
      |
      +--> GET /notifications
      |
      +--> GET queue again
```

## Drop

```text
Redis adapter
event replay
delivery ack system
multiple gateways
multiple namespaces
custom retry engine
```

---

# Part 4 — Design System + i18n + RTL

One shared UI system.

Components:

```text
Button
Input
Select
Card
Modal
Table
Badge
Toast
Avatar
Tabs
```

Languages:

```text
EN
AR
```

Rule:

```text
visible text → t('key')
```

Arabic:

```text
lang = ar
dir  = rtl
```

Use logical CSS:

```text
margin-inline-start
padding-inline-end
text-align: start
```

Do not build a second component library.

## Drop

```text
Storybook
dark mode
huge component catalog
component showcase
complex theme engine
```

---

# Part 5 — Doctor Day Board

Route:

```text
/doctor
```

This replaces separate Queue + Availability pages.

Doctor sees:

```text
Schedule
Slots
Booked patients
Queue status
Call / Start / Open Consultation
```

Example:

```text
Dr Ahmed — Today

09:00 - 12:00
--------------------------------
09:00  Ahmed       DONE
09:20  Sara        WAITING
09:40  Youssef     CALLED
10:00  ----------  AVAILABLE
10:20  Lina        BOOKED

14:00 - 17:00
--------------------------------
14:00  ----------  AVAILABLE
14:20  Omar        BOOKED
```

Important:

```text
Slot       = appointment time
QueueEntry = patient arrived / queue state
```

They are shown together in UI, but stay separate in backend.

Click patient slot:

```text
+--------------------------------+
| Sara                           |
| 09:20                          |
| Status: WAITING                |
|                                |
| Reason: General consultation   |
| Documents: 2                   |
|                                |
| [Call] [Start]                 |
| [Open Consultation]            |
+--------------------------------+
```

Dev 5 calls Dev 4 APIs:

```text
GET  /queue/:resourceId
POST /queue/:entryId/call
POST /queue/:entryId/start
POST /queue/:entryId/complete
```

Dev 5 reads Dev 2 schedule/slots.

## Drop

```text
breaks
priority reorder
drag/drop
no-show
exam transfer
queue editing
doctor schedule editing
time-off workflow
```

---

# Part 6 — Consultation

Route:

```text
/doctor/consultations/:bookingId
```

Layout:

```text
+----------------------------------+
| SEHATY CLINIC                    |
| Doctor: Dr Ahmed                 |
| Patient: Sara                    |
| Date: 18/10/2026                 |
+----------------------------------+

Reason
------------------------------------
General consultation

Documents
------------------------------------
blood-test.pdf
referral.pdf

Consultation Note
------------------------------------
[                                  ]
[                                  ]
[                                  ]

Instructions / Treatment
------------------------------------
[                                  ]
[                                  ]

[Save]        [Complete Consultation]
```

Dev 5 owns a small Consultation model:

```text
id
bookingId
doctorUserId
note
instructions
createdAt
updatedAt
```

One Consultation per Booking for MVP.

Flow:

```text
Doctor opens consultation
        |
        +--> read Booking from Dev 3
        |
        +--> read Documents from Dev 3
        |
        +--> write Consultation
        |
        +--> Complete through Dev 4 Queue API
```

Patient can later see a digital visit summary.

Do not call it a legal digital signature.

## Drop

```text
prescription database
drug interaction system
vitals
diagnosis engine
sick notes
note versions
autosave engine
exam routing
full medical record
```

---

# Part 7 — My Patients

Route:

```text
/doctor/patients
/doctor/patients/:patientId
```

List:

```text
My Patients

[ Search ]

Ahmed      Last visit: 12 Oct
Sara       Last visit: 10 Oct
Youssef    Last visit: 05 Oct
```

Detail:

```text
Ahmed

Past Visits
-----------
12 Oct — General consultation
02 Sep — Follow-up

Documents
---------
blood-test.pdf

My Consultation Notes
---------------------
12 Oct — ...
```

Doctor sees only:

```text
patients assigned to his Resource
or
patients previously seen by him
```

## Drop

```text
clinic-wide patient directory
full EHR
advanced filters
cross-doctor private notes
vitals timeline
prescription history system
```

---

# Part 8 — Docker / Platform

Goal:

```text
docker compose up
```

starts:

```text
PostgreSQL
Backend
Frontend
MinIO
nginx
```

Need:

```text
.env.example
Prisma migration/startup
frontend env wiring
backend startup path
MinIO bucket setup if Dev3 uses it
HTTPS proxy
WebSocket proxy
```

## Drop

```text
Kubernetes
advanced backup platform
production certificate automation
complex monitoring stack
```

---

# Final Dev 5 Routes

```text
/notifications
/admin/analytics

/doctor
/doctor/consultations/:bookingId
/doctor/patients
/doctor/patients/:patientId
```

No separate big availability page needed.

---

# Final Dev 5 Build Order

```text
1. Notifications
2. Analytics
3. Shared WebSocket
4. Design System + i18n + RTL
5. Doctor Day Board
6. Consultation
7. My Patients
8. Docker final integration
9. Manual tests
```


---

# Sehaty — Dev 5 Doctor Workspace

## Goal

Doctor needs only three main flows:

```text
Doctor Day Board
      |
      v
Consultation
      |
      v
Patient History
```

---

# 1. Doctor Day Board

Route:

```text
/doctor
```

Data needed:

```text
Dev 1 → logged doctor user
Dev 2 → linked Resource + Schedule + Slots
Dev 4 → Queue state/actions
Dev 3 → Booking patient/reason summary
```

Main flow:

```text
JWT doctor
   |
   v
resolve my Resource
   |
   v
load today's Schedule + Slots
   |
   v
load Queue
   |
   v
merge for UI only
```

Example:

```text
09:00  Ahmed       DONE
09:20  Sara        WAITING
09:40  Youssef     CALLED
10:00  ----------  AVAILABLE
10:20  Lina        BOOKED
```

State meaning:

```text
AVAILABLE   no booking
BOOKED      booking exists, not checked in
WAITING     checked in
CALLED      doctor called patient
IN_PROGRESS consultation started
DONE        finished
```

Do not store a new combined model.

```text
UI combines:
Slot + Booking + QueueEntry
```

Backend ownership stays separate.

---

# 2. Slot / Patient Panel

Click a patient slot:

```text
+------------------------------+
| Sara                         |
| 09:20                        |
| WAITING                      |
|                              |
| Reason: Consultation         |
| Documents: 2                 |
|                              |
| [Call]                       |
| [Start]                      |
| [Open Consultation]          |
+------------------------------+
```

Actions:

```text
WAITING
  |
  | Call
  v
CALLED
  |
  | Start
  v
IN_PROGRESS
  |
  | Open Consultation
  v
Consultation Page
```

Queue actions are Dev 4 APIs.

Dev 5 never writes QueueEntry directly.

---

# 3. Consultation Page

Route:

```text
/doctor/consultations/:bookingId
```

Page:

```text
SEHATY CLINIC
Doctor
Patient
Date

Reason
Documents

Consultation Note
[...........................]

Instructions / Treatment
[...........................]

[Save]
[Complete Consultation]
```

Dev 5 owns:

```text
Consultation
```

Minimal fields:

```text
id
bookingId
doctorUserId
note
instructions
createdAt
updatedAt
```

One Booking → one Consultation.

---

# 4. Consultation Security

Before read/write:

```text
JWT doctor
   |
   v
resolve doctor Resource
   |
   v
load Booking
   |
   v
Booking.resourceId == doctor Resource?
   |
   +-- no --> 403
   |
   +-- yes --> allow
```

Frontend must never choose trusted:

```text
doctorUserId
resourceId
```

Server resolves them.

---

# 5. Complete Consultation

```text
Save Consultation
      |
      v
POST Dev4 complete queue action
      |
      v
QueueEntry -> DONE
      |
      v
return /doctor
```

Booking state effects stay with Dev 3 / Dev 4 contract.

Dev 5 does not directly update Booking.

---

# 6. Patient Digital Summary

After consultation, patient may see:

```text
SEHATY CLINIC

Doctor: Dr Ahmed
Date: ...

Consultation Note
-----------------
...

Instructions / Treatment
------------------------
...

Doctor
Sehaty Clinic
```

This is a visit summary.

Do not claim:

```text
legal digital signature
official e-prescription
cryptographic doctor stamp
```

unless the team later implements them.

---

# 7. My Patients

Route:

```text
/doctor/patients
```

Only doctor-scoped patients.

```text
doctor Resource
      |
      v
Bookings for this Resource
      |
      v
unique Patients
```

Search:

```text
name only
```

Patient detail:

```text
Past visits
Allowed Documents
My Consultation summaries
```

Do not make clinic-wide patient access.

---

# 8. Realtime

Doctor Board listens to:

```text
queue.update
```

Flow:

```text
Reception checks patient in
        |
        v
Dev4 Queue update
        |
        v
resource:<id>
        |
        v
Doctor Board refreshes
```

On reconnect:

```text
GET Schedule/Slots again
GET Queue again
```

REST = source of truth.

---

# 9. Doctor Workspace — Keep / Drop

## Keep

```text
Doctor Day Board
Schedule + Slots
Queue status
Call
Start
Open Consultation
Complete
Simple note
Instructions
My Patients
Past visits
Live queue update
```

## Drop

```text
doctor schedule editing
time off
break system
priority queue editing
exam routing
no-show workflow
prescription database
drug interaction engine
vitals
full EHR
note version history
advanced autosave
```


---

# Sehaty — Dev 5 Integration Contracts

## Ownership Map

```text
Dev 1
Auth / JWT / Users / Roles

Dev 2
Clinic / ClinicMember
Resource
Doctor User <-> Resource
Schedule
Slot

Dev 3
Booking
Documents

Dev 4
Reception
Chat
QueueEntry
Queue actions

Dev 5
Notifications
Analytics
Realtime infrastructure
Design system
i18n / RTL
Doctor UI
Consultation
Docker platform
```

---

# From Dev 1

Dev 5 needs:

```text
JWT verification
req.user.id
user role
doctor role
admin role
frontend session/token
```

Do not create another auth system.

---

# From Dev 2

Dev 5 needs:

```text
logged doctor -> linked Resource
doctor Schedule read
doctor Slots read
Clinic timezone
Resource name/type
```

Suggested read contract:

```text
GET /resources/me
GET /resources/me/schedule
GET /resources/:id/slots?date=YYYY-MM-DD
```

Dev 5 does not write:

```text
Resource
Schedule
Slot
```

---

# From Dev 3

Dev 5 needs doctor-safe reads:

```text
Booking details
Patient display data
Reason
Documents
Past visits
```

Suggested contracts:

```text
GET /doctor/bookings/:bookingId
GET /doctor/patients?q=
GET /doctor/patients/:patientId
```

Exact routes can change.

Important:

```text
Dev 3 owns Booking/Documents writes.
```

Dev 5 does not update Booking directly.

---

# From Dev 4

Dev 5 needs:

```text
GET  /queue/:resourceId
POST /queue/:entryId/call
POST /queue/:entryId/start
POST /queue/:entryId/complete
```

Queue FSM:

```text
WAITING
   |
   | call
   v
CALLED
   |
   | start
   v
IN_PROGRESS
   |
   | complete
   v
DONE
```

Dev 4 emits:

```text
queue.update
patient.called
booking.approved
booking.rejected
```

Dev 5 does not write QueueEntry directly.

---

# Notification Event Contract

```text
booking.submitted
{
  bookingId,
  patientId
}
```

Recipient:

```text
Reception/Admin
```

```text
booking.approved
{
  bookingId,
  patientId
}
```

Recipient:

```text
Patient
```

```text
booking.rejected
{
  bookingId,
  patientId
}
```

Recipient:

```text
Patient
```

```text
patient.called
{
  bookingId,
  patientId,
  resourceId
}
```

Recipient:

```text
Patient
```

Event rule:

```text
domain action COMMIT
       |
       v
emit internal event
       |
       v
Dev5 saves Notification
```

Do not emit before successful domain write.

---

# Realtime Contract

One shared gateway.

Rooms:

```text
user:<userId>
resource:<resourceId>
```

Events:

```text
notification.created
queue.update
chat.message
chat.typing
```

Authentication:

```text
Socket handshake
      |
      v
JWT verify
      |
      v
user room
```

No arbitrary:

```text
join user:<someone-else>
```

---

# Analytics Read Contract

Dev 5 reads:

```text
Booking
QueueEntry
Resource
Clinic timezone
```

Metrics:

```text
Bookings Today
Average Wait Today
Patients Seen Today
Patients Seen per Doctor
```

Preferred timestamps from Dev 4:

```text
enqueuedAt
calledAt
completedAt
```

Average wait:

```text
calledAt - enqueuedAt
```

Doctor load:

```text
DONE today
group by doctor Resource
```

---

# Consultation Contract

Dev 5 owns:

```text
Consultation
```

Minimal model:

```text
id
bookingId
doctorUserId
note
instructions
createdAt
updatedAt
```

Security:

```text
doctor Resource
      |
      v
Booking.resourceId
      |
      v
must match
```

Documents remain Dev 3 owned.

Queue complete remains Dev 4 owned.

---

# Never Do This

```text
Dev5 prisma.booking.update(...)
Dev5 prisma.queueEntry.update(...)
Dev5 prisma.resource.update(...)
Dev5 prisma.schedule.update(...)
Dev5 prisma.slot.update(...)
Dev5 prisma.document.update(...)
```

Use owner APIs/services instead.


---

# Sehaty — Dev 5 Final Checklist

Verified against the implementation on 2026-11-09. See `docs/DEV5_IMPLEMENTATION.md`
for commands, evidence and limitations. Checkmarks cover the Dev5.md MVP; they do
not claim full matching of newer Figma screens or a merged PR.

## Platform

### Notifications

```text
[x] Notification model
[x] GET /notifications
[x] mark one read
[x] mark all read
[x] JWT identity
[x] ownership check
[x] 4 internal events
[x] live notification.created (existing wire event: notification)
[x] frontend bell
[x] unread count
[x] /notifications page
```

### Analytics

```text
[x] GET /analytics/summary
[x] Admin only
[x] Bookings Today
[x] Average Wait Today
[x] Patients Seen Today
[x] Doctor Load
[x] /admin/analytics
[x] 3 KPI cards
[x] 1 simple chart
```

### Realtime

```text
[x] One shared Socket.IO server/namespace (existing AppGateway + ChatGateway)
[x] JWT handshake
[x] user:<id>
[x] resource:<id>
[x] notification.created (existing wire event: notification)
[x] queue.update (existing wire event: queue-updated)
[x] chat can reuse gateway
[x] frontend shared socket hook
[x] reconnect -> REST reload
```

### Design / i18n / RTL

```text
[x] One component library
[x] 10 reusable components
[x] EN
[x] AR
[x] language switcher
[x] Arabic -> RTL
[x] core strings use t()
[x] backend status mapping
```

---

# Doctor Workspace

### Doctor Day Board

```text
[x] /doctor
[x] resolve logged doctor Resource
[x] load Schedule
[x] load Slots
[x] load Queue
[x] show merged day board
[x] click patient slot
[x] Call
[x] Start
[x] Open Consultation
[x] live queue.update (existing wire event: queue-updated)
```

### Consultation

```text
[x] /doctor/consultations/:bookingId
[x] doctor authorization
[x] patient info
[x] reason — Dev3 appointment reason, read only, with translated empty state
[x] documents read only
[x] Consultation model
[x] note
[x] instructions
[x] save
[x] complete through Dev4
[x] return to Doctor Board
```

### My Patients

```text
[x] /doctor/patients
[x] search by name
[x] only scoped patients
[x] patient detail
[x] past visits
[x] allowed documents
[x] own consultation summaries
```

---

# Docker

```text
[x] docker compose up
[x] PostgreSQL
[x] Backend
[x] Frontend
[x] MinIO
[x] nginx
[x] .env.example
[x] Prisma migrations/startup
[x] frontend env wiring
[x] WebSocket proxy
[x] HTTPS proxy
[x] MinIO bucket setup if needed
```

---

# Manual Flow Test

```text
Doctor login
   |
   v
Doctor Day Board
   |
   v
Patient WAITING
   |
   v
Call
   |
   v
CALLED
   |
   v
Start
   |
   v
IN_PROGRESS
   |
   v
Open Consultation
   |
   v
Save Note + Instructions
   |
   v
Complete
   |
   v
DONE
   |
   v
Back to Doctor Day Board
```

Notification test:

```text
Reception approves Booking
       |
       v
booking.approved
       |
       v
Notification saved
       |
       v
Patient receives live notification
```

---

# Stop Scope

Do not add before MVP is finished:

```text
breaks
no-show
exam routing
doctor schedule editing
time off
prescription database
drug interactions
vitals
full EHR
advanced analytics
Redis realtime
notification retries
Storybook
dark mode
```

Finish core first.
