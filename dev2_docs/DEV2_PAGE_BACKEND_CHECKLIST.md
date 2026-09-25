         # Dev 2 — Page-to-Backend Checklist

This document translates Dev 2's static HTML designs into backend work.

`sehatynewversion.html` is a visual specification, not the real frontend.
Each button, filter, table, or displayed value below is mapped to the data and
backend request needed to make it real.

## Status legend

- `[x]` Ready and verified
- `[~]` Partly ready
- `[ ]` Missing
- `[TEAM]` Another developer owns part of the result
- `[DECIDE]` We must agree on the contract before implementing it

## Dev 2 pages

| Design | Page/component | Current state |
|---|---|---|
| `pt2` | Find care / advanced search | Backend partially ready; real frontend route is a stub |
| `pt3` | Resource detail | Basic lookup only |
| `ad4` | Organizations | Database foundation only |
| `ad5` | Doctors and machines | Core Resource CRUD and admin authorization ready; richer fields/UI missing |
| `adx6` | Schedule management | Basic Prisma model only |
| `ds14` | Shared slot and period picker | Slot backend ready; component and periods missing |

---

# pt2 — Find Care

## What the patient can do

- Search doctors and machines by text.
- Filter by doctor or machine.
- Filter by date: today, tomorrow, or this week.
- Filter by morning or afternoon.
- Filter by spoken language.
- Filter by maximum waiting time.
- Sort by soonest available, shortest wait, or name.
- Move between result pages.
- Open Resource details.
- Start booking a Resource.

## Main request

The following is a future page-design target, **not a request accepted by the
current API**. Today, `GET /resources` accepts only `q`, `type`, `status`,
`sort=name|avgServiceMin`, `page`, and `pageSize`. It rejects `clinicId` and
unimplemented availability filters with `400`; the server will bind searches
to the active Clinic in the later Clinic workflow.

```http
GET /resources
  ?q=x-ray
  &type=MACHINE
  &status=ONLINE
  &clinicId=clinic-main
  &date=2026-09-15
  &period=MORNING
  &language=fr
  &maxWaitMin=30
  &sort=nextAvailable
  &page=1
  &pageSize=10
```

## Query parameters

| Parameter | Purpose | State |
|---|---|---|
| `q` | Search the Resource name | `[x]` Basic support |
| `type` | Doctor or machine | `[x]` Basic support |
| `status` | Online/offline/etc. | `[x]` Basic support |
| `page` | Requested result page | `[x]` Basic support |
| `pageSize` | Results per page | `[x]` Basic support |
| `sort` | `name` or `avgServiceMin`, ascending | `[x]` Validated |
| `clinicId` | Server-side active-Clinic scope, not a patient query parameter | `[ ]` Planned with Clinic workflow; public input rejected |
| `date` | Find availability on a date | `[ ]` Missing |
| `period` | Morning or afternoon availability | `[ ]` Missing |
| `language` | Spoken language | `[ ]` Missing data and filter |
| `maxWaitMin` | Maximum live waiting time | `[ ] [TEAM]` Dev 4 supplies queue data |

## Required result shape

This is the future enriched page target. The accepted B2 list envelope is
`{ items, total, page, pageSize }` with uppercase Prisma enums. Fields such as
`nextAvailableAt`, `availableSlotCount`, and `waitingNow` are not implemented;
`ONLINE` does not mean a Slot is currently available.

```json
{
  "items": [
    {
      "id": "resource-id",
      "clinicId": "clinic-main",
      "type": "MACHINE",
      "name": "X-Ray unit",
      "status": "ONLINE",
      "avgServiceMin": 12,
      "room": "6",
      "publicDescription": "Chest, limb and dental radiography",
      "languages": ["ar", "fr"],
      "photoUrl": null,
      "requiresReferral": true,
      "nextAvailableAt": "2026-09-15T15:40:00.000Z",
      "availableSlotCount": 6,
      "waitingNow": 2
    }
  ],
  "total": 7,
  "page": 1,
  "pageSize": 10
}
```

## Data and logic checklist

- `[x]` Resource name, type, status and average service time exist.
- `[x]` Basic text search exists.
- `[x]` Basic pagination returns `total`.
- `[x]` Validate enum filters instead of accepting arbitrary strings.
- `[x]` Validate `sort`, `page`, and `pageSize` (maximum 100).
- `[ ]` Bind Resource search to the active Clinic server-side; public
  `clinicId` input is rejected for the single-Clinic MVP.
- `[ ]` Add Resource languages.
- `[ ]` Add room and public description.
- `[ ]` Add referral/document requirement information.
- `[ ]` Calculate the next available slot.
- `[ ]` Calculate available slots for the selected date.
- `[ ]` Keep unavailable Resources visible with their next free date.
- `[TEAM]` Get queue waiting time from Dev 4.
- `[x]` Keep the B2 `{ items, total, page, pageSize }` envelope and uppercase
  Prisma enum values; frontend display mapping is separate.

---

# pt3 — Resource Detail

## What the patient can do

- Read full doctor or machine details.
- See location and room.
- See required documents.
- See weekly availability and free-slot counts.
- See current queue information.
- Choose exact-slot or period booking.
- Hold a selected slot and continue to Dev 3's booking wizard.

## Requests

```http
GET /resources/:id
GET /resources/:id/slots?date=2026-09-15
GET /periods/capacity?resourceId=:id&date=2026-09-15&period=MORNING
GET /queue/:resourceId/summary
POST /slots/:slotId/hold
```

`GET /queue/:resourceId/summary` is only a proposed dependency name. Dev 4 must
confirm their real HTTP/WebSocket contract.

## Required detail response

```json
{
  "id": "doctor-id",
  "clinicId": "clinic-main",
  "type": "DOCTOR",
  "name": "Dr Leila Benomar",
  "status": "ONLINE",
  "avgServiceMin": 20,
  "room": "2",
  "publicDescription": "General medicine for adults and children over 6.",
  "languages": ["ar", "fr"],
  "photoUrl": null,
  "bookingModes": ["EXACT_SLOT", "PERIOD"],
  "periodCapacity": 20,
  "requiredDocumentTypes": ["NATIONAL_ID", "CNSS_CARD"],
  "clinic": {
    "name": "Sehaty — Maârif",
    "address": "14 rue Ibn Batouta, Maârif, Casablanca"
  }
}
```

## Data and logic checklist

- `[x]` Basic `GET /resources/:id` route exists.
- `[x]` It returns a raw Resource row and returns `404` when missing.
- `[x]` Slots can be listed for one date.
- `[x]` Secure slot holding is complete.
- `[x]` Return `404` for an unknown Resource.
- `[ ]` Return the Clinic name and address safely.
- `[ ]` Add room, description, languages and photo URL.
- `[ ]` Add booking modes and period capacity.
- `[ ]` Add Resource document requirements.
- `[ ]` Return or calculate weekly availability summaries.
- `[ ]` Implement period-capacity calculation.
- `[TEAM]` Dev 1 supplies linked doctor identity/account details.
- `[TEAM]` Dev 3 owns the final Booking and patient-document state.
- `[TEAM]` Dev 4 supplies live queue count and delay.

---

# ad4 — Organizations

In the backend, a `Clinic` represents an organization.

## What the admin can do

- List organizations.
- Create an organization.
- Select and view one organization.
- Edit organization details.
- Archive/delete an organization safely.
- List its members.
- Add a member.
- Change a member's role.
- Remove or cancel a member invitation.
- View Resources belonging to the organization.
- View its opening hours.

## Organization requests

```http
GET    /clinics
POST   /clinics
GET    /clinics/:id
PATCH  /clinics/:id
DELETE /clinics/:id
```

## Proposed create/update body

```json
{
  "name": "Sehaty — Maârif",
  "shortCode": "NBD-MAA",
  "type": "CLINIC",
  "address": "14 rue Ibn Batouta, Maârif, Casablanca",
  "contactEmail": "hello@sehaty.care",
  "phone": "+212 5 22 00 00 00",
  "defaultLanguage": "fr",
  "timezone": "Africa/Casablanca"
}
```

## Member requests

```http
GET    /clinics/:clinicId/members
POST   /clinics/:clinicId/members
PATCH  /clinics/:clinicId/members/:memberId
DELETE /clinics/:clinicId/members/:memberId
```

## Proposed member body

```json
{
  "userId": "user-id",
  "staffRole": "DOCTOR"
}
```

## Organization data checklist

- `[x]` Clinic ID and name exist.
- `[x]` Clinic-to-members relation exists.
- `[x]` Clinic-to-resources relation exists.
- `[ ]` Add unique short code.
- `[ ]` Add organization type: clinic, laboratory, or partner.
- `[ ]` Add address, contact email and phone.
- `[ ]` Add default language and timezone.
- `[ ]` Add an archive/status field for safe deletion.
- `[ ]` Add Clinic DTOs, controller, service and module.
- `[ ]` Add organization CRUD tests.

## Membership logic checklist

- `[x]` ClinicMember stores clinic ID, user ID and staff role.
- `[x]` Duplicate membership is prevented by a database unique constraint.
- `[ ]` Add list/add/change-role/remove service methods.
- `[ ]` Verify that the User exists through the agreed Dev 1 contract.
- `[ ]` Add joined/created timestamp.
- `[DECIDE]` Decide whether invitation state is required in the first version.
- `[ ]` Never delete Dev 1's User when membership is removed.
- `[ ]` Prevent removal of the organization's final administrator.
- `[ ]` Revoke organization access after member removal.
- `[TEAM]` Dev 1 owns User identity, JWT sessions and global roles.

## Organization scoping rules

```text
Authenticated user
        ↓
Global admin permission
        ↓
ClinicMember for selected Clinic
        ↓
Allowed action inside that Clinic only
```

- `[ ]` Scope Resource reads/writes by Clinic.
- `[ ]` Scope Schedule reads/writes by Clinic.
- `[ ]` Scope member management by Clinic.
- `[ ]` Patients must not become staff members automatically.
- `[ ]` Partner organizations can be made read-only if the team keeps that design.

## Safe deletion rule

`DELETE /clinics/:id` should archive the Clinic, not physically delete it.
Physical deletion is dangerous because the current relations can cascade into
members, Resources, schedules and slots.

---

# ad5 — Doctors and Machines

Doctors and machines are both stored as `Resource` rows.

## What the admin can do

- List all Resources in the selected organization.
- Filter the list by doctor or machine.
- Create a Resource.
- Edit a Resource.
- Change whether it is bookable.
- Change its operational status.
- Open schedule editing.
- Retire a Resource without removing its history.

## Requests

```http
GET    /resources?type=DOCTOR
POST   /resources
GET    /resources/:id
PATCH  /resources/:id
DELETE /resources/:id
```

The three write routes require a valid JWT with the global `admin` role. The
GET routes remain public. Clinic-scoped authorization is still pending.

## Proposed complete Resource body

```json
{
  "clinicId": "clinic-main",
  "type": "DOCTOR",
  "name": "Dr Leila Benomar",
  "status": "ONLINE",
  "avgServiceMin": 20,
  "linkedStaffUserId": "user-id",
  "room": "2",
  "languages": ["ar", "fr"],
  "bookingModes": ["EXACT_SLOT", "PERIOD"],
  "periodCapacity": 20,
  "requiredDocumentTypes": ["NATIONAL_ID", "CNSS_CARD"],
  "publicDescription": "General medicine for adults and children over 6.",
  "photoUrl": null
}
```

## Current Resource CRUD checklist

- `[x]` Resource DTO validates existing core fields.
- `[x]` A valid Resource can be created.
- `[x]` Invalid basic input returns `400`.
- `[x]` Resource creation checks that the Clinic exists and returns `404` when it does not.
- `[ ]` Add the agreed missing Resource fields to Prisma and DTOs.
- `[x]` Update an existing Resource.
- `[x]` Keep Resource IDs as strings; remove the incorrect unary `+` conversion.
- `[x]` Return `404` when a Resource does not exist.
- `[x]` Retire by setting `status = RETIRED`.
- `[x]` Never physically delete its slots or history.
- `[x]` Add automated CRUD tests.
- `[x]` Require JWT authentication and the global `admin` role for writes.
- `[x]` Keep Resource reads public.
- `[x]` Add automated `401`, `403`, admin-success, and public-read tests.
- `[ ]` Add Clinic-scoped authorization after the team freezes its membership rules.

## Values that should be derived instead of stored

| Design label | Backend source |
|---|---|
| Bookable | Usually `Resource.status === ONLINE` plus schedule availability |
| Not in today | Today's Schedule/exception data |
| Idle for 13 min | Dev 4 queue/activity data |
| In use | Dev 4 queue/activity data |
| Next free | Dev 2 Slot query |
| Appointments already booked | Dev 3 Booking query/contract |

## Cross-team decisions

- `[TEAM]` Dev 1: how a DOCTOR Resource links to a User or ClinicMember.
- `[TEAM]` Dev 3: format and ownership of required-document rules.
- `[TEAM]` Dev 5/shared platform: how photographs are uploaded and stored.
- `[TEAM]` Dev 4: live status such as idle/in use must not corrupt Resource status.

---

# adx6 — Schedule Management

## What the admin can do

- View one week for every Resource.
- Move to previous/next/current week.
- Add or edit working-time blocks.
- Copy a previous week.
- Add Resource-specific exceptions.
- Add whole-Clinic closures.
- See how many existing bookings are affected.
- Resolve affected bookings.
- Publish changes and regenerate safe future slots.

## Core schedule requests

```http
GET    /schedules?clinicId=:clinicId&weekStart=2026-09-14
POST   /schedules
PATCH  /schedules/:id
DELETE /schedules/:id
```

## Proposed schedule body

```json
{
  "resourceId": "resource-id",
  "dayOfWeek": 1,
  "startTime": "08:30",
  "endTime": "12:00"
}
```

## Schedule checklist

- `[x]` Basic Schedule Prisma model exists.
- `[x]` It can represent multiple time blocks on one weekday.
- `[ ]` Add Schedule DTOs, controller, service and module.
- `[ ]` Validate `dayOfWeek`.
- `[ ]` Validate `startTime < endTime`.
- `[ ]` Reject overlapping blocks for the same Resource/day.
- `[ ]` Verify that the Resource exists and is in the selected Clinic.
- `[ ]` Add admin and Clinic-scoped authorization.
- `[ ]` Add schedule CRUD tests.

## Slot-generation logic

```text
Schedule start
      ↓
Create a slot of avgServiceMin
      ↓
Advance by avgServiceMin
      ↓
Stop before a partial slot passes Schedule end
```

- `[ ]` Generate future slots from a Schedule.
- `[ ]` Prevent duplicate slots.
- `[ ]` Do not generate a partial slot beyond closing time.
- `[ ]` Never silently delete a `BOOKED` slot.
- `[ ]` Preserve active holds safely during schedule changes.
- `[ ]` Regenerate only the safe future range.

## Exceptions and closures

The current schema cannot represent a one-date absence, maintenance window, or
Clinic holiday. A new model/contract is required.

Possible requests:

```http
GET    /schedule-exceptions?clinicId=:clinicId&from=...&to=...
POST   /schedule-exceptions
PATCH  /schedule-exceptions/:id
DELETE /schedule-exceptions/:id
```

Possible fields:

```text
clinicId
resourceId (null means the whole Clinic)
date
startTime/endTime or allDay
type: ABSENCE | MAINTENANCE | CLOSURE
reason
```

- `[ ]` Add the exception schema and migration.
- `[ ]` Block or remove only safe unbooked slots.
- `[ ] [TEAM]` Ask Dev 3 for affected Booking information.
- `[ ] [TEAM]` Dev 3 owns moving/cancelling Booking records.
- `[ ] [TEAM]` Dev 5 owns sending notifications/audit events.

## Design features that can follow the safe core

- `[ ]` Copy last week.
- `[DECIDE]` Decide whether draft/publish is required or changes can publish directly.
- `[TEAM]` Push live availability changes through Dev 5's shared gateway.

---

# ds14 — Slot and Period Picker

This is a reusable frontend component owned by Dev 2 and consumed by Dev 3's
booking wizard. This section lists the backend calls it needs.

## Exact-slot requests

```http
GET  /resources/:resourceId/slots?date=2026-09-15
POST /slots/:slotId/hold
POST /slots/:slotId/release
```

## Period request

```http
GET /periods/capacity
  ?resourceId=:resourceId
  &date=2026-09-15
  &period=MORNING
```

## Exact-slot backend checklist

- `[x]` List slots for one Resource and date.
- `[x]` Hide ownership/token data from public listing.
- `[x]` Show expired holds as effectively available.
- `[x]` Hold an available slot for five minutes.
- `[x]` Prevent two users from holding the same slot.
- `[x]` Secure release by user and token.
- `[x]` Secure confirmation by user, token, expiry and Resource status.
- `[x]` Automatically clean expired holds.
- `[ ]` Optionally return daily free counts efficiently for week navigation.

## Period-capacity checklist

- `[ ]` Define MORNING/AFTERNOON time boundaries.
- `[ ]` Find eligible ONLINE Resources.
- `[ ]` Count remaining bookable capacity.
- `[ ]` Exclude active holds, booked slots and blocked slots.
- `[ ]` Treat expired holds as available.
- `[ ]` Return total, used and remaining capacity.
- `[ ]` Add tests for full and available periods.

## Frontend-only behaviors for later

These do not require new backend business logic:

- Re-fetch slots when the tab regains focus.
- Display the five-minute countdown.
- Keyboard navigation between dates/slots.
- Disable full days without hiding them.
- Show held slots as disabled.
- Render loading, empty, error and expired states.

---

# Proposed Prisma/data changes

These are candidates from the design audit. We must agree on exact fields and
ownership before writing a migration.

## Clinic candidates

```text
shortCode
type
address
contactEmail
phone
defaultLanguage
timezone
status or archivedAt
```

## ClinicMember candidates

```text
createdAt/joinedAt
membershipStatus (only if invitations are included)
```

## Resource candidates

```text
linkedStaffUserId
room
languages
bookingModes
periodCapacity
requiredDocumentTypes
publicDescription
photoUrl
requiresReferral
```

## New ScheduleException candidate

```text
clinicId
resourceId?
date
startTime?
endTime?
allDay
type
reason
```

---

# Fast implementation order

This order minimizes rewriting and respects dependencies. We will still take one
small, explained task at a time.

1. Stabilize the Resource search/detail contract and query validation.
2. Freeze the missing Clinic and Resource field contract.
3. Create only the approved Prisma migration for agreed fields.
4. Build Schedule CRUD.
5. Generate and safely regenerate Slots from Schedules.
6. Build Clinic/Organization CRUD.
7. Build ClinicMember management and Clinic scoping.
8. Build period-capacity calculation.
9. Freeze contracts with Dev 1, Dev 3, Dev 4 and Dev 5.
10. Build the real Dev 2 frontend pages/components.

---

# Current immediate task

B2 Resource search/detail validation and the single-Clinic PATCH restriction
are verified. The next backend task is B3 Schedule CRUD:

```text
Agree on Schedule list/create contracts
→ create Schedule DTO, module, controller, and service
→ validate weekday and strict times
→ reject overlaps for a Resource/day
→ protect mutations with admin authorization
→ add focused tests and pass the backend build
```

Active-Clinic binding remains a later Clinic-workflow task; do not expose a
public `clinicId` filter in this single-Clinic MVP.
