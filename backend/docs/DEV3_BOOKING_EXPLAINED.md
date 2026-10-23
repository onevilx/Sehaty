# Dev 3: Understanding the Booking Code and Your Remaining Work

> **Workflow update — 22 October 2026:** [The confirmed journey](DEV2_DEV3_BOOKING_WORKFLOW.md) is search → resource → availability → select time → hold → information/documents → atomic submit → reception. Current code explanations below are not a claim that draft timing, hold binding or submit are implemented. See the [API contract](DEV2_DEV3_BOOKING_API_CONTRACT.md) and [diagrams](DEV2_DEV3_BOOKING_SEQUENCES.md).

Reviewed on 21 October 2026. This guide describes the current working files, including uncommitted work. It is a code review and learning guide, not a claim that runtime tests have passed.

## 1. Your job in plain language

You are building the patient's appointment folder. The patient starts a draft, attaches the required documents, selects an available time, and submits the folder to reception.

Dev 1 identifies the logged-in patient. Dev 2 manages doctors, machines, schedules, and available times. You own booking rules and documents. Dev 4 reviews submitted bookings. Dev 5 receives events and sends notifications.

**A draft booking is an unfinished folder. Creating it currently reserves no appointment time.**

## 2. What was read

The complete `backend/src/booking/` folder contains four files:

```text
booking/
├── booking.module.ts
├── booking.controller.ts
├── booking.service.ts
└── dto/
    └── create-booking.dto.ts
```

Related code was checked for context: application registration, global validation, authentication guards, Prisma's Booking model, document integration, and Dev 2's slot confirmation helper.

Requirements come from [the Dev 3 assignment](../../dev2_docs/Dev3.md). The more recent [slot integration handoff](DEV3_SLOT_INTEGRATION_HANDOFF.md) clarifies the intended final submission flow. Where older instructions disagree with the implementation, the differences are identified below rather than silently treating either as complete.

## 3. The basic vocabulary

| Term | Meaning in this project |
| --- | --- |
| Endpoint | An address and action the backend accepts, such as `POST /booking` |
| Request | A message sent to the backend |
| Body | The data sent with a request, usually JSON |
| Controller | Receives a request and passes the work to a service |
| DTO | Defines which input fields are accepted and their validation rules |
| Guard | Checks whether a caller is allowed to reach an endpoint |
| Service | Performs the booking operation |
| Prisma | The tool used to read and write PostgreSQL records |
| JWT | A signed login token sent with requests |
| UUID | A particular format of identifier; a valid format does not prove a record exists |
| `null` | No value has been assigned |

## 4. Each file explained

### `booking.module.ts`: connects the booking pieces

The module imports `AuthModule` and `PrismaModule`, registers `BookingController`, and provides `BookingService`.

NestJS supplies the service instances through constructors. This is called dependency injection: a class receives the tools it needs instead of creating them itself.

`AppModule` imports `BookingModule`, so these booking endpoints are connected to the application. BookingModule does not currently import `DocumentsModule` or `SlotsModule`. The later document review registered DocumentsModule separately in AppModule; see [the document guide](DEV3_DOCUMENTS_EXPLAINED.md) for its current implementation.

### `dto/create-booking.dto.ts`: checks the submitted form

The accepted JSON has two fields:

```json
{
  "resourceId": "115f0591-7271-46e3-acc5-7607648ddeeb",
  "type": "machine"
}
```

That ID is only a format example. Use an actual resource from your development database when testing.

- `@IsUUID()` requires `resourceId` to have UUID format.
- `@IsIn(['consultation', 'machine'])` accepts only those two exact, lowercase type values.
- `@ApiProperty()` supplies API documentation metadata. It does not validate the input or, by itself, create a Swagger web page.
- `!` in `resourceId!: string` is a TypeScript initialization assertion. It is not a runtime check.

`main.ts` enables a global `ValidationPipe`. Missing or invalid required fields are rejected with `400`; extra body properties are also rejected. Do not send `patientId`, `status`, or `slotId` to this endpoint.

There is an unused `IsString` import. That is a cleanup detail, not extra validation.

### `booking.controller.ts`: receives three kinds of requests

`@Controller('booking')` gives these routes the `/booking` prefix.

All three routes use `JwtAuthGuard` and `RolesGuard`, with `@Roles('patient')`. The caller needs a valid login token containing the patient role.

`req.user.sub` means the authenticated user's identifier. The server obtains ownership from the verified token rather than trusting an ID sent in the body.

| Method and route | Controller method | Action |
| --- | --- | --- |
| `POST /booking` | `create()` | Passes the patient's identity and validated body to the service |
| `GET /booking/mine` | `findMine()` | Requests the current patient's bookings |
| `GET /booking/:id` | `findOne()` | Requests one booking belonging to that patient |

In the last route, `:id` is replaced with a booking's actual ID. `ParseUUIDPipe` rejects an incorrectly formatted booking ID with `400`. The fixed `mine` route is declared before the parameterized route.

`AuthenticatedRequest` is a TypeScript description of the request shape. The guard performs the actual authentication.

### `booking.service.ts`: performs the database operations

**`create(patientId, dto)`** calls `prisma.booking.create()` and saves:

```text
patientId  = logged-in patient's ID
resourceId = submitted resource ID
type       = submitted consultation or machine
status     = DRAFT
slotId     = null
```

Prisma generates the booking ID and creation time using schema defaults. The service returns the created record. It does not hold a slot, upload documents, generate a QR token, submit the booking, or emit an event.

**`findMine(patientId)`** calls `findMany()` with an ownership filter. It returns an array, newest first. No bookings means `[]`. Pagination is not implemented.

**`findOneForPatient(id, patientId)`** searches using both identifiers. A missing booking or one belonging to someone else returns `404 Booking not found`. This avoids revealing whether another patient's booking exists.

`await` waits for the database result. `throw new NotFoundException(...)` stops the operation and causes an HTTP error response.

The service contains an unused `ForbiddenException` import and a commented-out import. Neither adds behavior.

## 5. How one creation request travels

```text
POST /booking + login token + JSON body
    → guards check authentication and patient role
    → validation checks the body
    → controller reads the patient ID from the token
    → service asks Prisma to create a DRAFT
    → PostgreSQL stores the record
    → backend returns the created booking (normally HTTP 201)
```

## 6. What the database actually guarantees

See [schema.prisma](../prisma/schema.prisma), model `Booking`.

| Field | Meaning | Current creation behavior |
| --- | --- | --- |
| `id` | Booking reference | Generated UUID |
| `patientId` | Patient identifier | Taken from login token |
| `resourceId` | Doctor or machine identifier | Taken from validated body |
| `slotId` | Selected appointment interval | Explicitly `null` |
| `type` | Consultation or machine booking | Taken from validated body |
| `status` | Workflow stage | `DRAFT` |
| `period` | Optional named period | Unset, normally `null` |
| `qrToken` | Optional QR-related value | Unset, normally `null` |
| `createdAt` | Creation timestamp | Generated automatically |

`@@map("bookings")` means Prisma calls the model `Booking`, while PostgreSQL calls the table `bookings`. Likewise, `patientId` maps to the database column `patient_id`; API responses currently use camelCase.

The schema explicitly relates Booking to Slot and Document. However, `patientId` and `resourceId` are currently plain string fields without User/Resource relations. The creation service does not check resource existence, resource status, or whether its type matches the booking type.

Booking `status` is a string. The lifecycle comment in the schema does not enforce legal transitions. Also, `slotId` is not unique, so the schema alone does not guarantee one booking per slot.

Although the schema declares `documents`, `chatSessions`, and `queueEntries` relations, the current booking queries do not include those related records in their responses.

## 7. What remains your responsibility

These are remaining requirements or integration decisions, not features already implemented in this folder and not a verified numbered M1/M2 plan.

| Area | What remains |
| --- | --- |
| Draft validation | Verify the resource exists and its type matches; agree eligibility rules with Dev 2 |
| Document checklist | Expose `GET /booking/requirements`; checklist logic exists outside this folder but has no endpoint |
| Documents | The document review connected real storage, validation, checklist routes, and owner checks; integrate those checks into future submission |
| Submission | Add `POST /booking/:id/submit`, check ownership, draft status, required documents, and slot eligibility |
| Reception access | Extend booking/document reads for authorized staff; current routes are patient-only |
| Status changes | Add staff status endpoint and enforce permitted transitions with Dev 4 |
| Cancellation | Define patient cancellation rules and coordinate restoring a booked slot with Dev 2 |
| Notifications | Emit agreed booking events; coordinate payloads with Dev 5 |
| QR token | Original guide requires generation; agree timing and purpose before implementing |
| Frontend | Connect wizard, dashboard, and booking detail views to the API; current relevant routes are placeholders |
| Tests | Add booking behavior tests; there are currently no test files in this folder |

The checklist outside this folder currently handles ID and referral only. The original assignment also mentions insurance and follow-up requirements; those conditions need agreement and implementation if retained in scope.

### Updated agreement: hold before information and documents

The earlier Documents Before Hold plan is superseded. The confirmed patient flow is:

```text
Search → resource details → availability → select time → acquire five-minute hold
  → complete/save information and upload documents
  → one Submit request → one shared SQL transaction:
       validate owned draft, information, persisted documents and associated hold
       confirm Slot HELD → BOOKED using Dev 2's helper and the same tx
       save final slotId and Booking DRAFT → SUBMITTED
  → commit both changes or roll back both → reception review
```

Exact empty-DRAFT creation timing, secure hold association and tentative slot persistence remain undecided. Current `slotId: null` is source behavior, not a final design decision. Linking a slot to a draft can affect Dev 2's “no linked bookings” hold eligibility; review the decision register before implementing it.

Hold expiry must preserve saved draft information and completed uploads. The expired hold cannot submit the booking; obtain fresh availability and a new hold before retrying. Current draft reads/uploads do not enforce the new flow. Existing manual tests below exercise current endpoints in isolation, not a complete new-workflow acceptance test.

Dev 2 exports `SlotsService.confirmForBooking(tx, slotId, resourceId, patientId, holdToken)`. The future submit service must use the same transaction for both slot and booking writes. The standalone `/slots/:id/book` route remains slot-only. Concurrency, document-edit races, duplicate-submit behavior, deadline semantics and post-commit event delivery require joint decisions/tests.

## 8. Test the existing booking endpoints, step by step

Use a working development database and backend. These instructions are a test plan; they were not executed for this document. Do not reset the database to follow this guide.

### Step 1: choose an API base URL

In Postman, use either:

- Direct backend: `http://localhost:3000`
- Through the HTTPS proxy: `https://localhost/api`

The proxy removes `/api` before forwarding to NestJS. Direct requests do not need `/api`.

### Step 2: obtain a patient login token

Send `POST /auth/login` with JSON containing your own development account's `email` and `password`. Copy the returned `access_token` into Postman's Authorization tab, type **Bearer Token**.

If you have no account, `POST /auth/register` accepts `email`, `password` (8–128 characters), and `full_name` (2–100 characters). Registration currently creates a patient account and returns a token. Use disposable development details; do not share tokens in screenshots or commit them.

### Step 3: choose a real resource

Send `GET /resources?status=ONLINE&page=1&pageSize=10`. Choose an ID from `items`. Current booking validation requires UUID format, while some seed resources have non-UUID IDs. Use a real UUID resource for these checks until that contract is reconciled.

Map Resource `DOCTOR` to booking `consultation`, and Resource `MACHINE` to booking `machine`.

### Step 4: create and retrieve a draft

1. Send `POST /booking`, using the JSON shape in section 4 and the patient token.
2. Expect `201` and a booking with your patient's ID, `status: "DRAFT"`, and `slotId: null`. Save its `id`.
3. Send `GET /booking/mine`. Expect `200` and an array containing that booking.
4. Send `GET /booking/YOUR_BOOKING_ID`. Expect `200` and that booking.

### Step 5: verify rejection and privacy behavior

| Check | Expected current result |
| --- | --- |
| Missing/invalid/expired login token | `401` |
| Valid account without patient role | `403` |
| Invalid resource UUID in creation body | `400` |
| Missing `resourceId` or `type` | `400` |
| Unsupported type such as `surgery` | `400` |
| Extra creation property such as `patientId` | `400` |
| Invalid booking UUID in detail URL | `400` |
| Well-formed booking UUID that does not exist | `404` |
| Patient B requests Patient A's booking | `404` |
| Patient B lists `/booking/mine` | Patient A's booking is absent |

### Step 6: understand a current validation gap

A well-formed resource UUID that does not exist can currently be accepted, because neither the service nor a Resource foreign key checks it. This is a known gap, not intended final behavior. Test it only in disposable development data if needed.

### Step 7: distinguish compilation from correctness

From `backend/`, `npm run build` checks compilation and generates Prisma types. It does not prove authentication, persistence, privacy, or slot coordination works. Existing Jest tests elsewhere do not replace booking-specific tests. The temporary assistant-authored integration test and behavior changes were removed when the user clarified that only merge/dependency work was authorized.

Future submission tests must verify missing documents, wrong ownership, wrong/expired hold tokens, resource mismatch, repeated submission, competing requests, and rollback when one database operation fails. Use a dedicated test database for those integration checks.

## 9. Suggested learning order

1. Understand and manually test these three existing booking routes.
2. Resolve resource validation and identifier contracts.
3. Understand, connect, and test the document/checklist features.
4. Implement and test atomic submission with Dev 2's helper.
5. Implement authorized staff reads, legal status transitions, and agreed events.
6. Connect and verify patient-facing pages.

Work through one step at a time. A feature is complete only when its behavior has been verified, not just when its file exists.
