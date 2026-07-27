# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.# Dev 2 — Clinic, Resources & Search — Full Build Guide

> **Your mission:** provide the "catalog" — the clinic, its doctors and machines, their schedules and bookable time slots — and let patients search it.
> **You own:** the clinic organization + staff membership, resources (doctors/machines), slots, schedules, advanced search, and the Option‑2 period-capacity check.
> **Points you earn for the team:** Organization system (Major, 2) · Advanced search with filters/sort/pagination (Minor, 1) = **3 points**. (You also make the framework + ORM majors real by using them well.)
> **You are upstream of booking.** Dev 3 and Dev 4 can't finish until your resources + slots exist. Ship the catalog early.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 1 gives YOU: the ADMIN role check (only admins edit resources)
                    + the logged-in user id (to add staff as clinic members)

   YOU (Dev 2)  →  give Dev 3: the list of resources + their slots (to book)
                →  give Dev 4: resource info (name, avg service time, status) for the queue + ETA
                →  give Dev 3/Dev 4: the "is this period full?" capacity check (Option 2)

   You need FROM Dev 5: design-system components, i18n, and (optional) live updates.
```

**Golden rule:** you only write to *your* tables (`clinics`, `clinic_members`, `resources`, `slots`). Others read them through *your* API.

---

## 1. What you OWN

### Your database tables
`clinics`, `clinic_members`, `resources`, `slots`.

### Your backend endpoints
```
GET  /resources                 (filters + sort + pagination)  ← the "search" module
GET  /resources/:id/slots       (a resource's calendar)
POST /slots/:id/hold            (lock briefly while patient books)
POST /slots/:id/release         (unlock if they cancel)
POST /slots/:id/book            (confirm the slot)
POST /resources  PATCH /resources/:id  DELETE /resources/:id   (admin only)
POST /schedules  PATCH /schedules/:id  DELETE /schedules/:id   (admin only)
POST /clinic/members            (admin adds a staff member = the organization module)
GET  /periods/capacity          (Option 2: is Morning/Afternoon/... still open?)
```

### Your frontend pages
`/admin` (the parts about resources, schedules, and staff), and the **resource + slot/period picker** that lives *inside* Dev 3's booking wizard (you build the picker component; Dev 3 embeds it), and the **search UI** (filters, sort, pagination).

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 1** | `JwtAuthGuard`, `RolesGuard`, `@Roles('admin')` | Use a fake "always admin" guard locally; swap in Dev 1's real guard when ready. |
| **Dev 1** | The current user's id (for `clinic_members`) | Read it from a mocked `GET /users/me` until Dev 1's is live. |
| **Dev 5** | Design-system components + i18n | Build with plain HTML first; restyle later. |
| **Dev 5** | (Optional) real-time gateway if you want live slot updates | Not required for MVP — a page refresh is fine at first. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 `GET /resources` → Dev 3 (booking) and the search module
Query params: `?type=doctor|machine&q=<text>&sort=name|status&page=1&pageSize=10`
```json
{
  "items": [
    { "id": "res-1", "type": "doctor",  "name": "Dr. A", "status": "ONLINE", "avg_service_min": 12 },
    { "id": "res-2", "type": "machine", "name": "X-Ray",  "status": "ONLINE", "avg_service_min": 8 }
  ],
  "total": 5, "page": 1, "pageSize": 10
}
```
**Only `ONLINE` resources should be bookable** — either filter them out or mark them clearly.

### 3.2 `GET /resources/:id/slots?date=2026-07-15` → Dev 3
```json
[
  { "id": "slot-1", "start_at": "2026-07-15T09:00:00Z", "end_at": "2026-07-15T09:12:00Z", "status": "AVAILABLE" },
  { "id": "slot-2", "start_at": "2026-07-15T09:12:00Z", "end_at": "2026-07-15T09:24:00Z", "status": "BOOKED" }
]
```

### 3.3 Slot locking → Dev 3
`POST /slots/:id/hold` → `{ "hold_token": "abc", "expires_at": "..." }` (locks ~2–5 min so two patients can't grab the same slot). `POST /slots/:id/book` confirms. `POST /slots/:id/release` frees it. This solves the classic "two people booked the same time" bug.

### 3.4 `GET /periods/capacity?date=...&period=MORNING` → Dev 3 / Dev 4 (Option 2)
```json
{ "period": "MORNING", "available": true, "remaining_capacity_min": 90 }
```
This is the "aggregate all doctors' free time for that period" calculation. If `available` is false, Dev 3 greys out that period.

### 3.5 Resource info → Dev 4 (queue + ETA)
Dev 4's ETA math is `queue_position × avg_service_min`. So they read `avg_service_min` and `status` from your `GET /resources/:id`. If a machine goes `BROKEN`, Dev 4 pauses its queue — so keep `status` accurate.

---

## 4. Pages — screen by screen

| Page / component | Where | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Admin — Resources | `/admin` | Admin only | list of doctors + machines, add/edit/delete, mark machine BROKEN | `POST/PATCH/DELETE /resources` |
| Admin — Schedules | `/admin` | Admin only | set each resource's working hours → generates slots | `POST/PATCH/DELETE /schedules` |
| Admin — Staff | `/admin` | Admin only | add a user as a clinic member with a staff role | `POST /clinic/members` |
| Search UI | `/search` | Patients | search box + filters (type) + sort + pagination | `GET /resources` |
| Resource/slot picker | inside `/book` | Patients | pick resource → pick slot (Option 1) or period (Option 2) | `GET /resources/:id/slots`, `/periods/capacity`, `/slots/:id/hold` |

---

## 5. API — endpoint by endpoint (key ones)

**`GET /resources`** — the search module. Must support **filtering** (by type/status), **sorting** (by name/status), and **pagination** (page + pageSize). Evaluators will literally test filter + sort + page, so make all three work.

**`POST /resources`** (admin) — create a doctor or machine: `{ type, name, avg_service_min }`. Guarded by `@Roles('admin')` (Dev 1's guard).

**`POST /schedules`** (admin) — define working hours for a resource; your backend then **generates slots** of length `avg_service_min` across those hours.

**`POST /clinic/members`** (admin) — this is the **organization module**: `{ user_id, staff_role: 'doctor'|'receptionist' }`. Adding/removing members = the "create/read/update within an organization" requirement.

**`GET /periods/capacity`** — sum every doctor's remaining free minutes for the chosen date+period; return whether one more patient fits.

---

## 6. Your database tables in detail

```
clinics:        id, name
clinic_members: id, clinic_id→clinics, user_id (from Dev 1), staff_role('doctor'|'receptionist'|'admin')
resources:      id, clinic_id→clinics, type('doctor'|'machine'), name,
                status('ONLINE'|'OFFLINE'|'PAUSED'|'BROKEN'|'MAINTENANCE'), avg_service_min
slots:          id, resource_id→resources, start_at, end_at,
                status('AVAILABLE'|'HELD'|'BOOKED'|'BLOCKED')
```
Note: `clinic_members.user_id` points at Dev 1's users, but you **don't join into their table** — you just store the id and call `GET /users/me`-style endpoints if you need details.

---

## 7. Your build order (personal checklist)

**Week 0:** Prisma models for your 4 tables; publish the `GET /resources` and `/slots` response shapes so Dev 3 can mock them.

**Weeks 1–2 (Identity + Catalog):**
- [ ] Resource CRUD (admin) with Dev 1's `@Roles('admin')` guard.
- [ ] Schedule → slot generation.
- [ ] `GET /resources` with **filters + sort + pagination** (the search minor — done early!).
- [ ] Slot `hold/release/book` locking.
- [ ] **Milestone: a patient can browse doctors/machines and see slots.**

**Weeks 6–7 (Execution + Insights):**
- [ ] Option 2 `GET /periods/capacity` and the "assign best doctor by weighted score" logic after approval.

**Weeks 8–9:** search polish (more filters), i18n on all your text, RTL check on your admin tables.

---

## 8. Beginner tips & gotchas

- **Slot double-booking is the classic bug.** The `hold` lock with an expiry is what prevents it — build it, don't skip it.
- **Generate slots, don't hand-enter them.** A schedule (Mon–Fri 9–17) + `avg_service_min` should auto-create the slots.
- **Keep `status` truthful.** Dev 4's queue and Dev 3's booking both trust it. A BROKEN machine must stop being bookable immediately.
- **Pagination:** return `total` so the frontend can show "page 2 of 5". Missing `total` is a common evaluator complaint.
- **The "organization" module is simpler than it sounds:** one clinic + members with roles satisfies it. Don't build multi-tenant complexity.

---

## 9. Definition of done (your part)
Admin can manage the clinic's doctors, machines, schedules, and staff. Patients can search resources with filters/sort/pagination and see live slot availability. Dev 3 can hold + book a slot, and Dev 4 can read `avg_service_min` + `status` for the queue. When booking and the queue both run purely off your APIs, you're done.