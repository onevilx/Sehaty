# Dev3 Booking & Documents — Existing Implementation Audit

Audit date: 23 October 2026. Repository branch: `m2-work`.

This report records the read-only audit performed in this session. Current working-tree code is the implementation evidence; [the end-to-end integration guide](DEV3_END_TO_END_INTEGRATION_GUIDE.md) describes intended integration. Existing uncommitted changes were included in inspection and left unchanged. File line numbers refer to that snapshot and may move later.

No code, configuration, dependencies or database contents were changed during the audit. Creating this report is a subsequent documentation-only action. Test results below are results from the audit, not a new test run.

## A. Executive Summary

**M1 provides a usable draft foundation. M2 provides a real document implementation. End-to-end booking submission is still missing.**

Verified by source inspection:

- Draft creation uses authenticated patient identity and explicitly sets `DRAFT`, `slotId: null`.
- Booking reads filter by patient ownership.
- Documents use real MinIO storage, ownership checks, DRAFT-only upload/delete, file-type detection, metadata persistence and temporary preview links.
- Dev2's transaction-compatible slot confirmation helper exists, but Dev3 does not call it.

Verification performed: TypeScript checking passed; all **18 document unit tests passed**. Focused lint and some Dev2 Slot tests failed as detailed in section H.

The largest gaps are submission atomicity, resource/type validation, idempotency, coordination between document edits and submission, staff integration and post-commit events. The integration guide still conflicts with the earlier hold-first workflow.

**Status meaning:** IMPLEMENTED means supported by inspected code; it does not imply live PostgreSQL/MinIO verification. PARTIALLY IMPLEMENTED means only part of the required behavior exists. MISSING means absent from this checkout. BLOCKED BY DEPENDENCY means another developer's contract/component is needed. NOT VERIFIED means evidence was insufficient or the check was not run. INCORRECT is reserved for behavior that contradicts the expected contract; risks and specific defects are also described in section F.

## B. Current Architecture

Actual Dev3 files:

```text
backend/src/
├── booking/
│   ├── booking.module.ts
│   ├── booking.controller.ts
│   ├── booking.service.ts
│   └── dto/create-booking.dto.ts
└── documents/
    ├── documents.module.ts
    ├── documents.controller.ts
    ├── documents.service.ts
    ├── documents.service.spec.ts
    ├── documents.constants.ts
    ├── requirements.controller.ts
    ├── requirements.service.ts
    ├── requirements.service.spec.ts
    ├── file-validation.ts
    ├── dto/
    │   ├── get-requirements.dto.ts
    │   └── upload-document.dto.ts
    └── storage/
        ├── storage.adapter.ts
        ├── minio-storage.adapter.ts
        └── mock-storage.adapter.ts

backend/test/
├── documents.integration.cjs
└── slots-concurrency.e2e-spec.ts
```

Booking and document controllers apply JWT and patient-role guards. JWT verification checks the token and required payload fields; RolesGuard checks the required role. Global validation rejects unexpected DTO fields. Evidence: [BookingController](../src/booking/booking.controller.ts), lines 23–47; [DocumentsController](../src/documents/documents.controller.ts), lines 27–90; [JwtAuthGuard](../src/auth/guards/jwt-auth.guard.ts), lines 19–45; [RolesGuard](../src/auth/guards/roles.guard.ts), lines 21–46; [main.ts](../src/main.ts), lines 9–15.

`BookingService` only creates drafts, lists owned bookings and reads one owned booking. It injects Prisma alone. `DocumentsService` checks booking ownership, validates files, writes bytes to storage and creates metadata. Preview signing requires another ownership check. Evidence: [BookingService](../src/booking/booking.service.ts), lines 11–48; [DocumentsService](../src/documents/documents.service.ts), lines 29–132.

### Module wiring

- [BookingModule](../src/booking/booking.module.ts), lines 7–12, imports Auth/Prisma, not SlotsModule/DocumentsModule, and exports no service.
- [DocumentsModule](../src/documents/documents.module.ts), lines 11–24, binds `STORAGE_ADAPTER` to **MinioStorageAdapter**, not the mock, and exports only `RequirementsService`.
- [AppModule](../src/app.module.ts), lines 28–41, registers notifications, documents, booking and slots. DocumentsModule precedes BookingModule to protect `/booking/requirements` from `/booking/:id`.
- [SlotsModule](../src/slots/slots.module.ts), lines 7–13, exports SlotsService.
- [PrismaModule](../src/prisma/prisma.module.ts) and [GatewayModule](../src/gateway/gateway.module.ts) are global and export their providers.

### Prisma models

In [schema.prisma](../prisma/schema.prisma), lines 196–257:

- Slot uses the `SlotStatus` enum; hold token is unique; resource/time range is unique.
- Booking has optional Slot relation and plain scalar patient/resource IDs, without User/Resource relations.
- Booking type/status and Document category/status are strings, not database enums.
- Document has a Booking foreign key with cascading deletion.
- Booking.slotId is not unique; Document has no uniqueness constraint per booking/category.
- `period` and `qrToken` are currently commented out in the schema.

## C. Implementation Matrix

### Booking

| Feature | Expected behavior | Current implementation | Status | Evidence |
|---|---|---|---|---|
| 1. Create draft | DRAFT, null slot | Explicitly writes both values | IMPLEMENTED | [BookingService.create](../src/booking/booking.service.ts), lines 14–23 |
| 2. Patient identity | JWT identity, never body | Controller passes req.user.sub; DTO has no patientId; extra DTO fields rejected | IMPLEMENTED | [controller](../src/booking/booking.controller.ts), lines 29–34; [main](../src/main.ts), lines 9–15 |
| 3. Resource/type/role validation | Valid resource, compatible type, patient access | UUID/type validation and patient guards exist; no resource lookup/type match | PARTIALLY IMPLEMENTED | [DTO](../src/booking/dto/create-booking.dto.ts), lines 4–11; [create](../src/booking/booking.service.ts), lines 14–23 |
| 4. List own bookings | Patient-scoped query | Filters patientId, newest first | IMPLEMENTED | [findMine](../src/booking/booking.service.ts), lines 26–30 |
| 5. Read owned booking | Conceal inaccessible records | Queries id plus patientId; otherwise 404 | IMPLEMENTED | [findOneForPatient](../src/booking/booking.service.ts), lines 38–47 |
| 6. Requirements | Server-controlled checklist | Type-based rules exist; no resource/context derivation | PARTIALLY IMPLEMENTED | [RequirementsService](../src/documents/requirements.service.ts), lines 5–28 |
| 7. Submit existing draft | Accept slotId/holdToken | No route, DTO or method | MISSING | Complete [BookingController](../src/booking/booking.controller.ts) and [BookingService](../src/booking/booking.service.ts) |
| 8. Submission validation | Owner, DRAFT, complete documents | Read ownership exists; no submission validation | MISSING | [BookingService](../src/booking/booking.service.ts), lines 11–48 |
| 9. Use Dev2 helper | Same transaction client | Helper exists; Booking does not inject/call it | MISSING | [BookingModule](../src/booking/booking.module.ts), lines 7–12; [helper](../src/slots/slots.service.ts), lines 222–235 |
| 10. Atomic transitions | Slot HELD→BOOKED and Booking DRAFT→SUBMITTED together | No coordinator | MISSING | Complete [BookingService](../src/booking/booking.service.ts) |
| 11. Joint rollback | Both commit or neither | No joint transaction or rollback test | MISSING | Complete [BookingService](../src/booking/booking.service.ts); no Booking-specific tests found |
| 12. Expiry recovery | Reject expired hold; retain saved work | Dev2 rejects expiry; cleanup only touches Slots; no Dev3 association/recovery flow | PARTIALLY IMPLEMENTED | [confirmation](../src/slots/slots.service.ts), lines 190–217; [cleanup](../src/slots/slots-cleanup.service.ts), lines 12–25 |
| 13. Idempotency/concurrency | One consistent submission | No replay logic, conditional Booking transition or persisted retry contract | MISSING | [BookingService](../src/booking/booking.service.ts); [schema](../prisma/schema.prisma), lines 226–242 |
| 14. Submission event | After commit, once per new submission | Dev5 listener exists; no Dev3 producer | MISSING | [NotificationsService](../src/notifications/notifications.service.ts), lines 54–59; complete BookingService |

### Documents

| Feature | Expected behavior | Current implementation | Status | Evidence |
|---|---|---|---|---|
| 1. Requirements API/service | Validated server checklist | Patient-authenticated query; consultation→ID, machine→ID+REFERRAL | IMPLEMENTED | [controller](../src/documents/requirements.controller.ts), lines 8–19; [rules](../src/documents/requirements.service.ts), lines 5–19 |
| 2. Upload/DTO | Valid multipart input | One file, one text field; docType validation | IMPLEMENTED | [controller](../src/documents/documents.controller.ts), lines 38–52; [DTO](../src/documents/dto/upload-document.dto.ts), lines 4–10 |
| 3. Ownership/editability | Owner, editable state | Owned booking; upload/delete require DRAFT | IMPLEMENTED | [assertBookingEditable](../src/documents/documents.service.ts), lines 29–39 |
| 4. Document categories | Allowed semantic categories | ID/REFERRAL only; not restricted to that booking's checklist | PARTIALLY IMPLEMENTED | [DTO](../src/documents/dto/upload-document.dto.ts), lines 4–10; [upload](../src/documents/documents.service.ts), lines 74–82 |
| 5. Size/MIME/content | Reject oversized/spoofed uploads | Actual buffer limit, detected MIME and declared-MIME match; PDF/JPEG/PNG/DOCX | IMPLEMENTED | [service](../src/documents/documents.service.ts), lines 60–66; [detector](../src/documents/file-validation.ts), lines 3–31 |
| 6. Private storage | Actual private objects | Real MinIO; new buckets have no public policy; existing policy not checked | PARTIALLY IMPLEMENTED | [adapter](../src/documents/storage/minio-storage.adapter.ts), lines 39–67 |
| 7. Metadata persistence | Prisma Document row | Saves booking/category/key/name/MIME/UPLOADED | IMPLEMENTED | [metadata creation](../src/documents/documents.service.ts), lines 74–84 |
| 8. Booking relationship | Correct document association | FK plus booking/document matching query | IMPLEMENTED | [schema](../prisma/schema.prisma), lines 245–255; [lookup](../src/documents/documents.service.ts), lines 42–47 |
| 9. Secure preview | Owner/scoped staff | Owner check exists; staff/doctor preview absent | PARTIALLY IMPLEMENTED | [getSignedUrl](../src/documents/documents.service.ts), lines 113–121 |
| 10. Temporary URLs | Short-lived browser links | Five-minute URLs; separate public signing endpoint | IMPLEMENTED | [TTL](../src/documents/documents.constants.ts), line 3; [adapter](../src/documents/storage/minio-storage.adapter.ts), lines 18–36, 71–80 |
| 11. Delete/replacement | Defined edit and replacement rules | DRAFT-only storage-first delete; no replacement/one-current-file policy | PARTIALLY IMPLEMENTED | [delete](../src/documents/documents.service.ts), lines 126–132 |
| 12. Failed metadata cleanup | Remove uploaded orphan | Attempts deletion after signing/metadata failure; cleanup failure only logged | PARTIALLY IMPLEMENTED | [cleanup](../src/documents/documents.service.ts), lines 85–93 |
| 13. UPLOADED vs approval | Upload does not imply approval | Writes UPLOADED; no review endpoint or submission-status filtering | PARTIALLY IMPLEMENTED | [upload](../src/documents/documents.service.ts), line 81; [schema](../prisma/schema.prisma), line 252 |

Content detection identifies formats; it is not full semantic validation of PDFs/images/DOCX, malware scanning or medical-document verification. The current signed-URL implementation and database writes were source-verified, not live-tested again in this audit.

## D. Guide vs Code Mismatches

1. **Patient order conflicts across documents.** [Integration guide](DEV3_END_TO_END_INTEGRATION_GUIDE.md), lines 39–56 and 77–81, puts documents before time selection/hold. [The earlier workflow agreement](DEV2_DEV3_BOOKING_WORKFLOW.md), section 1, puts hold before information/documents. Neither should be silently rewritten into a new team agreement. Diagrams `dev3-flow/01-start.svg` and `02-hold.svg` repeat the documents-first order.
2. **Requirements method differs.** Guide line 44 proposes `BookingService.getRequirements(context)`; real implementation is `RequirementsService.getRequired(type)` with a dedicated requirements controller.
3. **Document path/signatures differ.** Guide lines 45–61 proposes `booking/documents.service.ts`, `uploadDocument(...)` and `getDocumentPreview(...)`. Actual service is `documents/documents.service.ts`, with `upload(bookingId, patientId, file, dto)` and `getSignedUrl(bookingId, patientId, docId)`.
4. **Storage already exists.** Guide marks storage agreement as pending; [DocumentsModule](../src/documents/documents.module.ts), lines 17–19, already injects real MinIO. The [interface](../src/documents/storage/storage.adapter.ts) is upload/getSignedUrl/delete, not put/signRead. Dev5 ownership/deployment agreement still needs reconciliation.
5. **Timezone endpoint absent here.** Guide line 67 directs consumers to `GET /clinic`; no Clinic controller/module was found in this checkout. [ResourcesService.getSlots](../src/resources/resources.service.ts), lines 45–66, already interprets dates in clinic timezone, but does not provide the proposed browser metadata endpoint.
6. **Dev4 paths refer to another branch.** Reception/Queue/FSM source is absent here; cached-branch evidence is distinguished in section E.
7. **Historical M2 notes are outdated.** [DEV3_M2_COMPLETED.md](../../DEV3_M2_COMPLETED.md), lines 3–14, describes mock storage, different requirements response and earlier module wiring. Its historical warning correctly says to prefer current implementation. [Learning notes](../../DEV3_M2_LEARNING_GUIDE.md), line 3, carry a similar warning.
8. **Resource ID compatibility is unresolved.** [CreateBookingDto](../src/booking/dto/create-booking.dto.ts), line 6, requires UUIDs; [Resource schema](../prisma/schema.prisma), line 155, allows general strings. Dev2 examples include `machine-ecg` in [its API test guide](../../dev2_docs/DEV2_API_TEST_FLOW.md).

The integration guide correctly labels Submit and shared staff/transition services as future work. Their absence is an implementation gap, not a misleading completion claim. Existing explanatory notes ([booking](DEV3_BOOKING_EXPLAINED.md), [documents](DEV3_DOCUMENTS_EXPLAINED.md)) were reviewed as context, not treated as proof of runtime behavior.

## E. Integration Dependencies

### Dev2 — Slots

Available in this checkout:

- [SlotsModule](../src/slots/slots.module.ts), line 11, exports SlotsService.
- [confirmForBooking](../src/slots/slots.service.ts), lines 222–235, accepts the supplied transaction and delegates to `book()` with resourceId.
- `book()`, lines 183–219, conditionally checks HELD, patient/token, unexpired deadline, future start and ONLINE resource. It clears hold fields when booking the slot.
- [Cleanup](../src/slots/slots-cleanup.service.ts), lines 12–25, touches Slot fields only; it does not delete drafts/documents.

Missing or unresolved:

- No BOOKED-slot restoration helper was found; guide also marks it pending.
- Helper receives no booking ID and establishes no persistent draft-specific hold binding.
- [hold()](../src/slots/slots.service.ts), lines 61–63, rejects any linked Booking, including prematurely linked drafts and cancelled/rejected history.
- Schedule consistency is checked during hold acquisition, not again by confirmation. Deadline is checked using helper-captured time, not final commit time.
- Dev3 does not import/inject/call the helper.

### Dev4 — Reception, Queue and FSM

Current checkout: `getForStaff`, `transitionInTransaction`, staff-authorized document preview and Reception/Queue/FSM modules are **MISSING**. Final shared signatures/actor checks are not established.

Locally cached `origin/DEV4` commit **e955c61** was inspected using `git show`, without fetching or checking out the branch:

| Cached source reference | Verified finding |
|---|---|
| `origin/DEV4:backend/src/reception/booking-fsm.service.ts:50–61` | Defines DRAFT→SUBMITTED; SUBMITTED→IN_REVIEW→APPROVED/REJECTED; APPROVED→IN_QUEUE→IN_PROGRESS→DONE; cancellation reference states |
| `origin/DEV4:backend/src/reception/reception.service.ts:13–40` | reviewAction reads Booking, applies FSM and directly updates Booking by id |
| `origin/DEV4:backend/src/reception/queue.service.ts:91–112` | Queue transaction directly updates Booking and creates QueueEntry |

The cached FSM is reference material, not an injectable dependency in this checkout. Reception does not condition its write on the previously read status. Queue loads Booking before its transaction. These boundaries require coordination through the agreed Dev3 service; this audit did not modify Dev4.

### Dev5 — Storage and Notifications

- Storage adapter is wired and usable in source. Live policy, endpoint reachability and credentials are **NOT VERIFIED** in this audit.
- [NotificationsService](../src/notifications/notifications.service.ts), lines 54–75, has submitted/approved/rejected listeners expecting `{ user_id, booking_id }`.
- [AppModule](../src/app.module.ts), lines 28–31, registers EventEmitterModule and NotificationsModule. Global GatewayModule/PrismaModule supply their dependencies.
- Dev3 has no producer. `NotificationsService.create()`, lines 39–47, inserts on every invocation with no event deduplication.
- Doctor-scoped reads are **BLOCKED BY DEPENDENCY**: doctor User→Resource linkage and access policy are not established.

## F. Bugs and Risks

| Priority | Finding and consequence | Evidence |
|---|---|---|
| High | Notification privacy: socket handlers accept caller-supplied userId/arbitrary room without JWT verification; unauthorized subscribers could receive booking notifications | [AppGateway](../src/gateway/app.gateway.ts), lines 38–66 |
| High | Atomicity bypass: standalone POST /slots/:id/book can mark Slot BOOKED without submitting a Booking; route remains exposed to authenticated callers | [SlotsController.book](../src/slots/slots.controller.ts), lines 32–39 |
| High | Submission atomicity, conditional Booking transition, replay protection and rollback verification are absent | Complete [BookingService](../src/booking/booking.service.ts) |
| High before Submit integration | Document race: DRAFT checked before external storage work; metadata creation/deletion not synchronized with future Submit | [DocumentsService](../src/documents/documents.service.ts), lines 58–84, 126–132 |
| Medium | Arbitrary UUID resource references and mismatched booking types can be saved; no resource lookup/FK prevents this | [create](../src/booking/booking.service.ts), lines 14–23; [schema](../prisma/schema.prisma), lines 226–242 |
| Medium | Restored Slot may remain unholdable because any linked Booking blocks hold | [SlotsService](../src/slots/slots.service.ts), lines 61–63 |
| Medium | Storage-first delete followed by DB failure leaves stale metadata; failed orphan cleanup lacks durable retry | [DocumentsService](../src/documents/documents.service.ts), lines 85–93, 130–132 |
| Medium | Existing bucket privacy is not checked; adapter uses MinIO root credentials | [MinioStorageAdapter](../src/documents/storage/minio-storage.adapter.ts), lines 23–25, 39–49 |
| Medium | Schema/migration mismatch: schema comments out period/qrToken while initial active migration creates both; no later migration mentioning them found. Actual database drift was not queried | [schema](../prisma/schema.prisma), lines 233–234; [migration](../prisma/migrations/20260908065732_init/migration.sql), lines 120–121 |
| Low | Requirements lookup uses inherited object properties: getRequired('constructor') would throw TypeError instead of intended BadRequestException. HTTP DTO blocks this value; direct callers do not | [getRequired](../src/documents/requirements.service.ts), lines 16–19 |

Additional limits:

- Document uniqueness/replacement rules are absent; multiple uploads of one category are allowed by schema/service.
- File-type detection is not full structural or malware validation. Original filename is stored as metadata, not used as the storage key.
- Signed URLs are bearer capabilities until expiry, not continuously authenticated reads.
- No observed Dev3 event duplication exists today because there is no producer. Duplicate future delivery would currently create duplicate notifications.
- Prisma status comments do not enforce legal transitions. Cached Dev4 read-then-write behavior must be coordinated before integration.
- Patient-scoped service checks currently protect Booking/document reads. Proposed staff methods must not grant access merely because a caller knows a booking ID.

## G. Recommended Implementation Order

These are proposals for later authorization, not changes performed by this audit.

### 1. Work Dev3 can do immediately

1. Preserve working modules; add Booking regression coverage for identity, role, DTO rejection, ownership and draft defaults.
2. Reconcile documentation with actual paths, signatures and response shapes without silently deciding workflow disputes.
3. Specify resource validation and resource-to-booking-type mapping.
4. Prepare Submit acceptance scenarios and document-operation concurrency requirements.
5. Resolve local lint findings separately from functional changes.

### 2. Work requiring coordination

1. Agree patient order, draft timing and secure hold/draft association.
2. With Dev2, freeze Submit inputs, expiry boundary, standalone booking-route usage and historical slot reuse rules.
3. Implement Submit using the existing shared-tx helper, conditional Booking writes and agreed replay semantics.
4. Coordinate upload/delete operations with submission; keep MinIO operations outside the short database transaction.
5. With Dev5, settle storage deployment/security and event delivery requirements.
6. With Dev4, define actor-aware reads and transaction-compatible transitions without circular module dependencies.

### 3. Work that should wait for dependencies

- Cancellation/rejection restoration: wait for Dev2 restoration helper and eligibility changes.
- Reception/queue wiring: wait for available/exported Dev4 services and agreed write ownership.
- Doctor access: wait for identity/resource linkage and authorization policy.
- End-to-end notification acceptance: wait for authenticated socket rooms and connected event producers.

## H. Verification Results

Commands ran from `backend/` using installed tools. No installation occurred.

| Command/check | Result |
|---|---|
| `./node_modules/.bin/tsc --noEmit --incremental false` | PASS |
| `./node_modules/.bin/jest --runInBand --no-cache --runTestsByPath src/documents/documents.service.spec.ts src/documents/requirements.service.spec.ts` | PASS: 18 tests, 2 suites |
| `./node_modules/.bin/eslint 'src/booking/**/*.ts' 'src/documents/**/*.ts'` | FAIL: 15 errors |
| `./node_modules/.bin/jest --runInBand --no-cache --runTestsByPath src/slots/slots.service.spec.ts src/slots/slots-cleanup.service.spec.ts` | 8 passed, 4 failed; cleanup suite passed |
| Initial/final `git status --short` | Same listed working-tree changes during the audit |

### Failures explained

Lint found unused Booking imports, formatting problems, unsafe mock-call access in document tests and async-without-await methods in the unused mock adapter. No `--fix` was used.

Four Slot test failures came from outdated mocks lacking `$transaction`, producing `TypeError: this.prisma.$transaction is not a function` or failed concurrency expectations. This does not prove live Slot logic is broken. Evidence: [slots.service.spec.ts](../src/slots/slots.service.spec.ts), tests starting at lines 32, 47, 155 and 180.

Document unit tests mock Prisma, storage and file detection. Their passing result does not verify real database persistence, real object privacy or actual byte detection. Evidence: [documents.service.spec.ts](../src/documents/documents.service.spec.ts), lines 1–32 and 47–63.

### Checks deliberately not run

- **Document integration script:** [documents.integration.cjs](../test/documents.integration.cjs), lines 42–71, can create `sihaty_test` and runs `prisma migrate deploy`; it also creates/deletes fixtures and objects. This exceeds the read-only audit. Earlier successful integration results documented elsewhere are historical, not rerun results.
- **Slot concurrency e2e:** [slots-concurrency.e2e-spec.ts](../test/slots-concurrency.e2e-spec.ts), lines 29–76, creates/deletes database fixtures. Its fixture has no Schedule required by current hold validation.
- **npm run lint:** includes `--fix`; direct ESLint without mutation was used instead.
- **Build:** generates Prisma client and emits files; no-emit TypeScript check was used instead. Typecheck success does not establish schema/generated-client/database agreement.
- **Live infrastructure checks:** bucket privacy, browser signing origin, actual database drift and real notification delivery remain NOT VERIFIED.

### Missing coverage

- Booking-specific unit/controller tests.
- Actual confirmForBooking transaction integration and forced joint rollback.
- Concurrent submissions, two drafts sharing a hold and lost-response replay.
- Document upload/delete versus submission races.
- Post-commit-only event emission and duplicate-event handling.
- Scoped staff/doctor authorization and coordinated lifecycle actions.

## I. Questions Requiring Team Decisions

1. Which runtime order is authoritative: latest guide's documents-first or the earlier hold-first agreement?
2. When is a draft created/resumed, and how is one hold securely associated with one draft?
3. Are Resource IDs universally UUIDs? Must booking type be derived from Resource.type?
4. Which booking information fields must be collected and persisted?
5. Can patients edit/upload after expiry? What happens to in-flight uploads?
6. Which Document statuses satisfy submission? Are duplicates allowed, and how does replacement work?
7. What identifies an idempotent replay, and what response should conflicting retries receive?
8. Is expiry evaluated at confirmation, or must transaction commit precede the deadline? What if schedules change during a hold?
9. How are document mutations and submission serialized?
10. Should standalone Slot booking remain exposed after integration?
11. What is Dev2's restoration contract, including linked historical bookings?
12. What authenticated actor/clinic/doctor context must shared staff calls receive?
13. Who emits each event? Is durable delivery/deduplication required?
14. What storage credentials, existing-bucket privacy checks and public signing origin are required?
15. Are period/qrToken intentionally removed, and what coordinated migration/QR contract is intended?

**Audit conclusion:** reuse M1/M2, address confirmed gaps incrementally, and settle cross-team contracts before dependent implementation. This report authorizes no implementation, migration or dependency changes.
