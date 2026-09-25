# Dev 5 — Notifications, Analytics & Platform — Full Build Guide

> **Your mission:** the backbone everyone stands on — the shared real-time gateway, the design system, translations, notifications, the analytics dashboard, and the Docker setup that runs the whole app with one command.
> **You own:** notification system, analytics/insights dashboard, the shared WebSocket gateway, the custom design system, i18n + RTL, and the root docker-compose/build.
> **Points you earn for the team:** Notifications (Minor, 1) · Custom design system (Minor, 1) · i18n (Minor, 1) · RTL (Minor, 1) · Analytics dashboard (Minor, 1) = **5 points** — plus you make the framework, real-time, and single-command-deploy requirements real for everyone.
> **You are cross-cutting.** Everyone needs your Week‑0 skeletons early, and you need everyone's *events* late. Ship skeletons first, polish last.

---

## 0. Where you sit in the team (30-second map)

```
   YOU (Dev 5)  →  give EVERYONE: the app shell, design-system components, i18n, and
                    the shared WebSocket gateway + docker-compose (single-command run)
                →  give Dev 3: MinIO file storage running in docker
                →  give Dev 4: the real-time gateway they broadcast through

   You need FROM everyone: EVENTS to notify on + DATA to analyze
     - Dev 3: booking.created / booking.submitted
     - Dev 4: booking.approved / queue.moved / patient.called
     - Dev 2/3/4: table data for analytics (bookings, queue, resources)
   You need FROM Dev 1: the user id (for per-user notification rooms)
```

**Golden rule:** you own `notifications` + `analytics_daily`. For analytics you **read** other modules' data through their APIs or an agreed read-model — you don't write their tables.

---

## 1. What you OWN

### Your database tables
`notifications`, `analytics_daily`.

### Your backend endpoints + infra
```
GET  /notifications              POST /notifications/:id/read
WS   /stream                     (the shared gateway — notifications + everyone's rooms)
GET  /analytics/summary          GET  /analytics/export
```
Plus: **docker-compose** (frontend, backend, PostgreSQL, MinIO, nginx/HTTPS), the **design-system component library**, and the **i18n + RTL** system.

### Your frontend pages
`/notifications` (notification center), `/admin` (the analytics/insights part), and the shared pieces everyone imports: the **component library** and the **language + LTR/RTL switcher**.

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 3** | events `booking.created`, `booking.submitted` | Agree the event payload shape in Week 0; test with a fake emitter. |
| **Dev 4** | events `booking.approved`, `queue.moved`, `patient.called` | Same — one shared event-contract doc. |
| **Dev 2/3/4** | data for charts (bookings/day, avg wait, doctor load) | Build the dashboard against **seeded fake data** first; wire real data last. |
| **Dev 1** | the user id (for `user:<id>` notification rooms) | Mock a user id. |

> Your dependencies arrive **late** (events exist once others build features). So spend early weeks on the **skeletons everyone needs**, and do notifications/analytics once the events exist.

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 The shared WebSocket gateway (Dev 4 is your #1 customer)
One Socket.IO server, organized by **rooms**:
- `resource:<id>` — a resource's live queue (Dev 4 broadcasts here)
- `user:<id>` — one person's notifications + their chat (Dev 4 + you)

Backend helper other devs call:
```ts
realtime.emitToRoom(`resource:${id}`, 'queue.update', payload);
```
Frontend hook everyone imports:
```ts
const socket = useSocket();
socket.on('queue.update', handler);
```

### 3.2 The notification pattern (everyone "fires and forgets")
Other devs emit an internal event; **you** listen, save a `notification` row, and push it live:
```json
{ "type": "booking.approved", "user_id": "user-uuid", "booking_id": "bk-1", "data": {...} }
```
You cover **create / update / delete** actions across the app — that's the whole notification module.

### 3.3 The design system (everyone builds UI with this)
A small reusable library — **at least 10 components** (Button, Input, Select, Card, Modal, Table, Badge, Tabs, Toast, Avatar…) with a defined color palette, typography, and icons. **Build every component RTL-aware from day one** (use CSS logical properties like `margin-inline-start`, not `margin-left`).

### 3.4 i18n + RTL (everyone wraps their text)
- `react-i18next` set up with `en.json`, `fr.json`, `ar.json`.
- A `useTranslation()` hook + a **language switcher** in the nav.
- Switching to Arabic sets `dir="rtl"` on the document and **mirrors the whole layout**, not just text.
- Contract for teammates: "wrap every visible string in `t('key')` and never hard-code left/right in CSS."

### 3.5 docker-compose (the single-command run — a hard requirement)
`docker compose up` must start **everything**: frontend, backend, PostgreSQL, MinIO, nginx (HTTPS). Provide `.env.example`. This is graded — a project that doesn't run with one command gets rejected.

---

## 4. Pages — screen by screen

| Page | Route | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Notification center | `/notifications` | Everyone | list of notifications, mark read, live new ones | `GET /notifications`, `POST /:id/read`, `WS /stream` |
| Analytics dashboard | `/admin` (insights tab) | Admin | bookings/day, average wait, doctor load — a few charts | `GET /analytics/summary`, `/export` |
| Language switcher | in the nav (everywhere) | Everyone | EN / FR / AR dropdown → flips text + direction | i18n |
| Component library | imported everywhere | (devs) | the reusable UI kit | — |

---

## 5. API — endpoint by endpoint

**`WS /stream`** — the shared gateway. Clients join their `user:<id>` room on connect; Dev 4 joins queue rooms. Handle connect/disconnect/**reconnect**.

**`GET /notifications`** → the user's notifications (newest first). **`POST /notifications/:id/read`** → mark read.

**`GET /analytics/summary`** → aggregated counts, e.g.:
```json
{ "bookings_per_day": [{ "date": "2026-07-14", "count": 12 }],
  "avg_wait_min": 18,
  "doctor_load": [{ "resource_id": "res-1", "name": "Dr. A", "seen_today": 9 }] }
```
Keep it **light** — a couple of charts satisfies the module. Don't build a heavy BI tool.
**`GET /analytics/export`** → CSV/JSON download.

---

## 6. Your database tables in detail

```
notifications:   id, user_id (Dev 1 user), type, payload(json), is_read(bool), created_at
analytics_daily: id, date, metric('bookings'|'avg_wait'|'doctor_load'), key, value
                 (a small aggregate table you fill nightly or on the fly)
```

---

## 7. Your build order (personal checklist)

**Week 0 (you carry the most Week‑0 load — everyone waits on these):**
- [ ] **Monorepo + docker-compose** running frontend + backend + PostgreSQL + MinIO + nginx.
- [ ] **Design-system base** (colors, typography, 3–4 core components) — RTL-aware.
- [ ] **i18n/RTL scaffold** + language switcher.
- [ ] **Shared WebSocket gateway skeleton** + `useSocket()` hook.
- [ ] Publish the **event-contract doc** everyone emits into.

**Weeks 1–2:** finish the core design-system components (get to 10+).

**Weeks 3–5:** the **notification system** — listen to Dev 3/Dev 4 events, save + push live.

**Weeks 6–7:** the **analytics dashboard** (charts from real data).

**Weeks 8–9:** **full i18n + RTL mirroring** across every page (the whole team's strings), Privacy/ToS pages, responsive pass, clean console.

**Week 10:** backups, single-command-deploy final check, defense prep.

---

## 8. Beginner tips & gotchas

- **Your Week‑0 skeletons unblock four people.** If docker-compose, the gateway, and the design system are late, the whole team is late. Prioritize skeletons over polish.
- **Bake RTL in from the start.** Retrofitting right-to-left at the end is painful. Use logical CSS properties everywhere, and test Arabic weekly — don't wait for Week 9.
- **One gateway, many rooms.** Don't let each dev spin up their own WebSocket server. You own the one gateway; they broadcast through it.
- **Notifications = fire-and-forget for teammates.** They emit an event; you do the rest. Keep that boundary clean.
- **Single-command deploy is graded and easy to fail.** Test `docker compose up` on a clean machine before eval. Provide `.env.example`; never commit real secrets (`.env` must be git-ignored).
- **Keep analytics light.** The module only needs a small insights page — a few counts and charts. Don't gold-plate it.

## 9. Definition of done (your part)
`docker compose up` runs the whole app over HTTPS on one command; every dev builds UI from your component library and wraps text in i18n with working Arabic RTL; every create/update/delete fires a notification that shows up live; the admin sees a simple insights dashboard; and Dev 4's real-time features run through your shared gateway. When the other four can't build without your platform pieces and everything runs from one command, you're done.