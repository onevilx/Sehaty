# Sehaty Glossary

This is a living reference for concepts used in Dev 2's code. Each entry gives
a plain definition, a C/C++ comparison when useful, and the main project files
where the concept appears.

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
C++ stub that only returns a fixed string. Appears in
`backend/src/resources/resources.service.ts`.

**Unary `+` conversion** — Writing `+value` asks JavaScript to convert a value
to a number. It is loosely similar to parsing a numeric C string, but an invalid
value becomes `NaN`. It must not be used for Resource IDs because Prisma defines
them as strings. Appears in `backend/src/resources/resources.controller.ts`.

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
for the normal Resource deletion workflow.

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
succeed or all roll back. It is similar to a critical operation that must not
leave partially updated state. It will be used when coordinating Booking
creation with slot confirmation.

**Atomic conditional update** — A database condition check and update performed
as one indivisible operation. It is similar to compare-and-swap in concurrent
C/C++ programming. Appears in `backend/src/slots/slots.service.ts`.

**Race condition** — A bug where the outcome depends on the timing of
simultaneous operations. It is similar to two C++ threads modifying shared state
without correct synchronization. Slot holding must prevent this.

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
