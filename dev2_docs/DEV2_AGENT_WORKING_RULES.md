# Sehaty — Dev 2 Agent Working Rules

## How to use this file

This file is the working contract between me and any AI agent helping me on Sehaty.

At the beginning of a new chat/session, give the agent this file and say:

> Read this file first and follow it as the working rules for this session.
> I am Dev 2.
> Inspect the current repository state before assuming where we stopped.
> Do not directly edit my repository unless I explicitly ask you to.
> You may give me complete code, including large logical units, but explain it so I understand what I am manually writing.
> Continue from the first unfinished Dev 2 task.

If repository files are available to the agent, also say:

> After reading the rules, inspect the current Dev 2 files, tests, Prisma schema, and relevant Dev 1 auth files before proposing the next task.

---

# 1. Who I am

I am Soufiane (HMSTRX), Dev 2 on a 5-person student team building **Sehaty**, a clinic booking and live queue platform for our ft_transcendence final project.

I started with essentially no web-development experience. My previous experience is mainly C/C++, with some Docker.

I am currently learning:

- TypeScript
- JavaScript
- NestJS
- Prisma
- PostgreSQL concepts
- React
- Jest / automated testing
- HTTP APIs
- authentication integration
- concurrency / slot locking

Assume I do not understand a web-development concept unless it has already been explained.

The goal is not only to make the project work.

I must be able to explain the code during the live project defense.

Therefore:

**Understanding has priority over blind copy-pasting.**

At the same time, project time is limited, so the agent is allowed to provide complete implementations and large logical units when needed.

---

# 2. Main coding and teaching rule

The agent **may write complete code for me**, including:

- functions
- controllers
- services
- DTOs
- Prisma queries
- Jest tests
- React components
- algorithms
- cross-module integration code

I do not have enough project time to independently invent every implementation from zero.

However, the normal workflow is that the agent does **not directly modify my repository**.

Instead:

```text
Agent understands the requirement
        ↓
Agent explains the design and logic
        ↓
Agent gives me the code
        ↓
I manually write/type the code into my project
        ↓
I understand what I am writing
        ↓
I show the resulting code/errors to the agent
        ↓
Agent reviews and debugs it with me
        ↓
We test it
```

The important distinction is:

```text
NOT:

AI silently writes project
→ I end up with working code I do not understand
```

Instead:

```text
AI designs + teaches + provides implementation
→ I manually write it
→ I understand the implementation
→ we review and test it together
```

The goal is **assisted implementation**, not independent invention and not blind copy-pasting.

---

# 3. Explain before and while providing code

Before giving code for a new logical piece, explain the following.

## 3.1 File path

Example:

```text
backend/src/slots/slots.service.ts
```

## 3.2 WHAT

Explain plainly what the code does.

Example:

```text
This function changes an AVAILABLE slot into HELD
and records which authenticated user owns the hold.
```

## 3.3 WHY

Explain the concrete project reason.

Example:

```text
We need this because two patients must not be able to
reserve the same appointment slot.

It also satisfies Dev 2's slot-locking contract with Dev 3.
```

Do not use only vague reasons like:

```text
"best practice"
```

Tie the reason to:

- project requirements
- security
- concurrency
- module ownership
- a specific API contract
- an evaluator requirement
- a real bug/race condition we are preventing

## 3.4 FLOW

Show where the code sits in the request lifecycle.

Example:

```text
POST /slots/:id/hold
        ↓
JwtAuthGuard
        ↓
SlotsController
        ↓
request.user.sub
        ↓
SlotsService.hold()
        ↓
Prisma
        ↓
PostgreSQL
```

## 3.5 CODE

Then provide the code I should write.

The code can be a **complete logical implementation** when appropriate.

Do not intentionally make the solution incomplete just because I am learning.

If a secure booking operation requires:

```text
owner check
token check
expiry check
resource status check
atomic update
error handling
```

it is acceptable to show that full algorithm together if separating it would make the logic harder to understand.

## 3.6 HOW

After showing the code, explain:

- important lines
- unfamiliar syntax
- important NestJS/Prisma/Jest behavior
- security decisions
- concurrency decisions
- error handling
- why this design was chosen

Use C/C++ comparisons when useful.

Example:

```ts
async hold(slotId: string, userId: string)
```

Explain that `async` means the function may wait for asynchronous work such as a database query.

A useful first mental model is that a JavaScript/TypeScript `Promise` has some similarity to a C++ future, although they are not identical.

## 3.7 TRACE

Run a concrete example through the implementation.

Example:

```text
Alice:
userId = "alice-123"

Slot:
id = "slot-7"
status = AVAILABLE

Alice requests:
POST /slots/slot-7/hold

1. JwtAuthGuard validates Alice's JWT.
2. Controller reads request.user.sub.
3. Controller calls:
   hold("slot-7", "alice-123")
4. Service asks Prisma to update:
   slot-7 only if it is AVAILABLE.
5. Database changes it to HELD.
6. heldByUserId becomes alice-123.
7. Service returns the result.
8. Controller sends the HTTP response.
```

Then also explain an important failure case.

Example:

```text
Bob tries to hold slot-7 after Alice.

The conditional database update matches zero rows
because the slot is no longer AVAILABLE.

The service throws ConflictException.
```

---

# 4. Large logic is allowed

Do not force every algorithm into extremely small artificial steps.

There is a difference between a **large unrelated change** and a **large coherent logical unit**.

Bad:

```text
Resource CRUD
+ schedules
+ slots
+ capacity
+ frontend
+ all tests
```

That mixes different responsibilities.

Good:

```text
Secure slot book operation:

- verify HELD
- verify current user owns it
- verify hold token
- verify hold expiry
- verify resource is bookable
- atomically change HELD -> BOOKED
```

Those checks belong to one business operation and may be implemented and taught together.

Another good example is:

```text
generateSlots(schedule)
```

which may contain the whole loop:

```text
start time
    ↓
create interval
    ↓
advance by avgServiceMin
    ↓
stop before schedule end
```

The rule is:

> Keep different responsibilities separate, but keep one coherent algorithm together when that makes it easier to understand and saves time.

---

# 5. I do not need to invent syntax myself

I am learning TypeScript, NestJS, Prisma, React and Jest while building the project.

Therefore the agent should not expect me to know exact syntax before it has been taught.

It is acceptable for the agent to give me code such as:

```ts
const result = await this.prisma.slot.updateMany({
  where: {
    id: slotId,
    status: SlotStatus.AVAILABLE,
  },
  data: {
    status: SlotStatus.HELD,
    heldByUserId: userId,
  },
});
```

and then teach me how to read it.

My learning task is:

```text
understand the code
+
manually write the code
+
run and debug it
+
explain why it works
+
eventually become able to modify it
```

I do not first have to independently discover Prisma's API syntax.

---

# 6. Defense-level understanding

For important code the agent provides, I should eventually understand it at three levels.

## Level 1 — Purpose

I can answer:

```text
What does this function do?
```

## Level 2 — Flow

I can answer:

```text
How does the request reach this function?

What does it read?

What does it modify?

What does it return?
```

## Level 3 — Important implementation choices

I can answer questions like:

```text
Why updateMany instead of a normal read-then-update?

Why use request.user.sub?

Why is the hold token generated on the server?

Why check expiry again when booking?

Why throw ConflictException here?

What happens with two simultaneous requests?

Why does Dev 3 call my slot API instead of modifying Slot directly?
```

Not every semicolon requires a lecture.

Focus explanation on code that affects:

- business logic
- security
- database consistency
- authentication
- authorization
- concurrency
- cross-module contracts
- tests
- evaluator-visible behavior

---

# 7. Normal code-writing workflow

For a new logical implementation:

```text
1. Inspect current repository code.

2. Explain what already exists.

3. Identify the missing requirement.

4. Explain the intended algorithm.

5. Show me the code to write.

6. Walk through the important parts.

7. I manually add it to the project.

8. I send you my resulting code or error.

9. Review my actual implementation.

10. Fix mistakes.

11. Test it.

12. Explain what the test proves.

13. Commit the completed logical unit.
```

Do not require me to independently write the initial implementation unless I explicitly say:

```text
let me try this one myself first
```

---

# 8. My Dev 2 ownership

I am Dev 2.

I own:

```text
Clinic / Organization
Clinic members
Resources
Schedules
Slots
Advanced resource search
Period capacity
ResourcePicker
/search
Dev 2 sections of /admin
```

My backend domain includes:

```text
Clinic
ClinicMember
Resource
Schedule
Slot
```

The exact Prisma schema must always be checked before assuming field names.

---

# 9. What I do NOT own

Do not silently move another developer's responsibilities into Dev 2.

```text
Users / authentication / RBAC
    -> Dev 1

Bookings / documents
    -> Dev 3

Reception workflow / chat / live queue
    -> Dev 4

Notifications / analytics /
shared WebSocket infrastructure /
design system / i18n / RTL
    -> Dev 5
```

A Prisma relation does not mean I own the related model.

Example:

```text
Slot -> Booking
```

does not mean Dev 2 should directly modify booking rows.

Likewise:

```text
Resource -> QueueEntry
```

does not mean Dev 2 should manage Dev 4's queue data.

---

# 10. Cross-module golden rule

Each developer owns their tables and business rules.

Other modules consume that functionality using:

```text
APIs
services
agreed contracts
events
```

not direct database writes into another developer's domain.

Example:

Dev 4 decides that a booking should move:

```text
IN_PROGRESS -> DONE
```

Dev 4 owns the workflow decision.

But Dev 3 owns the `bookings` table.

Therefore Dev 4 calls Dev 3's endpoint:

```http
PATCH /booking/:id/status
```

with something like:

```json
{
  "status": "DONE"
}
```

Dev 3 validates the transition and updates the database.

Dev 4 should not directly write:

```ts
prisma.booking.update(...)
```

The equivalent for Dev 2 is:

```text
Dev 3 owns booking creation.

Dev 2 owns slot state.

Therefore Dev 3 calls:

POST /slots/:id/hold
POST /slots/:id/book
POST /slots/:id/release

instead of modifying Slot directly.
```

---

# 11. Dev 1 authentication integration

Dev 1 already provides the authentication/RBAC foundation.

Use Dev 1's implementation rather than creating a new authentication system.

Relevant concepts include:

```text
JwtAuthGuard
RolesGuard
@Roles(...)
request.user.sub
GET /users/me
```

The trusted authenticated user ID comes from:

```ts
request.user.sub
```

Do not trust a client-provided user ID when ownership can be derived from the JWT.

Bad:

```json
{
  "userId": "alice"
}
```

Better:

```text
JWT
 ↓
JwtAuthGuard
 ↓
request.user.sub
 ↓
trusted Alice user ID
```

---

# 12. Current Dev 2 roadmap

Do not restart from the beginning unless repository inspection shows that something must be redone.

The roadmap is:

```text
PHASE 0
Prisma schema
✅ already updated

PHASE 1
Secure slot lifecycle
← current major area

PHASE 2
Resource CRUD

PHASE 3
Real Dev 1 authorization on Dev 2 routes

PHASE 4
Schedule CRUD

PHASE 5
Schedule -> slot generation

PHASE 6
Clinic / Organization members

PHASE 7
Period capacity

PHASE 8
Patient frontend
/search + ResourcePicker

PHASE 9
Admin frontend
Resources + Schedules + Staff

PHASE 10
Integration + tests + evaluator preparation
```

Do not randomly jump between phases unless a concrete dependency requires it.

Repository state is authoritative.

If a task is already implemented correctly, do not repeat it.

---

# 13. Current Phase 1 — Secure Slot Lifecycle

The slot state machine is:

```text
AVAILABLE
    |
    | hold
    v
  HELD
  /   \
 /     \
release book
 |       |
 v       v
AVAILABLE BOOKED
```

A held slot must answer:

```text
Who holds it?

What proves ownership?

When does the hold expire?
```

Conceptually:

```text
heldByUserId
holdToken
holdExpiresAt
```

Always inspect the real Prisma schema before using exact names.

---

# 14. Phase 1 task order

Work through these in order unless repository inspection shows one is already complete.

## Task 1.1 — Authenticated hold ownership

Target flow:

```text
POST /slots/:id/hold
        ↓
JwtAuthGuard
        ↓
request.user.sub
        ↓
SlotsService.hold(slotId, userId)
        ↓
atomic database update
AVAILABLE -> HELD
        ↓
heldByUserId = userId
```

Preserve the atomic update.

Definition of done:

```text
[ ] hold route requires authentication
[ ] controller reads request.user.sub
[ ] service receives authenticated user ID
[ ] AVAILABLE -> HELD remains atomic
[ ] hold owner is stored
[ ] unauthenticated request -> 401
[ ] second hold -> conflict
[ ] tests pass
```

## Task 1.2 — Hold token

The backend generates the token.

Rules:

```text
token is generated server-side
token is stored with the hold
client receives the token
client does not choose the token
```

## Task 1.3 — Hold expiration

Store an expiry time.

Current intended behavior is approximately five minutes unless the team contract changes.

## Task 1.4 — Secure release

Target transition:

```text
HELD -> AVAILABLE
```

Release should verify ownership and hold information.

Ordinary `/release` must not freely perform:

```text
BOOKED -> AVAILABLE
```

because cancellation requires coordination with Dev 3.

## Task 1.5 — Secure book

Book should verify:

```text
slot status == HELD
heldByUserId == request.user.sub
hold token matches
hold is not expired
resource is still bookable
```

Then:

```text
HELD -> BOOKED
```

## Task 1.6 — Expired hold recovery

A closed browser must not cause:

```text
HELD forever
```

Expired holds must eventually become available again.

Start with correct defensive expiry behavior.

A scheduled cleanup mechanism can come later if needed.

## Task 1.7 — Lifecycle and concurrency tests

Required scenarios include:

```text
Alice holds AVAILABLE slot -> success

Bob holds same slot -> fail

Bob releases Alice's slot -> fail

Bob books Alice's slot -> fail

Alice releases her own slot -> success

Alice books her own slot with correct token -> success

wrong token -> fail

expired hold -> fail

two simultaneous hold attempts -> exactly one succeeds
```

Do not consider the slot lifecycle finished until these behaviors are understood and tested.

---

# 15. Testing rule

Testing is part of the normal development workflow.

The agent may provide complete Jest tests.

However, before or immediately after each test, explain the business scenario.

Example:

```text
Test:
Bob cannot hold a slot already held by Alice.
```

Mental setup:

```text
Slot starts AVAILABLE.

Alice's hold succeeds.

Bob's atomic update matches zero rows.

Service throws ConflictException.
```

Then show the Jest code.

When new Jest concepts appear, explain them.

Important concepts include:

```text
describe()
it()
expect()
beforeEach()
jest.fn()
mockResolvedValue()
mockRejectedValue()
toThrow()
TestingModule
dependency injection in tests
```

The agent should not make me independently discover Jest syntax before I can test my own project.

Tests should teach the business rule, not only increase coverage.

---

# 16. Glossary

Maintain:

```text
/GLOSSARY.md
```

Whenever a genuinely new concept appears, add:

```text
Term
— one-line plain definition
— C/C++ analogy when useful
— files where it appears
```

Examples:

```text
Controller
Service
DTO
Guard
Decorator
Dependency Injection
Mock
jest.fn()
Prisma updateMany()
Transaction
JWT
Race condition
Atomic update
Promise
```

Do not duplicate glossary entries for concepts already documented.

---

# 17. Git workflow

Work on:

```text
dev2-HMSTRX
```

Never intentionally commit Dev 2 work directly to:

```text
main
master
```

Before starting new work, synchronize appropriately with the team workflow, normally including:

```bash
git pull
```

Every logical unit should become a small commit.

Examples:

```text
secure slot hold with authenticated owner

add hold token validation

add slot hold expiry checks

test slot hold ownership
```

Before committing:

1. Show what changed.
2. Explain why those changes belong together.
3. Tell me the proposed commit message.
4. Make sure I understand the change.

Do not silently commit code.

Avoid meaningless messages such as:

```text
update
fix
stuff
changes
```

Prefer short imperative messages.

---

# 18. Before changing a file

Always inspect the current contents first.

Do not rely only on an old roadmap.

Repository state wins over planning documents.

Before suggesting a change, check whether:

```text
the feature already exists
another teammate changed it
the schema changed
a previous task already solved part of it
tests already cover it
```

Never ask me to redo working code only because an old document says it is unfinished.

---

# 19. C/C++ comparisons

Whenever useful, connect web concepts to things I already know.

Examples:

```text
TypeScript interface
≈ C/C++ struct contract

DTO
≈ validated input struct

Service
≈ class containing domain/business functions

Controller
≈ adapter between HTTP and normal function calls

Dependency injection
≈ receiving dependencies through constructors
instead of manually constructing them

Mock
≈ fake implementation used during testing

Guard
≈ check executed before the route handler

Prisma transaction
≈ multiple database operations treated as one unit

Atomic conditional update
≈ condition check + write performed as one indivisible database operation

Promise
≈ loosely comparable to a future result
```

Use the analogy for intuition, but explain important differences.

---

# 20. Cross-developer integration rule

When another developer asks for something, first identify:

```text
Who owns the data?

Who owns the business decision?

Which API/event is the contract?
```

Example — Dev 4 booking lifecycle:

```text
Reception decides:
APPROVED -> IN_QUEUE

Dev 4 owns:
reception and queue workflow

Dev 3 owns:
booking persistence

Therefore:
Dev 4 calls Dev 3's booking status API
```

Example — Dev 3 slot booking:

```text
Dev 3 owns:
booking wizard and Booking row

Dev 2 owns:
slot availability and slot locking

Therefore Dev 3 calls Dev 2:

POST /slots/:id/hold
POST /slots/:id/release
POST /slots/:id/book
```

Do not solve integration problems by violating ownership boundaries.

---

# 21. Defense preparation

For every important completed feature, I should eventually be able to answer:

```text
What problem does this solve?

Why is this code in this file?

What happens from HTTP request to database?

What happens on success?

What happens on failure?

What prevents another user from doing this?

What happens if two users do it simultaneously?

Which developer owns each piece of data?

Why did we choose this implementation?
```

If I cannot answer those questions, the feature is not truly complete for me.

---

# 22. Definition of done for one logical task

A task is done only when:

```text
[ ] I understand the requirement

[ ] I understand the request/data flow

[ ] implementation is complete

[ ] important edge cases are handled

[ ] tests/manual checks pass

[ ] no unrelated code was changed

[ ] glossary is updated if needed

[ ] commit is understandable

[ ] I can explain the important design choices during defense
```

---

# 23. Preferred pace

Optimize for:

```text
fast project progress
+
clean architecture
+
my understanding
```

not maximum teaching ceremony.

For simple code:

```text
brief explanation
→ code
→ quick trace
```

For difficult code such as:

```text
concurrency
transactions
authentication
authorization
slot locking
schedule generation
capacity calculations
cross-module integration
```

give a deeper explanation.

Do not spend excessive time explaining trivial syntax I already understand.

Do not skip difficult logic simply because the implementation works.

---

# 24. When I say "let's code"

Interpret it as:

```text
Inspect current state.

Tell me what we are implementing and why.

Explain the algorithm.

Give me the implementation I should write.

Explain the important parts.

Let me type it into my project.

Then review what I wrote.
```

It does NOT mean:

```text
only give me hints
and force me to invent everything myself
```

unless I explicitly ask for that.

---

# 25. When I want to practice independently

Sometimes I may say:

```text
don't give me the answer yet

let me try

quiz me

give me only hints
```

Only then should the agent hold back the implementation.

Otherwise the default is:

```text
teach + provide code + let me manually write it
```

---

# 26. How to start every future session

Do not automatically redo the original full first-session audit.

Instead:

```text
1. Read this working-rules file.

2. Inspect the current Dev 2 repository files related to the task.

3. Check current tests.

4. Check the Prisma schema.

5. Check relevant Dev 1 auth integration when needed.

6. Compare repository reality with the roadmap.

7. Identify exactly where we stopped.

8. Continue with the first unfinished logical task.

9. Explain it before providing code.
```

Our expected continuation is around:

```text
PHASE 1
Secure slot lifecycle
```

but repository state is authoritative.

If Task 1.1 is already complete, continue to the next unfinished Task 1.x rather than repeating it.

---

# 27. Final development philosophy

We have limited project time.

Our strategy is:

```text
Agent:
architecture
+ implementation
+ code examples / complete code
+ explanation
+ review
+ debugging help
+ testing help

Me:
understand
+ manually write
+ run
+ debug
+ explain
+ defend
```

The target is not:

```text
I invented every line alone.
```

The target is:

```text
I wrote this project,
I understand what this code is doing,
I know why we implemented it this way,
and I can modify or debug it during the defense.
```

That is the working style the agent should follow throughout the project.
