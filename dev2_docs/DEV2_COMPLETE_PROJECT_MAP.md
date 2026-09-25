# Dev 2 — Complete Project Map

Last repository audit: **2026-09-25**

This is the current source of truth for Dev 2 execution. It combines the real
repository state, completed work, remaining backend and frontend work,
cross-team dependencies, testing, integration, and defense preparation.

**Current scope decision:** deliver one Clinic in the MVP. Keep the existing
`Clinic`, `ClinicMember`, and `Resource.clinicId` relationships so multiple
Clinics can be supported later. The patient search API does not accept a
client-selected `clinicId`, and Resource PATCH cannot change `clinicId`.
Server-side enforcement that creation and listing stay within the one active
Clinic is still pending with the Clinic workflow; the current database schema
does not enforce a one-Clinic limit by itself. Older multi-Clinic examples in
the design checklists are future scope, not current B2 acceptance criteria.

## Mandatory progress-tracking rule

- This file records what is verified locally.
- This file is the single progress source of truth for Dev 2.
- Whenever a tracked task is completed, update this file in the **same work
  session**:
  1. Change its checkbox from `[ ]` to `[x]`.
  2. Add its listed weight to the relevant area and total Dev 2 percentage.
  3. Update `Last repository audit` and the verification evidence.
  4. Update the current checkpoint and exact next task.
- Never mark a task `[x]` only because code was written. It is complete only
  when its acceptance behavior is verified, its relevant tests pass, and the
  affected build passes.
- Use `[~]` for genuinely started but unverified work. A `[~]` item adds
  **zero** percentage until it becomes `[x]`.
- If verification later fails, change `[x]` back to `[~]` or `[ ]` and subtract
  its weight immediately.
- Percentages are calculated from the weighted checklist in Section 15; do not
  estimate them from file counts or number of checkboxes.
- It does **not** claim that GitHub issue or project-board statuses were changed.
- GitHub statuses must remain unchanged until Soufiane explicitly asks to
  update them.

### Current Dev 2 percentage

| Dev 2 area | Total weight | Completion inside area | Current global contribution |
| --- | ---: | ---: | ---: |
| Backend | 50% | **63%** | **31.50%** |
| Functional frontend | 35% | **0%** | **0.00%** |
| Integration, testing and release | 15% | **0%** | **0.00%** |
| **Total Dev 2 progress** | **100%** |  | **31.50%** |

The backend percentage is feature-weighted. It credits the verified database,
Resource CRUD/search foundation, verified Resource authorization, and secure
Slot lifecycle. It does not count Prisma models, static screens, written code,
manual plans, or unverified tests as finished features.

## 1. Current checkpoint

```text
Branch:             dev2-HMSTRX
Local HEAD:         B2/docs commit on dev2-HMSTRX (see git log)
Remote checkpoint:  8324686 (last known; fetch blocked by HTTPS auth)
Git state:          local branch ahead of last-known origin by one commit;
                    push attempted but blocked by missing GitHub credentials
Backend build:      passed on 2026-09-25
Manual Phase 3:     passed
Full unit suite:    passed on 2026-09-25; 56 tests across 8 suites
Resource auth:      13 tests passed across 2 focused suites
B2 focused tests:   26 passed across service and HTTP-validation suites
B2 manual smoke:    user reports expected 400 / 400 / 404 results for invalid
                    pageSize, invalid Slot date, and unknown Resource Slots
B2 admin PATCH:    user reports 400 "Resource clinic cannot be changed";
                    follow-up GET still shows clinic-main
Frontend build:     passed on 2026-09-21
Prisma schema:      valid when the root environment is loaded
Concurrency E2E:    passed on 2026-09-22 against the isolated sihaty_test
                    database; exactly one simultaneous hold succeeded
Docker baseline:    PostgreSQL container is healthy; sihaty_test exists and
                    has the committed Prisma migrations applied
```

Latest local commit (this document is included in it):

```text
feat(resources): validate queries and consolidate Dev 2 docs
```

The B2 Resource changes, safe test-environment example, and documentation
relocation are committed locally. The only remaining untracked file is
`dev2_docs/DEV2_NEXT_CHAT_HANDOFF.md`; it was excluded because the user asked
that it never be read, so its contents were not reviewed for publication.

The real `backend/.env.test` is intentionally ignored and must never be
committed because it contains local database credentials.

Unrelated local artifacts must not be committed without review:

```text
.postman/
postman/
DEV2_NEXT_CHAT_HANDOFF.md
DEV2_NEXT_CHAT_HANDOFF.md:Zone.Identifier
```

## 2. Dev 2 ownership boundary

Dev 2 owns:

```text
Clinic / Organization
ClinicMember
Resource
Schedule
Slot lifecycle and availability
Resource search
Period capacity
Patient search frontend
ResourcePicker / slot picker
Dev 2 admin pages for organizations, resources, schedules, and staff
```

Dev 2 does not own:

```text
User identity, login, JWT and global RBAC       -> Dev 1
Booking records, documents and final booking   -> Dev 3
Queue, ETA and chat                             -> Dev 4
Shared design system, i18n and realtime         -> Dev 5
```

Golden rule: Dev 2 enforces rules for Dev 2 tables and exposes stable APIs.
Other developers keep ownership of their own records and workflows.

## 3. Existing documentation map

| File | Purpose | Current reliability |
| --- | --- | --- |
| `DEV2_COMPLETE_PROJECT_MAP.md` | Current complete execution map | Primary roadmap |
| `DEV2_NEXT_CHAT_HANDOFF.md` | Exact resume point for the next session | Current summary is at the top; file also contains an old appended transcript |
| `DEV2_AGENT_WORKING_RULES.md` | Teaching, coding, Git, and ownership rules | Authoritative working rules |
| `DEV2_AGENT_WORKING_MAP.md` | Architecture and original phase design | Useful, but its resume marker is obsolete |
| `DEV2_API_TEST_FLOW.md` | API/Postman examples and endpoint behavior | Current through verified Phase 3 authorization |
| `DEV2_PAGE_BACKEND_CHECKLIST.md` | Backend requirements inferred from UI designs | Useful backlog; some Phase 2 checkboxes are stale |
| `DEV2_TO_DEV3_HANDOFF.md` | Slot/resource contract for Dev 3 | Useful; some “not ready” items are stale |
| `GLOSSARY.md` | Defense-friendly explanations | Current through completed Slot/Resource work |
| `Dev2.md` | Original high-level assignment | Scope reference, not current progress |

When documents disagree, trust actual source code and tests first, then this
map, then the older checklists.

## 4. Actual repository map

### Backend foundation

```text
backend/src/app.module.ts                 root NestJS wiring and root .env loading
backend/src/main.ts                       application bootstrap and validation pipe
backend/src/prisma/                       shared Prisma connection
backend/prisma/schema.prisma              unified team database schema
backend/prisma/migrations/                committed database history
backend/prisma/seed.ts                    sample Clinic, Resources and Slots
backend/prisma/seed-rbac.ts               roles and permissions
backend/prisma/seed-dev-users.ts          development staff accounts
```

### Dev 1 integration used by Dev 2

```text
backend/src/auth/guards/jwt-auth.guard.ts
backend/src/auth/guards/roles.guard.ts
backend/src/auth/decorators/roles.decorator.ts
backend/src/auth/interfaces/jwt-payload.interface.ts
backend/src/auth/auth.module.ts
```

### Dev 2 backend implemented now

```text
backend/src/resources/resources.controller.ts
backend/src/resources/resources.service.ts
backend/src/resources/resources.module.ts
backend/src/resources/dto/
backend/src/resources/*.spec.ts

backend/src/slots/slots.controller.ts
backend/src/slots/slots.service.ts
backend/src/slots/slots-cleanup.service.ts
backend/src/slots/dto/
backend/src/slots/*.spec.ts
backend/test/slots-concurrency.e2e-spec.ts
```

### Dev 2 backend not created yet

```text
backend/src/clinics/
backend/src/clinic-members/       (exact name must be agreed)
backend/src/schedules/
backend/src/periods/              (exact name must be agreed)
```

The Prisma `Clinic`, `ClinicMember`, `Resource`, `Schedule`, and `Slot` models
already exist, but only Resources and Slots currently have working HTTP/service
modules.

### Dev 2 frontend state

```text
frontend/src/app/search/SearchPage.tsx
    A substantial static/demo Search UI exists with hard-coded RESOURCES.
    It is not connected to the backend.

frontend/src/app/routes.tsx
    /search is still routed to DevStub, not SearchPage.
    /admin/organizations is a DevStub.
    /admin/resources is a DevStub.
    /admin/schedules is a DevStub.

frontend/src/app/admin/ClinicSettingsPage.tsx
    Static form exists, but it is not connected to a Clinic API.

ResourcePicker
    No real Dev 2 ResourcePicker component exists yet.
```

## 5. Feature status matrix

| Area | Implemented and verified | Still required |
| --- | --- | --- |
| Resource reads | List, search by name, validated type/status/sort/pagination, total, detail `404`, strict daily Slot date, unknown-Resource Slot `404` | Freeze response contract with consumers; richer response and derived availability later |
| Resource writes | Create with Clinic check, partial update, reject PATCH `clinicId`, not-found handling, retirement instead of deletion | Bind creation to the active Clinic; richer agreed fields later |
| Resource authorization | POST/PATCH/DELETE use JWT + Roles guards + admin role; manual and automated `401/403/success` behavior passed | Clinic-scoped authorization after the ClinicMember contract is ready |
| Public access | All three Resource GET routes pass without JWT, including automated regression coverage | Maintain regression coverage while Resource queries evolve |
| Slot lifecycle | Secure hold/release/book, owner/token/expiry checks, offline rejection, atomic transitions | Final atomic integration with Dev 3 Booking |
| Expired holds | Defensive recovery, scheduled cleanup, public effective availability | Maintain coverage during future generation changes |
| Slot concurrency | Unit and real-database concurrent hold coverage exists | Re-run after Schedule generation changes |
| Schedule storage | Prisma model exists | Entire API, validation, authorization, tests |
| Slot generation | Seed creates sample Slots | Production generation/regeneration from Schedules |
| Clinic | Prisma model has minimal ID/name | Rich fields, CRUD, retirement, authorization, tests |
| ClinicMember | Prisma model and uniqueness exist | Complete member API and organization safety rules |
| Period capacity | Not implemented | Contract, calculation, endpoint, tests |
| Patient search UI | Static visual implementation exists | Real route, API mapping, loading/error/empty states |
| ResourcePicker | Not implemented | Component and integration contract with Dev 3 |
| Admin UI | Dev stubs/static settings only | Resources, schedules, organizations, staff workflows |

## 6. Completed work — do not repeat

### Phase 0 — Database foundation

- [x] Core Dev 2 Prisma models exist.
- [x] Schedule model exists.
- [x] Slot hold ownership, token, and expiration fields exist.
- [x] Useful Slot uniqueness/indexing constraints exist.
- [x] Migration history exists.

### Phase 1 — Secure Slot lifecycle

- [x] Hold actions require JWT authentication.
- [x] Authenticated user ID comes from JWT `sub`.
- [x] Hold tokens are server-generated 64-character cryptographic values.
- [x] Holds expire after five minutes.
- [x] Release checks owner and token atomically.
- [x] Booking checks owner, token, expiration, and Resource status atomically.
- [x] Past Slots and non-ONLINE Resources cannot be held.
- [x] Release cannot change a BOOKED Slot.
- [x] Expired holds recover defensively and through scheduled cleanup.
- [x] Public Slot responses hide private hold data.
- [x] Simultaneous hold attempts allow exactly one winner.
- [x] Unit and real-database concurrency coverage exists.

### Phase 2 — Resource CRUD

- [x] List/filter/search/sort/paginate Resources.
- [x] Return total count with pagination.
- [x] Find one Resource and return `404` when missing.
- [x] Read one Resource's Slots by UTC date.
- [x] Validate Clinic existence during creation.
- [x] Create Resource.
- [x] Partially update Resource using string IDs.
- [x] Return `404` for update/retirement of missing Resource.
- [x] Retire Resource by setting `RETIRED`.
- [x] Preserve Resource/Slot history instead of hard deletion.
- [x] Reject new holds when Resource is not ONLINE.
- [x] Resource service tests cover core CRUD behavior.

### Phase 3 — Resource authorization implemented and fully verified

Local verification is complete, but GitHub statuses were deliberately not
changed.

- [x] Reviewed Dev 1 JWT and role guards.
- [x] Imported `AuthModule` into `ResourcesModule`.
- [x] Protected Resource creation with JWT + admin role.
- [x] Protected Resource updates with JWT + admin role.
- [x] Protected Resource retirement with JWT + admin role.
- [x] Kept Resource reads public.
- [x] Kept Slot mutations JWT-protected without making them admin-only.
- [x] Manual tests passed: no JWT `401`, patient `403`, admin succeeds.
- [x] Manual admin create/update/retire database results passed.
- [x] Manual patient Slot hold/release regression passed.
- [x] Automated Resource permission tests.
- [x] Authorization guide/checklist updates and full final checks.

## 7. Phase 3 closure and exact next work

### Next task A — restore the controller unit-test setup

File:

```text
backend/src/resources/resources.controller.spec.ts
```

Required work:

- [x] Mock `@nestjs/jwt` using the existing Slot controller test pattern.
- [x] Import `JwtAuthGuard` and `RolesGuard` in the test.
- [x] Override both guards for the controller-isolation test.
- [x] Run the focused Resource controller suite.

Reason: importing guards into the controller exposed the current Jest/ESM
configuration limitation. The production build and manual runtime work, but the
old isolation test needs explicit test doubles.

### Next task B — automated Resource permission behavior

- [x] No JWT on POST/PATCH/DELETE returns `401`.
- [x] Valid patient JWT on POST/PATCH/DELETE returns `403`.
- [x] Valid admin JWT reaches the mocked service.
- [x] GET list/detail/slots remain public.
- [x] Confirm rejected requests never call the service.
- [x] Run all backend unit suites.
- [x] Run the backend build.

### Next task C — close Phase 3 locally

- [x] Update `DEV2_API_TEST_FLOW.md` authorization rows and examples.
- [x] Correct stale Phase 2/3 items in `DEV2_PAGE_BACKEND_CHECKLIST.md`.
- [x] Update `DEV2_TO_DEV3_HANDOFF.md` stale readiness notes.
- [x] Add any new defense terms to `GLOSSARY.md`.
- [x] Update `DEV2_NEXT_CHAT_HANDOFF.md` with clean verified numbers.
- [ ] Push local commit(s) after GitHub authentication is available.
- [ ] Do not change GitHub issue/project statuses until explicitly requested.

Phase 3 exit condition:

```text
Automated permission tests pass
+ all backend unit tests pass
+ backend build passes
+ authorization documentation matches the code
```

Phase 3 satisfies this local exit condition. The next implementation task is
B2, Resource search/detail contract stabilization.

## 8. Remaining backend roadmap

### Phase 4 — Stabilize the Resource search/detail contract

Do this before connecting the frontend so the UI does not target a moving API.

- [x] Add DTO-based query validation for `type`, `status`, `sort`, `page`, and
      `pageSize`.
- [x] Reject invalid enum filters and invalid pagination with `400`.
- [x] Define maximum `pageSize` of 100 and allow only `name` or
      `avgServiceMin` sorting for the current API.
- [x] Reject public `clinicId` filtering for the single-Clinic MVP.
- [x] Reject Resource PATCH requests containing `clinicId`.
- [x] Validate strict `YYYY-MM-DD` Slot dates and return `404` for Slots of an
      unknown Resource.
- [ ] Bind Resource creation and listing to the one active Clinic during the
      Clinic workflow; the existing `clinicId` relation remains in the schema.
- [x] Agree on the B2 response envelope and enum casing: keep
      `{ items, total, page, pageSize }` and uppercase Prisma enum values.
      Frontend display labels and Slot-derived availability are separate.
- [ ] Remove the unused `contains` import from `resources.service.ts`.
- [ ] Decide and add only approved Resource fields:
  - room
  - public description
  - languages
  - photo URL
  - linked staff user ID
  - booking modes
  - period capacity
  - referral/document requirements
- [ ] Add an approved Prisma migration for agreed fields.
- [ ] Return Clinic public data safely in Resource detail.
- [ ] Derive next available Slot and daily availability counts.
- [ ] Keep unavailable Resources visible with an appropriate next-free value.
- [ ] Add focused service/controller tests.

Contract decisions must happen before schema changes. Dev 1 owns staff identity,
Dev 3 owns document/Booking state, Dev 4 owns queue data, and Dev 5 owns shared
upload infrastructure.

### Phase 5 — Schedule CRUD

Create a real schedule feature module:

```text
backend/src/schedules/
  schedules.module.ts
  schedules.controller.ts
  schedules.service.ts
  dto/create-schedule.dto.ts
  dto/update-schedule.dto.ts
```

Required behavior:

- [ ] List schedules by Clinic/week/Resource as agreed.
- [ ] Create schedule blocks.
- [ ] Partially update schedule blocks.
- [ ] Safely delete schedule rules.
- [ ] Validate `dayOfWeek`.
- [ ] Validate `startTime < endTime`.
- [ ] Allow multiple non-overlapping blocks on one day.
- [ ] Reject overlapping blocks for the same Resource/day.
- [ ] Confirm Resource exists and belongs to the selected Clinic.
- [ ] Protect mutations with JWT + admin authorization.
- [ ] Add Clinic scoping when membership rules are ready.
- [ ] Add unit and HTTP behavior tests.

### Phase 6 — Generate Slots from Schedules

```text
Schedule rule
→ split interval using Resource.avgServiceMin
→ create concrete future Slots
```

- [ ] Generate full Slots only; never cross the schedule end.
- [ ] Prevent duplicate Slot generation.
- [ ] Define safe generation horizon.
- [ ] Define safe regeneration after a schedule change.
- [ ] Never silently delete BOOKED Slots.
- [ ] Preserve or explicitly handle active HELD Slots.
- [ ] Coordinate affected Booking handling with Dev 3.
- [ ] Use transactions where multiple database changes must succeed together.
- [ ] Add boundary, duplicate, hold, and booked-history tests.

Schedule exceptions are a separate slice after core generation:

- [ ] Agree on absence, maintenance, and Clinic-closure contract.
- [ ] Add `ScheduleException` schema/migration if approved.
- [ ] Apply exceptions only to safe unbooked future Slots.
- [ ] Coordinate notifications with Dev 5 and Bookings with Dev 3.

### Phase 7 — Clinic / Organization major

This is a graded Dev 2 responsibility and must not be left as only a Prisma
table.

Clinic work:

- [ ] Freeze fields: short code, type, address, contact details, language,
      timezone, and safe archive/status behavior.
- [ ] Add approved migration.
- [ ] Build Clinic DTOs, controller, service, and module.
- [ ] List/create/read/update/archive Clinics.
- [ ] Add not-found and duplicate validation.
- [ ] Add authorization and tests.

ClinicMember work:

- [ ] List Clinic members.
- [ ] Add a User as a member.
- [ ] Change staff role.
- [ ] Remove membership without deleting Dev 1's User.
- [ ] Confirm User existence through an agreed Dev 1 contract.
- [ ] Prevent duplicate membership.
- [ ] Prevent removal of the final Clinic administrator.
- [ ] Revoke Clinic access after removal.
- [ ] Decide whether invitations are required for MVP.
- [ ] Add authorization, scoping, and tests.

Organization scoping:

- [ ] Define whether global `admin` alone is enough or Clinic membership is
      also required.
- [ ] Scope Resource, Schedule, and member mutations to the authorized Clinic.
- [ ] Prevent patients from becoming staff automatically.

### Phase 8 — Period capacity

- [ ] Agree on period names and time boundaries, such as MORNING/AFTERNOON.
- [ ] Define the request/response contract.
- [ ] Find eligible ONLINE Resources for the Clinic/date/period.
- [ ] Count AVAILABLE Slots.
- [ ] Treat active HELD, BOOKED, and BLOCKED Slots as unavailable.
- [ ] Treat expired HELD Slots as effectively available.
- [ ] Return total, used, remaining, and whether another patient fits.
- [ ] Add tests for empty, available, full, expired-hold, and mixed-resource
      periods.

Do not implement weighted doctor assignment until the team explicitly approves
that optional behavior.

## 9. Remaining frontend roadmap

### Phase 9 — Patient search

Start from the existing static `SearchPage.tsx`; do not recreate its design.

- [ ] Route `/search` to `SearchPage` instead of `DevStub`.
- [ ] Replace hard-coded `RESOURCES` with `GET /resources`.
- [ ] Map backend uppercase enums to UI states deliberately.
- [ ] Connect search text, type filter, sorting, and pagination.
- [ ] Add request cancellation/debouncing where useful.
- [ ] Implement loading, empty, filtered-empty, and error states with real data.
- [ ] Preserve Dev 5 design tokens, i18n, and RTL behavior.
- [ ] Add frontend tests for mapping and important interactions.

### Phase 10 — Resource detail and ResourcePicker

Resource detail:

- [ ] Agree on its route and ownership in the real router.
- [ ] Load Resource detail and daily/weekly availability.
- [ ] Show unavailable states without hiding useful information.

ResourcePicker shared with Dev 3:

- [ ] Define props and emitted selection/hold data with Dev 3.
- [ ] Select Resource and date.
- [ ] Fetch and render Slots.
- [ ] Hold a selected Slot using the authenticated user.
- [ ] Show the five-minute countdown.
- [ ] Release an old hold when the user cancels or changes selection.
- [ ] Recover gracefully when the hold expires.
- [ ] Add period selection when capacity backend is ready.
- [ ] Never create the final Booking from this component.

### Phase 11 — Admin frontend

Replace only Dev 2 stubs:

- [ ] `/admin/resources`: list/filter/create/edit/status/retire Resources.
- [ ] `/admin/schedules`: weekly schedule blocks and safe exceptions.
- [ ] `/admin/organizations`: Clinic details and membership management.
- [ ] Connect `ClinicSettingsPage` to the agreed Clinic API or replace it with
      the agreed admin organization flow.
- [ ] Handle `401`, `403`, validation, empty, loading, and server errors.
- [ ] Keep destructive actions behind clear confirmation.
- [ ] Reuse Dev 5 components and preserve i18n/RTL/accessibility.

## 10. Cross-team integration gates

### Dev 1 — Auth and identity

- [x] JWT identity and global role integration is working.
- [ ] Agree on Clinic-scoped administration rules.
- [ ] Agree on linking a DOCTOR Resource to a User/ClinicMember.
- [ ] Agree on safe User-existence lookup for membership creation.

### Dev 3 — Booking and documents

- [x] Resource and Slot read/hold/release contracts are usable.
- [ ] Freeze final Booking request and response.
- [ ] Make Booking creation and Slot confirmation one atomic Prisma transaction.
- [ ] Reuse Dev 2 Slot checks inside that transaction without moving Booking
      ownership into Dev 2.
- [ ] Agree on required-document representation.
- [ ] Integrate ResourcePicker without duplicating hold logic.

### Dev 4 — Queue and ETA

- [x] Basic Resource fields needed for ETA exist.
- [ ] Freeze queue-summary dependency and response shape.
- [ ] Keep operational queue state separate from persistent Resource status.
- [ ] Supply waiting count/time to search/detail without Dev 2 owning queue rows.

### Dev 5 — Platform/UI

- [ ] Confirm final shared component and token usage.
- [ ] Confirm i18n key ownership and RTL checks.
- [ ] Agree on photo/file upload ownership before adding Resource photo fields.
- [ ] Reuse the shared gateway if live availability updates are added.

## 11. Testing plan to final completion

For every backend slice:

```text
service unit tests
→ controller/guard behavior tests
→ focused real-database test when concurrency/transactions matter
→ build
```

Required final backend coverage:

- [x] Resource authorization and public-read regression.
- [x] Resource CRUD rules.
- [x] Slot lifecycle rules.
- [x] Slot concurrent hold behavior.
- [ ] Resource query validation and derived availability.
- [ ] Schedule CRUD and overlap rejection.
- [ ] Slot generation and safe regeneration.
- [ ] Clinic CRUD and member safety.
- [ ] Period capacity.
- [ ] Dev 3 atomic Booking/Slot integration.

Required final frontend coverage:

- [ ] Search API mapping and query behavior.
- [ ] Search loading/error/empty/pagination states.
- [ ] ResourcePicker hold/release/expiry behavior.
- [ ] Admin Resource workflows and authorization errors.
- [ ] Schedule and membership workflows.
- [ ] Keyboard/accessibility, i18n, and RTL smoke checks.

Final system flows:

- [ ] Patient searches and filters Resources.
- [ ] Patient opens Resource availability.
- [ ] Patient holds a Slot and sees countdown.
- [ ] Patient cancels/changes and releases the old hold.
- [ ] Dev 3 completes Booking and Slot confirmation atomically.
- [ ] Admin manages Resources, Schedules, and members.
- [ ] Unavailable Resource blocks new holds.
- [ ] Expired holds return to availability.
- [ ] Queue/ETA consumes stable Resource data.

## 12. Definition of Dev 2 done

Dev 2 is complete only when all of these are true:

- [ ] Clinic/Organization and ClinicMember workflows are usable and tested.
- [ ] Resource CRUD/search/detail contracts are stable and tested.
- [ ] Schedule CRUD generates safe, non-duplicated future Slots.
- [ ] Slot lifecycle remains secure under concurrency.
- [ ] Period capacity is implemented and tested.
- [ ] Patient search uses the real API.
- [ ] ResourcePicker is integrated with Dev 3.
- [ ] Dev 2 admin pages use real APIs.
- [ ] Cross-team contracts are documented and integrated.
- [ ] Full backend/frontend builds and relevant tests pass.
- [ ] Postman/demo flows are reproducible without secrets.
- [ ] Soufiane can explain the important request flows and safety decisions.

## 13. Fast execution order

Use this order to reduce rewriting and unblock teammates:

```text
1. Push the completed authorization verification when explicitly authorized
2. Resource search/detail contract — complete
3. Next: Build Schedule CRUD
4. Build safe Slot generation
5. Build Clinic/Organization and member workflows
6. Build period capacity
7. Connect patient Search UI
8. Build ResourcePicker with Dev 3
9. Build Dev 2 admin pages
10. Complete cross-team integration
11. Run full tests, repair docs, and prepare evaluator demo/defense
```

Speed rules:

- Finish one vertical slice before starting another.
- Use FAST MODE for direct implementation when time is tight.
- Avoid unrelated refactors and optional features before the MVP is stable.
- Freeze contracts before schema changes or frontend integration.
- Run focused tests after each slice and the full suite at phase boundaries.
- Update this map after every meaningful verified checkpoint.
- Keep GitHub status changes separate and explicit.

## 14. Exact current starting point

Resource query and Slot-date DTO validation, allowed sort fields, a maximum
`pageSize` of 100, rejection of `clinicId` on PATCH, and unknown-Resource Slot
`404` behavior are implemented. The complete backend unit suite (56 tests,
8 suites) and build passed on 2026-09-24. The public invalid-input and
unknown-Resource responses were also manually confirmed by the user.

The current `{ items, total, page, pageSize }` list envelope and uppercase
Prisma enum values were accepted for B2 on 2026-09-24. The frontend will map
these to display labels later; `ONLINE` is operational status, not proof that
a Slot is available.

The admin PATCH check is now complete: the user received `400` with
"Resource clinic cannot be changed", and a follow-up GET still showed
`clinic-main`. B2 is complete. Next, begin B3 Schedule CRUD, starting with
its DTO, module, and agreed list/create contracts. Bind Resource reads/writes
to the configured active Clinic in the later Clinic workflow (B5); do not add
a public `clinicId` selector for this MVP.

Do not restart Phase 1 or Phase 2, and do not repeat today's complete manual
authorization flow unless a later code change can affect it.

## 15. Weighted completion checklist

This section controls the percentages shown at the top of this file. The
current verified baseline is **31.50%**. Completing every remaining unchecked
weighted row below adds **68.50%**, ending at exactly **100.00%**.

### Remaining backend — 18.50% global

#### [x] B1 — Close Resource authorization verification — 2.00%

- [x] Mock `@nestjs/jwt` in the Resource controller test.
- [x] Override `JwtAuthGuard` and `RolesGuard` for controller isolation.
- [x] Automate `401`, `403`, admin-success, and public-GET behavior.
- [x] Verify rejected requests never reach `ResourcesService`.
- [x] Add a safe `.env.test.example` and restore the concurrency-test command.
- [x] Run the complete backend unit suite and build successfully.
- [x] Correct the stale authorization documentation.

Mark B1 complete and add **2.00%** only when every acceptance item above is
verified.

#### [x] B2 — Stabilize Resource search and detail — 4.00%

- [x] Add DTOs for `type`, `status`, `sort`, `page`, `pageSize`, search text,
      and Slot date. Public `clinicId` is intentionally not accepted.
- [x] Reject invalid enums, dates, pagination, and sort fields with `400`.
- [x] Define a maximum `pageSize` of 100 and an allowed sort-field list.
- [x] Reject `clinicId` changes during PATCH for the single-Clinic MVP.
- [x] Return `404` when Slots are requested for an unknown Resource.
- [x] Add focused controller/service tests and pass the backend build.
- [x] Manually confirm public invalid-input `400` responses and unknown-Resource
      Slot `404` (user-reported).
- [x] Keep the current `{ items, total, page, pageSize }` response and
      uppercase Prisma enum values; user accepted this B2 contract on
      2026-09-24. Frontend presentation and Slot availability remain separate.
- [x] Manually verify through HTTP that admin PATCH with `clinicId` returns
      `400` and leaves the Resource unchanged (user-confirmed: follow-up GET
      still showed `clinic-main`).

The active-Clinic binding for Resource reads/writes belongs to the
Clinic workflow (B5). All B2 acceptance checks are verified; its 4.00%
is included in the 31.50% total.

#### [ ] B3 — Build Schedule CRUD — 5.00%

- [ ] Create Schedule DTO, controller, service, module, and AppModule wiring.
- [ ] List Schedule blocks by agreed Clinic/Resource/week filters.
- [ ] Create, partially update, and safely delete Schedule blocks.
- [ ] Validate weekday and strict `HH:mm` values.
- [ ] Enforce `startTime < endTime`.
- [ ] Allow multiple non-overlapping blocks and reject overlaps.
- [ ] Verify the Resource exists and belongs to the selected Clinic.
- [ ] Protect mutations with admin authorization and Clinic scoping.
- [ ] Add service, controller, authorization, and overlap tests.

#### [ ] B4 — Generate and safely regenerate Slots — 4.00%

- [ ] Split Schedule blocks using `Resource.avgServiceMin`.
- [ ] Generate only full Slots that do not cross the closing time.
- [ ] Define and document the future generation horizon.
- [ ] Prevent duplicate Slots on repeated generation.
- [ ] Regenerate safely after Schedule changes.
- [ ] Never silently delete `BOOKED` Slots.
- [ ] Preserve or explicitly handle active `HELD` Slots.
- [ ] Use transactions for multi-write changes.
- [ ] Add boundary, duplicate, active-hold, and booked-history tests.

Schedule exceptions are post-MVP unless the core tasks finish early. They do
not add percentage independently and must not delay the deadline-critical core.

#### [ ] B5 — Complete Clinic and ClinicMember workflows — 5.50%

- [ ] Freeze the minimum Clinic fields needed by the real UI.
- [ ] Add only the approved schema migration.
- [ ] Build Clinic list/create/read/update/archive behavior.
- [ ] Add not-found and duplicate validation.
- [ ] List Clinic members.
- [ ] Add a User as a Clinic member after agreed User validation.
- [ ] Change a member's staff role.
- [ ] Remove membership without deleting Dev 1's User.
- [ ] Prevent duplicate membership and removal of the final Clinic admin.
- [ ] Revoke Clinic access after removal.
- [ ] Scope Resource, Schedule, and membership mutations to the Clinic.
- [ ] Add service, controller, authorization, and safety tests.

#### [ ] B6 — Implement period capacity — 2.50%

- [ ] Freeze period names, time boundaries, and response contract.
- [ ] Find eligible ONLINE Resources for the Clinic/date/period.
- [ ] Count AVAILABLE Slots.
- [ ] Treat active HELD, BOOKED, and BLOCKED Slots as unavailable.
- [ ] Treat expired HELD Slots as effectively available.
- [ ] Return total, used, remaining, and `available`.
- [ ] Test empty, available, full, expired-hold, and mixed-Resource periods.

#### [ ] B7 — Finish the Dev 3 Slot integration contract — 1.50%

- [ ] Freeze the final Booking/Slot request and response with Dev 3.
- [ ] Make Dev 2's Slot confirmation rules reusable inside Dev 3's Prisma
      transaction without moving Booking ownership into Dev 2.
- [ ] Verify Booking creation and Slot confirmation commit or roll back together.
- [ ] Freeze ResourcePicker props and hold output with Dev 3.
- [ ] Update the Dev 3 handoff and Postman documentation.

### Remaining functional frontend — 35.00% global

#### [ ] F1 — Connect patient Search — 8.00%

- [ ] Route `/search` to the existing `SearchPage` instead of `DevStub`.
- [ ] Remove hard-coded `RESOURCES`.
- [ ] Fetch and map real `GET /resources` results.
- [ ] Connect search, type/status filters, sorting, pagination, and total pages.
- [ ] Add debounce or request cancellation where useful.
- [ ] Implement loading, empty, filtered-empty, error, retry, and unavailable
      states.
- [ ] Add mapping and interaction tests.

#### [ ] F2 — Build Resource detail and ResourcePicker — 9.00%

- [ ] Add the agreed Resource-detail route.
- [ ] Load Resource data and daily/weekly availability.
- [ ] Select a Resource and date.
- [ ] Fetch and render Slots.
- [ ] Hold a selected Slot with the authenticated patient.
- [ ] Show the five-minute countdown.
- [ ] Release the old hold on cancel or selection change.
- [ ] Recover from expiry and `409 Conflict`.
- [ ] Refetch safely when the tab regains focus.
- [ ] Add period selection after B6 is ready.
- [ ] Integrate with Dev 3 without creating the Booking in ResourcePicker.
- [ ] Add lifecycle interaction tests.

#### [ ] F3 — Build Admin Resources — 6.00%

- [ ] Replace `/admin/resources` DevStub.
- [ ] List, filter, create, and edit Resources.
- [ ] Change Resource status and retire with confirmation.
- [ ] Display validation, `401`, `403`, `404`, and conflict errors.
- [ ] Add important workflow tests.

#### [ ] F4 — Build Admin Schedules — 6.00%

- [ ] Replace `/admin/schedules` DevStub.
- [ ] Display the weekly blocks for each Resource.
- [ ] Create, edit, and delete Schedule blocks.
- [ ] Display overlap and validation errors clearly.
- [ ] Trigger or report safe Slot regeneration as agreed.
- [ ] Add important workflow tests.

#### [ ] F5 — Build Organizations and Staff UI — 6.00%

- [ ] Replace `/admin/organizations` DevStub.
- [ ] Connect Clinic settings to the real API.
- [ ] List, add, change, and remove Clinic members.
- [ ] Confirm membership removal and display final-admin protection.
- [ ] Preserve Dev 5 design components, i18n, RTL, responsiveness, keyboard
      access, and error states.
- [ ] Add important workflow tests.

### Remaining integration, testing and release — 15.00% global

#### [ ] I1 — Freeze cross-team contracts — 3.00%

- [ ] Finish Dev 1 Clinic identity/scoping agreements.
- [ ] Finish Dev 3 Booking/Slot and ResourcePicker agreements.
- [ ] Finish Dev 4 Resource/queue-summary agreement.
- [ ] Finish Dev 5 component, i18n, upload, and gateway agreements.
- [ ] Record final contracts and remove stale contradictory documentation.

#### [ ] I2 — Complete automated coverage — 4.00%

- [ ] Pass all Dev 2 backend unit and controller tests.
- [ ] Pass real-database concurrency/transaction tests.
- [ ] Pass Search, ResourcePicker, and admin frontend tests.
- [ ] Pass the complete Dev 2 end-to-end flow.
- [ ] Pass both production builds.

#### [ ] I3 — Verify Docker integration — 3.00%

- [ ] Apply Dev 2 migrations successfully in the team Docker stack.
- [ ] Load safe, reproducible demonstration data.
- [ ] Verify all Dev 2 APIs through Nginx `/api`.
- [ ] Verify the frontend uses the Docker/Nginx API URL.
- [ ] Verify no Dev 2 flow depends on host-only `localhost` configuration.

#### [ ] I4 — Regression, security, RTL and accessibility — 3.00%

- [ ] Recheck JWT, role, and Clinic-scoped authorization.
- [ ] Recheck simultaneous holds and safe Schedule regeneration.
- [ ] Recheck invalid inputs and cross-Clinic access.
- [ ] Recheck English, French, Arabic RTL, keyboard, and mobile behavior.
- [ ] Fix all Dev 2 release blockers and rerun the affected suites.

#### [ ] I5 — Final documentation and defense — 2.00%

- [ ] Update README, Postman, handoff, API flow, glossary, and this map.
- [ ] Prepare stable demo accounts/data without committing secrets.
- [ ] Rehearse the full evaluator flow.
- [ ] Be able to explain Slot concurrency, retirement, Schedule generation,
      Clinic scoping, period capacity, and atomic Booking integration.

## 16. Day-by-day deadline plan

This schedule covers Dev 2 work only. Days 20–23 are protected integration and
bug-fix time; unfinished feature work must not be intentionally deferred into
that buffer.

### Day 1 — Green authorization baseline

- Complete B1 controller isolation and permission tests.
- Restore the complete unit suite and backend build.
- Add the safe test-environment example and update authorization docs.

### Day 2 — Resource query validation

- Create the Resource query DTO.
- Validate enum filters, sort, page, page size, maximum size, and Slot date.
- Add focused invalid-input tests.

### Day 3 — Freeze Resource search/detail

- Keep public `clinicId` filtering unavailable for the single-Clinic MVP.
- Verify PATCH rejects `clinicId` changes.
- Add missing-Resource Slot `404` behavior.
- Freeze the response contract and complete B2 tests.

### Day 4 — Schedule foundation

- Create Schedule module, controller, service, and DTOs.
- Implement list and create.
- Verify Resource existence and add admin guards.

### Day 5 — Schedule completion

- Implement PATCH and DELETE.
- Validate weekday, `HH:mm`, and start-before-end.
- Reject overlaps and complete B3 tests.

### Day 6 — Generate Slots

- Split Schedule blocks using `avgServiceMin`.
- Prevent partial/duplicate Slots.
- Define the generation horizon and add boundary tests.

### Day 7 — Safe regeneration

- Handle Schedule updates/deletion safely.
- Preserve BOOKED and active HELD Slots.
- Use transactions and complete B4 tests.

### Day 8 — Clinic API

- Freeze minimum Clinic fields and migration.
- Implement Clinic list/create/read/update/archive.
- Add validation, authorization, and tests.

### Day 9 — ClinicMember API

- Implement member list/add/change-role/remove.
- Validate Users through the agreed Dev 1 contract.
- Prevent duplicate membership.

### Day 10 — Organization security

- Add Clinic scoping.
- Prevent final-admin removal and revoke access after removal.
- Complete B5 authorization and safety tests.

### Day 11 — Period capacity

- Implement the capacity contract and calculation.
- Cover active/expired holds, full periods, and mixed Resources.
- Complete B6 tests.

### Day 12 — Backend freeze

- Complete the atomic Dev 3 Slot integration contract.
- Run every Dev 2 backend test and build.
- Update API/Postman/handoff documents.
- Start no optional backend features after this day.

### Day 13 — Connect Search

- Route the real page and remove hard-coded Resources.
- Fetch/map backend results and establish loading/error behavior.

### Day 14 — Finish Search

- Connect filters, sort, pagination, debounce/cancellation, empty states, and
  tests.

### Day 15 — Resource detail and picker foundation

- Add Resource detail.
- Implement Resource/date selection and Slot loading.

### Day 16 — ResourcePicker lifecycle

- Implement hold, countdown, release/change, expiry/conflict recovery,
  refocus, period selection, Dev 3 integration, and tests.

### Day 17 — Admin Resources

- Replace the Resource stub with list/create/edit/status/retire workflows.
- Add confirmation, errors, and tests.

### Day 18 — Admin Schedules

- Replace the Schedule stub with weekly CRUD.
- Show overlap errors and regeneration results.

### Day 19 — Organizations, Staff, and frontend freeze

- Replace the Organizations stub and connect Clinic/member workflows.
- Complete responsive, keyboard, i18n, and RTL checks.
- Start no new frontend features after this day.

### Day 20 — Merge and Docker buffer

- Resolve Dev 2 merge/schema conflicts.
- Apply migrations and seed in Docker.
- Verify all Dev 2 APIs through `/api` and the real frontend URL.

### Day 21 — End-to-end buffer

- Run Clinic -> member -> Resource -> Schedule -> generated Slots -> Search ->
  hold/change/release -> atomic Booking confirmation.
- Record and prioritize all blockers.

### Day 22 — Bug and regression buffer

- Fix only blocking/serious defects.
- Rerun authorization, concurrency, invalid-input, frontend, RTL, and build
  checks.

### Day 23 — Final verification and defense buffer

- Test against a fresh Docker database and stable demonstration data.
- Run the evaluator flow without manual database edits.
- Finalize documentation, known limitations, and defense explanations.

## 17. Percentage update procedure

Use this exact procedure after completing a weighted task such as B1 or F1:

```text
1. Verify every acceptance checkbox in that task.
2. Run its relevant tests and affected production build.
3. Change every verified checkbox to [x].
4. Add the task's weight to Current Dev 2 percentage.
5. Recalculate its area completion:
   completed global weight in area / total area weight * 100
6. Update Last repository audit, checkpoint evidence, and exact next task.
7. Commit the feature and tracking update together when authorized.
```

Example after B1 is verified:

```text
Previous total: 25.50%
B1 gain:         2.00%
New total:      27.50%

Backend global contribution: 25.50% + 2.00% = 27.50%
Backend area completion:      27.50 / 50 * 100 = 55.00%
```

The total may display two decimal places, but calculations must use the exact
listed weights and must never award partial credit to a `[~]` task.
