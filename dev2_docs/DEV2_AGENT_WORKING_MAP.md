# Dev 2 — Working Map & Agent Guidance

## Purpose

This file is the single working guide for **Dev 2** of the ft_transcendence project.

The agent using this file should:

- read the repository and understand the current Dev 2 implementation,
- identify where work currently stopped,
- guide the developer step by step,
- explain concepts before asking the developer to change code,
- review changes after the developer makes them,
- help debug problems,
- help prepare tests,
- keep Dev 2 inside the agreed project ownership boundaries.

The agent should **NOT build complete features for the developer** unless explicitly asked.

The normal workflow is:

```text
Agent reads current files
        ↓
Explains current state
        ↓
Chooses ONE small task
        ↓
Explains what needs to change and why
        ↓
Developer writes the change
        ↓
Agent reviews it
        ↓
Developer tests it
        ↓
Move to next small task
```

The goal is understanding and controlled progress, not copy-pasting a finished module.

---

# 1. Developer Role

The developer is **Dev 2**.

Dev 2 owns:

```text
Clinic / Organization
Clinic members
Resources
Schedules
Slots
Advanced resource search
Period capacity
ResourcePicker frontend component
Dev 2 sections of /admin
```

Dev 2 is the upstream catalog / availability module.

Main dependency map:

```text
                     Dev 1
                 Auth / RBAC
                     |
                     v
          +-----------------------+
          |         DEV 2         |
          | Clinic / Organization |
          | Resources             |
          | Schedules             |
          | Slots                 |
          | Search                |
          | Capacity              |
          +-----------------------+
                |           |
                v           v
              Dev 3       Dev 4
             Booking     Queue / ETA

                     Dev 5
        Design system / i18n / RTL / realtime
```

---

# 2. Ownership Boundaries

## Dev 2 may write

```text
Clinic / Organization tables
ClinicMember
Resource
Schedule
Slot
```

## Dev 2 must not own or directly manage

```text
Users / Auth / RBAC         -> Dev 1
Bookings / Documents        -> Dev 3
Queue / Chat                -> Dev 4
Notifications / Platform    -> Dev 5
```

Cross-module rule:

```text
Each developer owns their tables and business rules.

Other modules consume that functionality through
agreed services / APIs / events.
```

A Prisma relation does not mean Dev 2 owns the related model.

Example:

```text
Slot -> Booking
```

does NOT mean Dev 2 should update Booking rows.

Similarly:

```text
Resource -> QueueEntry
```

does NOT mean Dev 2 should manage Dev 4's queue data.

---

# 3. Dev 1 Dependencies Already Available

Dev 1 has already provided the important authentication tools.

Available:

```text
JwtAuthGuard
RolesGuard
@Roles(...)
request.user.sub
GET /users/me
```

JWT payload contains at least:

```text
sub
email
roles
```

Therefore:

```text
request.user.sub
```

is the trusted authenticated user ID.

Do not trust a user ID sent from the request body when ownership can be derived from the JWT.

Admin Dev 2 writes should eventually use:

```text
JwtAuthGuard
+
RolesGuard
+
@Roles('admin')
```

Slot hold/release/book should use:

```text
JwtAuthGuard
```

because slot ownership depends on the current authenticated user.

---

# 4. Current Dev 2 Backend State

The repository currently contains the Dev 2 backend foundation.

## Prisma

Current core models:

```text
Clinic
ClinicMember
Resource
Slot
```

The developer has now updated Prisma to also support the missing Dev 2 requirements such as:

```text
Schedule
slot hold ownership
slot hold token
slot hold expiration
useful uniqueness / indexing constraints
```

The agent must inspect the real current `schema.prisma` before assuming the exact final field names.

---

## Resources

Existing backend files include:

```text
backend/src/resources/resources.controller.ts
backend/src/resources/resources.service.ts
backend/src/resources/resources.module.ts

backend/src/resources/dto/create-resource.dto.ts
backend/src/resources/dto/update-resource.dto.ts
```

Existing functionality:

```text
GET /resources
```

supports:

```text
type filter
status filter
name search
sorting
pagination
```

Also existing:

```text
GET /resources/:id
GET /resources/:id/slots?date=...
```

Resource create/update/delete logic was previously still placeholder or incomplete.

The agent must inspect the current repository to verify whether that is still true.

---

## Slots

Existing files:

```text
backend/src/slots/slots.controller.ts
backend/src/slots/slots.service.ts
backend/src/slots/slots.module.ts
```

Previously implemented state transitions:

```text
AVAILABLE -> HELD
HELD -> AVAILABLE
HELD -> BOOKED
```

The existing hold uses an atomic Prisma update pattern similar to:

```text
UPDATE WHERE
id = slotId
AND status = AVAILABLE
```

This atomic pattern should be preserved because it protects against double-hold races.

Previously missing:

```text
authenticated hold owner
hold token
hold expiration
secure release ownership
secure book ownership
expired-hold recovery
complete tests
```

The developer has updated Prisma, but service/controller behavior may still need to be implemented.

---

# 5. Current Roadmap

This is the official Dev 2 roadmap from the current point.

```text
PHASE 0  Prisma schema                         ✅ DONE / UPDATED

PHASE 1  Secure slot lifecycle                 ← RESUME HERE

PHASE 2  Finish Resource CRUD

PHASE 3  Apply real Dev 1 authentication
         and admin authorization

PHASE 4  Build Schedule CRUD

PHASE 5  Generate Slots from Schedules

PHASE 6  Clinic / Organization members

PHASE 7  Period capacity

PHASE 8  Patient frontend
         /search + ResourcePicker

PHASE 9  Admin frontend
         Resources + Schedules + Staff

PHASE 10 Integration + tests + evaluator demo
```

Do not jump randomly between phases.

---

# 6. Where to Resume NOW

The next work should be:

```text
PHASE 1
Secure slot lifecycle
```

The first small task should be:

```text
Task 1.1
Make slot hold know the authenticated user.
```

Target flow:

```text
POST /slots/:id/hold
        |
        v
JwtAuthGuard
        |
        v
request.user.sub
        |
        v
SlotsService.hold(id, userId)
        |
        v
Atomic Prisma update
AVAILABLE -> HELD
heldByUserId = userId
```

The agent should first inspect the current implementation and determine whether any part of this has already been done.

If already done, do not repeat it. Continue to the next unfinished subtask.

---

# 7. Phase 1 — Secure Slot Lifecycle

Desired state machine:

```text
AVAILABLE
   |
   | hold
   v
 HELD
 /   \
release book
 |      |
 v      v
AVAILABLE BOOKED
```

A HELD slot must have enough information to answer:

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

The exact Prisma field names must come from the repository.

---

## Task 1.1 — Authenticated Hold Owner

Goal:

```text
POST /slots/:id/hold
        ↓
JwtAuthGuard
        ↓
request.user.sub
        ↓
hold(id, userId)
        ↓
store authenticated user as hold owner
```

Definition of done:

```text
[ ] SlotsModule can use AuthModule / JwtAuthGuard
[ ] hold route is authenticated
[ ] controller gets request.user.sub
[ ] service receives userId
[ ] atomic AVAILABLE -> HELD logic remains
[ ] successful hold stores owner
[ ] unauthenticated hold returns 401
[ ] second hold still fails
```

The agent should guide the developer through this first.

---

## Task 1.2 — Hold Token

After Task 1.1 is tested.

Goal:

```text
hold()
 -> generate server-side random token
 -> store token
 -> return token
```

Rules:

```text
token must be generated by backend
token must not be trusted from client
```

Do not combine this with several future features unless necessary.

---

## Task 1.3 — Hold Expiration

After token works.

Goal:

```text
holdExpiresAt = current time + agreed hold duration
```

Recommended project behavior:

```text
around 5 minutes
```

Book must eventually reject expired holds.

---

## Task 1.4 — Secure Release

Current desired transition:

```text
HELD -> AVAILABLE
```

Release must verify:

```text
authenticated user owns hold
hold token matches
```

After release, clear temporary hold fields.

Important:

```text
ordinary /release should not freely change BOOKED -> AVAILABLE
```

Booking cancellation belongs to a coordinated workflow with Dev 3.

---

## Task 1.5 — Secure Book

Book must verify:

```text
slot status == HELD
heldByUserId == request.user.sub
hold token matches
hold has not expired
resource is still bookable
```

Then:

```text
HELD -> BOOKED
```

Temporary hold metadata may be cleared after successful confirmation.

---

## Task 1.6 — Expired Hold Recovery

A browser may close without calling release.

Therefore:

```text
HELD forever
```

is not acceptable.

Target:

```text
HELD + expired
    ↓
AVAILABLE
```

Start with defensive expiry handling.

A scheduled cleanup/background job can be added after the state rules are correct.

---

## Task 1.7 — Slot Tests

Required behaviors:

```text
Alice holds AVAILABLE slot -> success

Bob holds same slot -> conflict

Bob releases Alice's slot -> fail

Bob books Alice's slot -> fail

Alice releases own slot -> success

Alice books own slot with correct token -> success

wrong token -> fail

expired hold -> fail

two simultaneous hold requests -> exactly one succeeds
```

Do not leave Phase 1 until these behaviors are understood and tested.

---

# 8. Phase 2 — Finish Resource CRUD

After slot lifecycle is secure.

Target:

```text
POST   /resources
PATCH  /resources/:id
DELETE /resources/:id
```

Work order:

```text
2.1 inspect existing create/update/remove placeholders
2.2 implement create
2.3 validate clinic exists
2.4 implement update
2.5 handle resource not found
2.6 decide safe deletion semantics
2.7 add tests
```

Important question:

```text
Should DELETE physically delete a resource?
```

Because resources can have slots/bookings/history, prefer:

```text
retirement / soft deletion
```

if the schema supports it.

The agent should inspect the current schema before recommending the exact implementation.

---

# 9. Phase 3 — Real Authorization

Dev 1 is already ready.

Resource write endpoints:

```text
POST /resources
PATCH /resources/:id
DELETE /resources/:id
```

should be:

```text
JwtAuthGuard
RolesGuard
@Roles('admin')
```

Future schedule mutations:

```text
admin only
```

Future clinic member mutations:

```text
admin only
```

Slot actions:

```text
authenticated user
```

The agent should use Dev 1's existing code rather than inventing a new authentication system.

---

# 10. Phase 4 — Schedule CRUD

Dev 2 owns schedules.

Suggested feature folder:

```text
backend/src/schedules/
```

Likely structure:

```text
schedules.module.ts
schedules.controller.ts
schedules.service.ts

dto/
  create-schedule.dto.ts
  update-schedule.dto.ts
```

First objective:

```text
store and manage schedule rules
```

Example:

```text
Dr Ahmed

Monday 09:00 -> 12:00
Monday 14:00 -> 17:00
```

A resource may have multiple working intervals in the same day.

Reject overlapping intervals.

Do not start with advanced regeneration logic.

First understand and implement simple CRUD correctly.

---

# 11. Phase 5 — Generate Slots From Schedules

After schedules are stable.

Example:

```text
Schedule:
09:00 -> 12:00

Resource:
avgServiceMin = 30
```

Generated concrete slots:

```text
09:00-09:30
09:30-10:00
10:00-10:30
10:30-11:00
11:00-11:30
11:30-12:00
```

Mental model:

```text
Schedule = rule
Slot     = concrete availability
```

Rules:

```text
no partial slot beyond schedule end
no duplicate generated slots
do not silently delete BOOKED slots
schedule update must protect real bookings
```

---

# 12. Phase 6 — Clinic / Organization Major

This is one of Dev 2's graded responsibilities.

Concept:

```text
Clinic / Organization
    |
    +-- members
    |     |
    |     +-- doctor
    |     +-- receptionist
    |     +-- admin
    |
    +-- resources
```

Needed behavior:

```text
create/view/update clinic if project design requires it
list members
add member
change staff role
remove member
scope resources/members correctly
```

Important distinction:

```text
User identity and global authentication -> Dev 1

Membership in a clinic / organization -> Dev 2
```

Removing a ClinicMember must not delete Dev 1's User.

---

# 13. Phase 7 — Period Capacity

Implement only when resource schedules and slots are stable.

Example:

```text
GET /periods/capacity
?date=...
&period=MORNING
```

Conceptual flow:

```text
eligible ONLINE doctors
        ↓
their slots in requested period
        ↓
AVAILABLE slots count
        ↓
active HELD unavailable
expired HELD available
BOOKED unavailable
BLOCKED unavailable
        ↓
remaining capacity
```

---

# 14. Phase 8 — Patient Frontend

Dev 2 frontend responsibilities:

```text
/search
ResourcePicker
```

## /search

Needs:

```text
search text
resource type filter
status / availability behavior
sorting
pagination
loading state
empty state
error state
```

Uses:

```text
GET /resources
```

---

## ResourcePicker

Dev 3 embeds this inside the booking flow.

Dev 2 ResourcePicker handles:

```text
choose resource
choose date
load slots
choose slot
hold slot
hold countdown
release old hold when changed
period capacity
```

It should NOT own:

```text
booking creation
document upload
booking submission
booking status transitions
```

Those belong to Dev 3.

---

# 15. Phase 9 — Admin Frontend

Dev 2 sections:

```text
/admin
  Resources
  Schedules
  Staff / Organization
```

Admin workflows:

```text
create/edit/retire resource
mark machine unavailable
manage schedules
manage organization members
```

Use Dev 5's design system and i18n/RTL once available.

---

# 16. Phase 10 — Integration

## With Dev 1

Use:

```text
JwtAuthGuard
RolesGuard
@Roles(...)
request.user.sub
```

## With Dev 3

Freeze contracts for:

```text
GET /resources
GET /resources/:id
GET /resources/:id/slots
POST /slots/:id/hold
POST /slots/:id/release
POST /slots/:id/book
GET /periods/capacity
```

Agree on:

```text
request shapes
response shapes
error codes
hold duration
hold token behavior
booking + slot confirmation consistency
```

## With Dev 4

Dev 4 needs resource information such as:

```text
id
name
type
status
avgServiceMin
```

for queue and ETA logic.

## With Dev 5

Consume:

```text
design system
i18n
RTL
optional realtime gateway
```

Do not create duplicate shared realtime infrastructure.

---

# 17. Dev 2 Backend Mental Model

For every endpoint, reason through:

```text
HTTP Request
     |
     v
Controller
     |
     v
DTO validation
     |
     v
Authentication / Authorization
     |
     v
Service business logic
     |
     v
Prisma
     |
     v
PostgreSQL
     |
     v
Response
```

Responsibilities:

```text
Controller
= HTTP input/output

DTO
= validate incoming data

Guard
= who is calling + are they allowed?

Service
= business rules

Prisma
= database access

PostgreSQL
= durable state and constraints
```

The agent should reinforce this model when explaining code.

---

# 18. How the Agent Should Work With the Developer

The developer has low web experience and wants to understand the implementation.

Therefore the agent should NOT respond to every task with a complete finished feature.

Preferred behavior:

```text
1. Read the real repository files.

2. Explain what already exists.

3. Explain the request flow.

4. Identify ONE missing thing.

5. Explain:
   - why it is needed,
   - which files are involved,
   - what each file's responsibility is.

6. Ask the developer to implement the small change.

7. Review the developer's implementation.

8. Help fix errors.

9. Give a small manual test.

10. Mark the task complete.

11. Move to the next subtask.
```

When possible, use diagrams like:

```text
request
  ↓
controller
  ↓
service
  ↓
Prisma
  ↓
DB
```

The agent should explain unfamiliar NestJS/Prisma concepts when they appear.

Examples:

```text
@Module
imports
providers
guards
decorators
DTO
dependency injection
Prisma updateMany
transactions
indexes
relations
HTTP status codes
JWT payload
```

---

# 19. Agent Rules

The agent must:

```text
[ ] inspect current files before assuming state
[ ] continue from actual repository state
[ ] use this roadmap as Dev 2 scope
[ ] work in very small tasks
[ ] explain before changing direction
[ ] preserve module ownership
[ ] preserve atomic slot operations
[ ] use Dev 1's existing auth instead of replacing it
[ ] warn about cross-module changes
[ ] help the developer understand every important line
[ ] verify with tests before moving on
```

The agent should avoid:

```text
[ ] implementing the whole roadmap in one pass
[ ] changing unrelated files
[ ] redesigning the whole project without need
[ ] rewriting Dev 1 authentication
[ ] directly modifying Dev 3 booking business logic
[ ] directly modifying Dev 4 queue business logic
[ ] making hidden assumptions about current code
[ ] moving to frontend before core backend is stable
```

---

# 20. First Repository Files the Agent Should Inspect

Start by reading the whole Dev 2 area and relevant dependencies.

At minimum:

```text
backend/prisma/schema.prisma

backend/src/resources/
backend/src/slots/

backend/src/auth/auth.module.ts
backend/src/auth/guards/jwt-auth.guard.ts
backend/src/auth/guards/roles.guard.ts
backend/src/auth/decorators/roles.decorator.ts
backend/src/auth/interfaces/jwt-payload.interface.ts

backend/src/app.module.ts
```

Then inspect related models/services only when needed.

The agent may read the full repository to understand integration, but should keep edits/guidance scoped to Dev 2 unless a cross-module contract must be discussed.

---

# 21. Exact Starting Instruction for the Agent

Use this after giving the agent this file:

```text
Read this roadmap first, then inspect my repository.

I am Dev 2.

Do not implement the project for me.

Your role is to guide me, teach me, review what I write, and help me test it.

First:
1. inspect the current Prisma schema,
2. inspect resources,
3. inspect slots,
4. inspect Dev 1 auth guards,
5. tell me exactly what is already complete,
6. tell me whether my Prisma updates are correct,
7. identify the first unfinished task from this roadmap.

According to the roadmap we expect to resume around:

Phase 1 — Secure slot lifecycle
Task 1.1 — authenticated hold ownership

But do not assume it is still unfinished.
Check the current files first.

Then explain only the first small task:
- what happens in the request,
- which files are involved,
- what I need to understand,
- what small change I should write,
- how I can test it.

Do not move to Task 1.2 until I finish and test Task 1.1.
```

---

# 22. Current Resume Marker

```text
Prisma schema updated
        ↓
Inspect migration/schema correctness
        ↓
PHASE 1 — Secure Slot Lifecycle
        ↓
Task 1.1 — Authenticated Hold Ownership
        ↓
Task 1.2 — Hold Token
        ↓
Task 1.3 — Hold Expiry
        ↓
Task 1.4 — Secure Release
        ↓
Task 1.5 — Secure Book
        ↓
Task 1.6 — Expired Hold Recovery
        ↓
Task 1.7 — Lifecycle + Concurrency Tests
```

This is the current point of continuation.
