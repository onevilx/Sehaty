# Sehaty Glossary

This is a living reference for concepts used in Dev 2's code. Each entry gives
a plain definition, a C/C++ comparison when useful, and the main project files
where the concept appears.

For B3, start with [Schedule rules](#schedule-rules-b3), then read
[the transaction walkthrough](#database-isolation-and-serializable-transactions-b3).
The examples describe the current `SchedulesService`, not future Slot generation.

## Backend architecture

**Controller** — Receives HTTP requests, extracts their input, calls a service,
and returns the result. It is similar to an adapter that converts external input
into normal C++ function calls. Appears in `backend/src/**/*controller.ts`.

**Service** — A class containing business logic such as holding, releasing, or
booking a slot. It is similar to a C++ class whose member functions implement
domain rules. Appears in `backend/src/**/*service.ts`.

**DTO (Data Transfer Object)** — A class describing and validating data received
from an HTTP request. It is similar to a C++ input struct with validation rules.
Appears in `backend/src/**/dto/*.ts`.

**Module** — A NestJS class that groups related controllers, services, imports,
and exports. It is similar to wiring together a collection of C++ components.
Appears in `backend/src/**/*module.ts`.

**Decorator** — An `@Something()` instruction that adds metadata to a class,
method, or property for NestJS or another library to read. C++ attributes are
the closest comparison. Appears throughout NestJS controllers, services, DTOs,
and scheduled jobs.

**Guard** — Code executed before a controller route to decide whether a request
may continue. It is similar to an authorization check placed before a protected
C++ function call. Appears in `backend/src/auth/guards/` and protected
controllers.

**Dependency injection** — A class receives required objects through its
constructor instead of constructing them itself. It is similar to passing an
interface or dependency into a C++ constructor. Appears in services,
controllers, modules, and tests.

## HTTP and authentication

**HTTP endpoint** — A method and URL that clients can call, such as
`POST /slots/:id/hold`. It is similar to a public function exposed over the
network. Appears in controller files.

**HTTP method** — The operation word at the start of a request: `GET` reads,
`POST` starts or creates an action, `PATCH` changes part of a record, and
`DELETE` removes or retires it. It is similar to choosing which public C++
member function to call. Appears in controllers and `DEV2_API_TEST_FLOW.md`.

**Query parameter** — An optional input written after `?` in a URL, such as
`?status=ONLINE&page=1`. It is similar to passing named filter arguments to a
function. Appears in `backend/src/resources/resources.controller.ts`.

**Bearer token** — The standard `Authorization: Bearer <JWT>` header used to
send a login token with a protected request. It is similar to passing a signed
access credential before calling a protected function. Appears in protected
Slot requests documented in `DEV2_API_TEST_FLOW.md`.

**JWT (JSON Web Token)** — A signed token proving the identity and roles of the
requesting user. Dev 1's authentication code validates it. Appears in
`backend/src/auth/` and protected controllers.

**Authentication** — Proving who the requester is, such as validating a JWT
and loading its user identity. A missing or invalid JWT produces `401
Unauthorized` on protected Resource routes.

**Authorization** — Deciding what an authenticated user may do. A patient is
authenticated but receives `403 Forbidden` when attempting an admin-only
Resource mutation.

**HTTP status code** — A numeric result describing an HTTP outcome, such as
`201`, `400`, `401`, `403`, or `409`. It is similar to a structured result or
error code in C. Appears in API responses and NestJS exceptions.

## TypeScript and asynchronous work

**Promise** — An object representing a value that may become available later,
usually after database or network work. It is loosely similar to `std::future`
in C++, although JavaScript manages it through its event loop. Appears in
asynchronous services and tests.

**async** — Marks a function that returns a Promise and can use `await`. Appears
in database services, guards, scheduled jobs, and tests.

**await** — Pauses the current async function until a Promise completes without
blocking the whole JavaScript process. It is loosely similar to waiting for a
C++ future. Appears in async functions.

**try/finally** — Runs the `try` block and guarantees that the `finally` block
is attempted afterward, whether the first block succeeds or throws. It is used
for cleanup such as closing a database connection; RAII destructors provide a
similar cleanup guarantee in C++.

**Placeholder implementation** — Temporary code that has the correct function
name or route but does not perform the real operation yet. It is similar to a
C++ stub that only returns a fixed string. Historical CLI scaffolds used these;
the current Resource/Schedule CRUD methods perform real database operations.

**Unary `+` conversion** — Writing `+value` asks JavaScript to convert a value
to a number. It is loosely similar to parsing a numeric C string, but an invalid
value becomes `NaN`. It must not be used for Resource or Schedule IDs because
Prisma defines them as strings. Removed from the original CLI controller stubs.

**PartialType** — A NestJS helper that creates a DTO where every property from
another DTO is optional. It is useful for PATCH requests, which change only the
fields the client sends. Appears in
`backend/src/resources/dto/update-resource.dto.ts`.

**IsNotEmpty** — A `class-validator` decorator that rejects an empty string or
another empty value in request data. It is similar to checking that a C++ input
string is not empty before using it. Appears in
`backend/src/resources/dto/create-resource.dto.ts`.

## Database and Prisma

**Prisma** — The project's database client and schema tool. It converts
TypeScript method calls into PostgreSQL queries. Appears in `backend/prisma/`
and services using `PrismaService`.

**Prisma `create()`** — Inserts one new row into a database table and returns
the created record. It is similar to calling an insert function with a C++
struct containing the new row's fields. Appears in
`backend/src/resources/resources.service.ts`.

**Soft deletion / retirement** — Removes a record from normal use by changing
its status instead of physically deleting its database row. It preserves
related history, similar to setting a C++ object's state to `RETIRED` while
keeping the object stored. Used by Resource deletion in
`backend/src/resources/resources.service.ts`.

**Hard deletion** — Permanently removes a database row. Related foreign keys or
cascade rules may block the operation or remove dependent data. It is not used
for the normal Resource deletion workflow; Schedule removal uses it in
`backend/src/schedules/schedules.service.ts`.

**Migration** — A versioned description of database-structure changes. It is
similar to applying ordered patches to a database schema. Appears in
`backend/prisma/migrations/`.

**Prisma schema** — The declarative description of models, fields, relations,
enums, indexes, the database provider, and the generated client. It describes
the database structure the application expects. It is similar to C/C++ type
declarations plus database constraints. Appears in
`backend/prisma/schema.prisma`.

**Prisma migration folder** — A timestamped directory containing the SQL needed
for one ordered database-structure change. Migration folders are project
history and must be applied in order. Appears under
`backend/prisma/migrations/`.

**migration.sql** — The actual PostgreSQL commands for one Prisma migration,
such as `CREATE TABLE` or `ALTER TABLE`. It is similar to the concrete patch
generated from a higher-level change. Appears inside every timestamped migration
folder.

**Prisma Client** — Generated TypeScript code that exposes methods such as
`prisma.slot.updateMany()` based on the models in `schema.prisma`. It is similar
to generated C++ bindings for an external system. Generated by
`npx prisma generate` and used through `backend/src/prisma/prisma.service.ts`.

**PrismaService** — The NestJS-managed wrapper around Prisma Client used by
application services to access PostgreSQL. It gives the application one shared
database dependency through dependency injection. Appears in
`backend/src/prisma/prisma.service.ts`.

**DATABASE_URL** — The environment variable that tells Prisma which PostgreSQL
server, database, and schema to use. It is comparable to a connection string
read with `getenv()` in C/C++. Appears in `backend/prisma/schema.prisma` and
local environment files.

**prisma migrate dev** — A development command that creates a new migration
from schema changes, applies it to the development database, and normally
regenerates Prisma Client. Use it while designing a new schema change; do not
use it merely to apply existing migrations in production or test environments.

**prisma migrate deploy** — Applies existing, not-yet-applied migration folders
to the selected database without inventing a new migration. This is the command
used to prepare `sihaty_test` from committed migration history.

**prisma generate** — Regenerates the TypeScript Prisma Client from
`schema.prisma`. It changes generated application code, not PostgreSQL tables.

**_prisma_migrations** — A table maintained by Prisma inside each database. It
records which migration folders have already been applied so Prisma does not
apply the same migration twice.

### Prisma and migration graph

```mermaid
flowchart TD
    A[Developer edits schema.prisma] --> B[npx prisma migrate dev]
    B --> C[Create timestamped migration folder]
    C --> D[migration.sql]
    D --> E[Apply SQL to development database: sihaty]
    D --> F[npx prisma migrate deploy]
    F --> G[Apply SQL to test database: sihaty_test]
    E --> H[_prisma_migrations records applied migration]
    G --> I[_prisma_migrations records applied migration]

    A --> J[npx prisma generate]
    J --> K[Generated Prisma Client]
    K --> L[PrismaService]
    L --> M[ResourcesService / SlotsService / CleanupService]
    M --> N[Prisma query]
    N --> O[PostgreSQL database selected by DATABASE_URL]

    P[backend/.env] --> Q[DATABASE_URL points to sihaty]
    R[backend/.env.test] --> S[Exported DATABASE_URL points to sihaty_test]
    Q --> O
    S --> O
```

The schema has two separate jobs:

```text
schema.prisma
    |
    | database structure history
    v
migration folders -> migration.sql -> PostgreSQL tables

schema.prisma
    |
    | TypeScript database API
    v
prisma generate -> Prisma Client -> PrismaService -> application services
```

The environment selects the target database:

```text
Normal development command
    -> backend/.env
    -> DATABASE_URL
    -> database sihaty

Test command after `source .env.test`
    -> exported DATABASE_URL
    -> database sihaty_test
```

Prisma may print `Environment variables loaded from .env` because it discovers
that file automatically. In the migration run used for this project, the
already-exported `DATABASE_URL` from `.env.test` remained the selected value.
The authoritative confirmation was Prisma's datasource line, which named
database `sihaty_test`.

Concrete test-database migration trace:

```text
1. The shell loads backend/.env.test.
2. DATABASE_URL points to sihaty_test.
3. `npx prisma migrate deploy` reads schema.prisma for datasource settings.
4. Prisma finds two committed migration folders.
5. It applies 20260908065732_init/migration.sql.
6. It applies 20260910120000_dev2_new/migration.sql.
7. sihaty_test now has the same expected tables and constraints.
8. sihaty development data remains separate and unchanged.
```

**updateMany()** — A Prisma operation that updates every row matching its
`where` conditions and returns how many rows changed. Appears in the slot
lifecycle and cleanup services.

**Transaction** — Multiple database operations treated as one unit: either all
succeed and commit or their database changes roll back. It is similar to a
critical operation that must not leave partially updated state, but it is not
automatically a C++ mutex. Used now by Schedule create/update in
`backend/src/schedules/schedules.service.ts`; isolation is explained below.

**Atomic conditional update** — A database condition check and update performed
as one indivisible operation. It is similar to compare-and-swap in concurrent
C/C++ programming. Appears in `backend/src/slots/slots.service.ts`.

**Race condition** — A bug where the outcome depends on the timing of
simultaneous operations. It is similar to two C++ threads modifying shared state
without correct synchronization. Slot holding and Schedule overlap checks must
prevent this.

## Schedule rules (B3)

**Schedule versus Slot** — A Schedule is a recurring weekly rule, such as
"this doctor works every Monday, 09:00–12:00." A Slot is a dated bookable interval,
such as "Monday October 5, 09:00–09:30." Schedule CRUD does not create, update,
or delete Slots; generation belongs to B4. See `backend/prisma/schema.prisma`
and `backend/src/schedules/schedules.service.ts`.

**Admin-only Schedule API** — All Schedule routes, including GET, require JWT
authentication and the admin role. Patients read available Slots rather than
internal recurring rules. Missing/invalid credentials give `401`; an
authenticated non-admin gets `403`. See
`backend/src/schedules/schedules.controller.ts`.

**ISO weekday** — A weekday number: Monday `1`, Tuesday `2`, Wednesday `3`,
Thursday `4`, Friday `5`, Saturday `6`, Sunday `7`. Not JavaScript's
`Date.getDay()` numbering, which uses Sunday `0`. See
`backend/src/schedules/dto/create-schedule.dto.ts`.

**HH:mm validation** — `/^(?:[01]\d|2[0-3]):[0-5]\d$/` accepts a two-digit
24-hour time. `^` starts the input, `$` ends it, `(?:...)` groups alternatives,
and `|` means OR. `[01]\d` accepts hours `00–19`; `2[0-3]` accepts `20–23`;
`[0-5]\d` accepts minutes `00–59`. `\d` means one digit. Accepts `09:05`,
rejects `9:05`, `24:00`, `12:60`, and extra text. Fixed-width valid times sort
chronologically as strings, so `"09:00" < "12:00"`. Format validation does not
check start-before-end; `ensureValidTimeRange()` does that separately. See
`backend/src/schedules/dto/create-schedule.dto.ts`.

**OmitType / PartialType** — `OmitType(CreateScheduleDto, ['resourceId'] as const)`
creates a DTO without `resourceId`; `PartialType(...)` makes the remaining
fields optional. PATCH can change a weekday/time without moving the rule to a
different Resource. `as const` preserves the literal field name for TypeScript.
Optional validation can also skip `null`; optional is not automatically
"undefined allowed, null rejected." See
`backend/src/schedules/dto/update-schedule.dto.ts`.

**Nullish fallback (`??`)** — `patch.startTime ?? existing.startTime` uses the
existing value only when the patch value is `undefined` or `null`, not when it
is `0`, `false`, or `""`. The service combines submitted and existing fields
before checking the resulting interval. See `SchedulesService.update()`.

**Object property (`:`) versus assignment (`=`)** — `const id = '111'` assigns
a variable; `{ id: '111' }` creates an object with a property named `id`.
`{ resourceId }` is shorthand for `{ resourceId: resourceId }`. These objects
describe Prisma query input; they are not database changes by themselves.

**Object spread (`...`)** — Copies an object's properties into another object.
`...(id ? { id: { not: id } } : {})` adds an ID filter only when `id` exists.
`condition ? a : b` selects one of two values. The current helper expresses
the same idea using `if (excludeScheduleId) { where.id = ...; }` instead.

**Prisma.ScheduleWhereInput** — A generated TypeScript type describing valid
Schedule filters. `Prisma` is imported from `@prisma/client`; the type comes
from Prisma Client generated from the `Schedule` model, not a class we wrote.
`const where: Prisma.ScheduleWhereInput = {...}` checks the filter's shape at
compile time. It does not query or lock the database. See
`SchedulesService.findOverlappingSchedule()`.

**findFirst / findUnique / findMany** — `findFirst()` returns one matching row
or `null`; `findUnique()` looks up a unique identifier and returns a row or
`null`; `findMany()` returns an array, possibly empty. These read operations
do not update anything. The overlap helper needs only one conflicting row,
not every match. See `backend/src/schedules/schedules.service.ts`.

**Overlap / half-open interval** — Two time ranges overlap when
`existing.startTime < candidate.endTime` AND
`existing.endTime > candidate.startTime`. Prisma spells these operators `lt`
(less than) and `gt` (greater than). Both conditions must hold, on the same
Resource and weekday. The end boundary is excluded: adjacent rules are allowed.

```text
Same Resource: doc-dr-leila-benomar; same weekday: Monday (1)

Time          09:00        11:00   12:00        14:00
111 existing  [-------------------)
222 candidate             [-------------------)  overlap -> 409
333 candidate                     [-----------)  adjacent -> allowed

For 222: 09:00 < 14:00 AND 12:00 > 11:00 -> true AND true
For 333: 09:00 < 14:00 AND 12:00 > 12:00 -> true AND false
```

**Update self-exclusion (`not`)** — When editing Schedule `111`,
`where.id = { not: '111' }` means "search rows whose ID is NOT equal to 111."
Otherwise its old row could falsely conflict with its own proposed times.
This excludes it only from the conflict search; it does not delete it or stop
the later update. Other rules for the same Resource/day still get checked.

```text
Database: same doctor, same Monday
111: 09:00–12:00  <- the row being edited
222: 13:00–16:00  <- another rule

PATCH 111 -> 10:00–12:00
  ignore 111 in overlap search -> 222 does not overlap
  tx.schedule.update({ where: { id: '111' }, ... }) -> save 111

PATCH 111 -> 11:00–14:00
  ignore 111 in overlap search -> 222 overlaps
  throw 409 -> do not update 111; leave 222 unchanged
```

## Database isolation and Serializable transactions (B3)

### 1. The problem: correct checks can still race

Two admins submit the same doctor/Monday `09:00–12:00` while no rule exists.
Each request has a valid overlap check, but the check and write depend on what
the other request does between them.

```text
Time     Request A                         Request B
1        SELECT overlaps -> none
2                                          SELECT overlaps -> none
3        INSERT rule A
4                                          INSERT rule B
5        return 201                         return 201

Wrong final state: two overlapping rules for the same doctor/day.
```

The issue is not that the IDs match: each insert can have a different UUID.
The business rule concerns overlapping times, not duplicate IDs. JavaScript
`await` does not synchronize two HTTP requests or two backend instances.

### 2. Transaction vocabulary

**Commit** — Make a successful transaction's database changes permanent.
**Rollback** — Discard its database changes after failure. Neither one undoes
emails or other external actions, so a retried callback should contain database
work, not irreversible side effects.

**ACID** — Four transaction properties: Atomicity (all-or-nothing writes),
Consistency (preserve enforced constraints), Isolation (control concurrent
interference), Durability (committed data persists). Our custom no-overlap rule
still needs its query and transaction logic; ACID does not invent that rule.

**Isolation level** — The database policy governing what concurrent
transactions can observe and which combinations may commit. It is not a
separate database, a user permission, or merely a JavaScript setting. A normal
transaction gives all-or-nothing writes but does not by itself prevent our race.

**Snapshot / MVCC** — PostgreSQL reads versions of rows through a consistent
view. A check can therefore see no matching rule even while another transaction
is inserting one. See the [PostgreSQL concurrency overview](https://www.postgresql.org/docs/15/mvcc-intro.html).

| PostgreSQL isolation | Reading behavior | Enough for this check-then-insert? |
| --- | --- | --- |
| Read Uncommitted | Behaves as Read Committed in PostgreSQL | No |
| Read Committed (default) | Each statement gets a fresh view of committed data | No: both checks can finish before either commit |
| Repeatable Read | Stable transaction snapshot | No: both can see an empty range and insert different rows |
| Serializable | Successful transactions must be equivalent to some one-at-a-time order | Yes, with the complete check/write transaction and conflict handling |

Serializable does **not** mean PostgreSQL literally runs every request one at
a time or takes one global C++-style mutex. Concurrent work still happens.
It may reject a transaction whose dependencies would produce an impossible
serial result. See [PostgreSQL Serializable isolation](https://www.postgresql.org/docs/15/transaction-iso.html#XACT-SERIALIZABLE).

### 3. Why a serial order solves our example

```text
Equivalent safe order: A, then B

A: check -> none -> insert -> commit -> 201
B: check -> sees A -> overlap -> 409, no insert

Or B, then A: B succeeds and A gets 409.
Both 201 responses cannot be the result of either safe order.
```

All create/update operations enforcing this rule must use the protected path.
A seed, direct SQL write, or future endpoint that bypasses it is not covered
by this application's guarantee. Serializable does not replace a database
constraint against arbitrary writers.

### 4. Our Prisma transaction: the exact code path

**Interactive transaction (`$transaction(callback, options)`)** — Prisma opens
a transaction and calls our function with a transaction-bound client `tx`.
If the callback succeeds and the transaction commits, Prisma resolves with its
result; a thrown error aborts it. See
`SchedulesService.runSerializableTransaction()` and the
[Prisma transaction guide](https://docs.prisma.io/docs/orm/v7/prisma-client/queries/transactions).
This project uses Prisma 5.22; the linked guide is current documentation, not
a request to upgrade the installed client.

```ts
return await this.prisma.$transaction(operation, {
  isolationLevel: Prisma.TransactionIsolationLevel.Serializable,
});
```

- `operation` is the function containing the complete read/check/write sequence.
- `$transaction` runs that function within one database transaction.
- `isolationLevel:` is an object property selecting the database's policy.
- `Prisma.TransactionIsolationLevel.Serializable` is Prisma's named level value.
- `return await` lets the surrounding `try/catch` catch callback or commit errors.
  Returning the Promise without awaiting it here would miss later rejections.

**Prisma.TransactionClient (`tx`)** — The database client for this particular
transaction. `tx.schedule.findFirst()` and `tx.schedule.create()` belong to the
same transaction. `this.prisma` is the ordinary injected client, not an alias
for `tx`. Helpers must receive `tx` to keep their queries inside the transaction.

```text
POST /schedules
  -> JWT + admin guards
  -> DTO format validation
  -> create(): start < end check
  -> runSerializableTransaction(callback)
       -> ensureResourceExists(resourceId, tx)
       -> findOverlappingSchedule(..., undefined, tx)
       -> if overlap: throw 409
       -> otherwise: tx.schedule.create(...)
  -> successful commit -> controller returns created rule (201)

PATCH /schedules/:id
  -> reject empty patch
  -> same transaction helper
       -> findOne(id, tx)
       -> merge supplied fields with existing values using ??
       -> validate combined time range
       -> overlap check excluding id, using tx
       -> tx.schedule.update(...)
  -> successful commit -> return updated rule (200)
```

**Union type / default parameter** — In
`database: Prisma.TransactionClient | PrismaService = this.prisma`, `|` means
the parameter accepts either TypeScript type; `=` supplies the default when
the argument is omitted or `undefined`. `database.schedule...` uses the client
passed by the caller. Create/update explicitly pass `tx`; ordinary reads use
the default. This is similar to passing a database context into a C++ helper.

**Generic `<T>` / callback** — In the helper signature,
`operation: (tx: Prisma.TransactionClient) => Promise<T>` means "a function
receiving tx and eventually returning a value of type T." `<T>` preserves the
result type, like a C++ function template. `async (tx) => {...}` is an async
arrow function, comparable to a C++ lambda. The transaction helper runs it;
passing it does not immediately run it.

### 5. P2034 and retry: two different kinds of conflict

```mermaid
flowchart TD
    A[Attempt 1] --> B[Open Serializable transaction]
    B --> C[Read and validate using tx]
    C --> D{Overlap found?}
    D -->|Yes| E[Throw overlap error: rollback and HTTP 409]
    D -->|No| F[Write using tx and attempt commit]
    F -->|Success| G[Return saved Schedule]
    F -->|Error| H{Known Prisma P2034?}
    H -->|No| I[Rethrow original error]
    H -->|Yes| J{Attempt below 3?}
    J -->|Yes| K[Increase attempt: rerun all reads and writes]
    K --> B
    J -->|No| L[HTTP 409: repeated concurrent change]
```

Read/validation failures also abort the transaction and are rethrown unchanged;
the diagram highlights the write/commit retry path, not every possible error.

**P2034** — Prisma's known request error code for a transaction write conflict
or deadlock. It is not our overlap message. The helper recognizes it using
`error instanceof Prisma.PrismaClientKnownRequestError` AND
`error.code === 'P2034'`, then retries the **whole transaction**, including reads.
Prisma recommends handling this failure with transaction retries; see the
[transaction conflict guidance](https://docs.prisma.io/docs/orm/v7/prisma-client/queries/transactions#transaction-timing-issues).

```text
One possible concurrent execution (either request can win):

A / transaction A                  B / transaction B
check -> no overlap               check -> no overlap
insert                            attempt insert
commit succeeds                   database aborts conflicting transaction
201                               Prisma rejects with P2034
                                  catch P2034 -> open NEW transaction
                                  recheck -> now sees A's committed rule
                                  throw overlap ConflictException
                                  409, no second rule saved
```

B might instead see A on its first check and immediately return 409 without
P2034. The exact interleaving is not promised; the protected outcome matters.

| Error | What our helper does | HTTP outcome |
| --- | --- | --- |
| Existing overlapping rule | Rethrow immediately; no retry | 409: `Schedule overlaps an existing schedule` |
| P2034 on attempt 1 or 2 | Rollback has occurred; rerun callback in a new transaction | Depends on the fresh check/commit |
| P2034 on attempt 3 | Stop retrying; throw ConflictException | 409: `Schedule could not be saved because of a concurrent change` |
| Other error, such as missing Resource | Rethrow unchanged; no retry | Its original handling, such as 404 |

**Bounded retry** — `for (let attempt = 1; attempt <= 3; attempt++)` allows
three total attempts: the initial try plus at most two retries. It does not
mean three retries. The current helper has no delay/backoff. On P2034 before
the last attempt, reaching the end of `catch` advances the loop. The final
`Schedule transaction failed` throw after the loop is a defensive fallback;
normal success/errors already return or throw inside the loop.

### 6. Manual evidence and limits

The concurrent Postman check reported one `201` and one `409`, which matches
the rule above. This is manual evidence, not completed automated coverage.
Existing Schedule rules must not overlap the test's chosen Resource/day/time:
otherwise **both** requests can correctly get `409`. Two 409s can also need
investigation under contention; status codes alone do not reveal the cause.
Read the response messages and inspect the resulting rows.

The helper protects Schedule **create/update**, not every method in the
service. Listing remains ordinary reads, and deletion is not wrapped in this
helper. None of these Schedule operations generate or modify Slots.

## Slot lifecycle

**Slot lifecycle** — The permitted slot state transitions:
`AVAILABLE -> HELD -> BOOKED` or `HELD -> AVAILABLE`. Appears in
`backend/src/slots/`.

**Hold token** — A random server-generated secret proving that the client owns a
temporary slot hold. Appears in the Slot model, hold response, and release/book
DTOs.

**Hold expiration** — The deadline after which a temporary hold is no longer
valid. It is stored as `holdExpiresAt` in the database.

**Scheduled cleanup** — A background operation that periodically returns
expired held slots to `AVAILABLE`. Appears in
`backend/src/slots/slots-cleanup.service.ts`.

**Cron job** — A function automatically executed on a time schedule. It is
similar to a timer-triggered background function. Appears in
`backend/src/slots/slots-cleanup.service.ts`.

## Testing

**Unit test** — A test of one class or function in isolation, normally replacing
external dependencies with mocks. It is similar to testing one C++ class with
fake collaborators. Appears in `*.spec.ts`.

**Focused HTTP integration test** — A test that sends an HTTP request through
real NestJS routing, guards, and a controller while replacing the service with
a mock. `resources.authorization.spec.ts` uses this level to verify `401`,
`403`, admin success, and public Resource reads without using PostgreSQL.

**End-to-end test** — A test of the complete path through HTTP, guards,
controllers, services, Prisma, and a database. It is similar to running the
assembled C++ program with real input and checking its output. The planned
location is `backend/test/`.

**Specification file** — A Jest test file ending in `.spec.ts`. It describes how
production code is expected to behave.

**Mock** — A controlled fake dependency used instead of a real service or
database. It is similar to a fake C++ implementation of an interface. Appears
in Jest test files.

**Supertest** — A testing library that sends HTTP-style requests to the NestJS
test application and checks status codes and response bodies. Appears in
`resources.authorization.spec.ts`.

**jest.fn()** — Creates a fake function that can return controlled values and
record how it was called. Appears in Jest mocks.

**mockResolvedValueOnce()** — Configures one call of a mocked async function to
return a chosen successful Promise result. Appears in service unit tests.

**describe()** — Groups related Jest tests. It is similar to a named test suite.

**it()** — Defines one expected behavior. It is similar to one test function in
a C++ testing framework.

**expect()** — Creates a Jest assertion about a value or operation. It is
similar to `ASSERT_*` or `EXPECT_*` macros in C++ test frameworks.

**beforeEach()** — Runs setup code before every test in a group. It is similar
to a test-fixture setup function.

**beforeAll()** — Runs setup once before every test in a test suite, such as
connecting to a test database and creating shared test records. It is similar
to one-time suite setup in a C++ testing framework.

**afterAll()** — Runs cleanup once after every test in a test suite, such as
deleting test records and disconnecting from the database. It is similar to
one-time suite teardown in a C++ testing framework.

**Test fixture** — Controlled records or objects created specifically to place
a test in a known starting state. The concurrency test creates its own clinic,
resource, and available slot, then removes them afterward.

**Promise.allSettled()** — Starts or observes multiple Promise operations and
waits for every one to either succeed or fail. Unlike `Promise.all()`, one
failure does not stop collection of the other results. It is used to compare
two simultaneous slot-hold attempts.

**TestingModule** — A small NestJS container created for a test with only the
required controllers, services, and fake dependencies.

**Jest configuration** — A JSON or JavaScript configuration that tells Jest
where tests are located, which filenames count as tests, which runtime they use,
and how TypeScript is transformed into executable JavaScript. The planned
end-to-end configuration is `backend/test/jest-e2e.json`.

**testRegex** — A Jest configuration pattern used to select test filenames. For
example, `.e2e-spec.ts` separates real integration/end-to-end tests from normal
`.spec.ts` unit tests.

**ts-jest transform** — The Jest step that converts TypeScript test files into
JavaScript that Node.js can execute. It is loosely comparable to the compilation
step before running a C++ test binary.

## Configuration

**Environment variable** — A configuration value supplied outside the source
code, such as `DATABASE_URL`. It is similar to reading process configuration
through `getenv()` in C/C++.

**Shell session** — One running terminal shell with its own current directory,
variables, and command history. It is similar to one long-running process whose
state remains until it exits.

**source** — Reads a shell file and executes its assignments in the current
shell rather than in a separate child process. This allows `.env.test` values
to remain available to commands run afterward.

**exported variable** — A shell variable copied into child processes. It is
what makes `DATABASE_URL` visible to the `npx prisma` process, similar to values
read through `getenv()` by a C/C++ child process.

**set -a / set +a** — `set -a` makes subsequent shell variables automatically
exported; `set +a` stops that automatic behavior. `set +a` does not delete
variables that were already exported.

**docker compose exec** — Runs a command inside an already-running Compose
service container. For the test database, it ran PostgreSQL's `createdb`
command inside the `postgres` container.

**npm script** — A named shell command stored in the `scripts` section of
`package.json` and run with `npm run <name>`. It is similar to a named target in
a Makefile. The backend uses separate scripts for unit and end-to-end tests.

**Test database** — A separate database used by automated tests so development
data cannot be modified. The planned test database for this project is
`sihaty_test`.
