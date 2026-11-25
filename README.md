# 🏥 ft_transcendence — Clinic Booking System

A unified monolithic web application for clinic appointment booking, queue management, real-time chat, and analytics.

> Built with **NestJS** (Backend) + **React / Vite** (Frontend) + **PostgreSQL** + **Docker Compose**

---

## 📋 Table of Contents

- [Prerequisites](#prerequisites)
- [Quick Start (All Platforms)](#quick-start-all-platforms)
- [Project Structure](#project-structure)
- [Developer Roles & Ownership](#developer-roles--ownership)
- [How to Work on Your Module](#how-to-work-on-your-module)
- [Available Endpoints](#available-endpoints)
- [Database (Prisma)](#database-prisma)
- [Adding Dependencies](#adding-dependencies)
- [Troubleshooting](#troubleshooting)

---

## Prerequisites

You **only** need **two things** installed. Nothing else.

| Tool | Version | Why | Install |
|------|---------|-----|---------|
| **Docker Desktop** | Latest | Runs the entire stack (DB, API, Frontend, Nginx) | [docker.com/get-docker](https://docs.docker.com/get-docker/) |
| **Git** | Any | Clone and push code | [git-scm.com](https://git-scm.com/) |

> **Cross-platform**: Docker handles everything inside containers, so it works identically on **macOS**, **Linux**, and **Windows**. No need to install Node.js, PostgreSQL, or anything else on your laptop.

### Optional (for local development without Docker)
If you want to run frontend or backend outside Docker for faster hot-reloading:
| Tool | Version | Install |
|------|---------|---------|
| Node.js | 20.x LTS | [nodejs.org](https://nodejs.org/) |
| npm | 10.x+ | Comes with Node.js |

---

## Quick Start (All Platforms)

```bash
# 1. Clone the repo
git clone https://github.com/onevilx/Sehaty.git
cd Sehaty

# 2. Create your local .env file (only do this once)
cp .env.example .env

# 3. Set BOOTSTRAP_ADMIN_EMAIL and BOOTSTRAP_ADMIN_PASSWORD in .env
#    Password must contain at least 12 characters. BOOTSTRAP_ADMIN_NAME is optional.

# 4. Build & start everything
docker compose up --build
```

The backend receives these variables through Compose's existing `env_file: .env`. On each backend container start, its entrypoint applies pending migrations with `prisma migrate deploy`, runs `npm run seed`, then starts NestJS. Migrations and the seed remain separate commands. If credentials are missing, or either command fails, the backend does not start; check `docker compose logs backend` for the failure.

The minimal seed initializes RBAC, `clinic-main`, and the configured Admin's application role and clinic membership. Reruns preserve existing Admin passwords, clinic settings, other users, resources, schedules, slots, and bookings. After changing `.env`, recreate the backend with `docker compose up -d --force-recreate --no-deps backend` so it receives the new values.

Default RBAC grants are assigned only when a role is first created. Existing roles retain their configured permissions, including an empty set, so startup does not undo changes made in Roles & Permissions. Missing permission definitions are registered without automatically granting them to existing roles; assign any additional permissions explicitly through the Admin UI. The standalone `npm run seed:rbac` command follows the same policy.

MinIO is built locally from the pinned official source release in `minio/Dockerfile`. The first build downloads Go dependencies and can take several minutes; subsequent builds use the Docker cache. No local Go installation is needed.

The backend uses `http://minio:9000` inside Docker. Set `MINIO_PUBLIC_URL=https://localhost` for signed document links through nginx. Backend, frontend proxy, PostgreSQL and MinIO ports are private to the Compose network; browser/script/API access uses nginx HTTPS, and Socket.IO upgrades use WSS. Do not publish port 3000, 5173 or the MinIO API as a workaround: that bypasses the subject's HTTPS requirement.

Once the build finishes, open:

| Service | URL |
|---------|-----|
| **Frontend** | `https://localhost` |
| **Backend API** | `https://localhost/api` |
| **Development email inbox (host only)** | `http://127.0.0.1:8025` |

> ⚠️ **HTTPS Warning**: Because we use self-signed SSL certificates for local development, your browser will show a security warning. Click **Advanced → Proceed to localhost** to bypass it. This is normal and expected.

### Stopping the stack
```bash
docker compose down
```

### Rebuilding after code changes
```bash
docker compose up --build
```

### Full clean rebuild (if you have cache issues)
```bash
docker compose down
docker compose build --no-cache
docker compose up
```

---

## Project Structure

```
Trans/
├── backend/                  # NestJS API + WebSocket server
│   ├── prisma/
│   │   └── schema.prisma     # 🔑 Unified database schema (ALL devs)
│   ├── src/
│   │   ├── main.ts           # Entry point
│   │   ├── app.module.ts     # Root module
│   │   ├── app.controller.ts # Health check route
│   │   ├── app.service.ts
│   │   ├── prisma/           # Database service (shared)
│   │   ├── gateway/          # WebSocket server (shared)
│   │   ├── notifications/    # Dev 5 module
│   │   └── analytics/        # Dev 5 module
│   ├── Dockerfile
│   └── package.json
│
├── frontend/                 # React + Vite + Tailwind + Shadcn UI
│   ├── src/
│   │   ├── main.tsx          # Entry point
│   │   ├── app/
│   │   │   ├── App.tsx       # Root component + routes
│   │   │   ├── landing/      # Landing page
│   │   │   ├── auth/         # Auth pages (Dev 1)
│   │   │   ├── search/       # Search page
│   │   │   ├── dashboard/    # Dashboard page
│   │   │   ├── components/
│   │   │   │   ├── ui/       # Shadcn UI components (shared)
│   │   │   │   ├── AppHeader.tsx
│   │   │   │   └── figma/
│   │   │   └── pages/        # Specimen/demo page
│   │   ├── hooks/
│   │   │   └── useSocket.ts  # 🔌 WebSocket hook (shared)
│   │   ├── i18n/             # Internationalization (EN/FR/AR)
│   │   ├── styles/           # Global CSS + Tailwind + theme
│   │   └── tokens.css        # Design tokens
│   ├── Dockerfile
│   ├── nginx.conf
│   └── package.json
│
├── nginx/
│   ├── nginx.conf            # Reverse proxy config
│   └── certs/                # Self-signed SSL certs
│
├── docker-compose.yml        # Orchestrates all services
├── .env.example              # Template for environment variables
├── .gitignore
├── Dev1.md → Dev5.md         # Role descriptions per developer
└── README.md                 # ← You are here
```

---

## Developer Roles & Ownership

| Dev | Role | Backend Modules | Frontend Pages |
|-----|------|-----------------|----------------|
| **Dev 1** | Auth & User Management | `src/auth/`, `src/users/` | `/login`, `/register`, `/profile` |
| **Dev 2** | Clinic & Resources | `src/clinics/`, `src/resources/`, `src/schedules/` | `/find-book`, `/resources`, `/schedules`, `/staff` |
| **Dev 3** | Booking & Documents | `src/bookings/`, `src/documents/` | `/dashboard`, `/booking/:id` |
| **Dev 4** | Reception, Chat & Queue | `src/reception/`, `src/chat/`, `src/queue/` | `/live-queue`, `/chat`, `/reception`, `/doctor`, `/kiosk` |
| **Dev 5** | Platform, Notifications & Analytics | `src/notifications/`, `src/analytics/`, `src/gateway/`, `src/prisma/` | `/notifications`, `/insights` |

---

## How to Work on Your Module

### Backend (NestJS)
1. Create your module folder under `backend/src/your-module/`
2. Generate files using the NestJS CLI (optional):
   ```bash
   cd backend
   npx nest generate module your-module
   npx nest generate controller your-module
   npx nest generate service your-module
   ```
3. Import your module in `backend/src/app.module.ts`
4. If you need new database tables, add them to `backend/prisma/schema.prisma`

### Frontend (React + Tailwind)
1. Create your page folder under `frontend/src/app/your-page/`
2. Use the existing Shadcn UI components from `frontend/src/app/components/ui/`
3. Add your route in `frontend/src/app/App.tsx` (or `routes.tsx`)
4. Import `useSocket` from `src/hooks/useSocket.ts` if you need real-time events

### Running Outside Docker (Hot Reload)
For frontend hot reload, keep the Compose backend running behind nginx and use:

**Frontend:**
```bash
cd frontend
npm ci
npm run dev        # starts at https://localhost:5173
```

Vite uses the same local development certificate as nginx. The browser API and
Socket.IO defaults point to `https://localhost/api` and `https://localhost`.
Accept the local certificate at `https://localhost` first.

**Backend checks without starting another HTTP server:**
```bash
cd backend
npm ci
npx prisma generate
npm test -- --runInBand
npm run build
```

Database tools can run inside the backend container, for example
`docker compose exec backend npx prisma migrate deploy`. Do not expose internal
HTTP or database ports in the evaluation configuration. A custom backend hot
reload setup must retain a TLS reverse proxy for every external client.

---

## Available Endpoints

### Backend API (`https://localhost/api`)

| Method | Route | Module | Description |
|--------|-------|--------|-------------|
| `GET` | `/` | Core | Health check |
| `GET` | `/notifications` | Dev 5 | List user notifications |
| `POST` | `/notifications/:id/read` | Dev 5 | Mark notification as read |
| `POST` | `/notifications/read-all` | Dev 5 | Mark all as read |
| `GET` | `/bookings/:bookingId/queue-status` | Dev 4 | Get the authenticated patient's queue status |
| `POST` | `/reviews/:bookingId/queue` | Dev 4 | Check an approved booking into its queue |
| `GET` | `/queue/:resourceId` | Dev 4 | Get an authorized staff queue snapshot |
| `POST` | `/queue/:entryId/call` | Dev 4 | Call the next patient |
| `POST` | `/queue/:entryId/start` | Dev 4 | Start a consultation |
| `POST` | `/queue/:entryId/complete` | Dev 4 | Complete a consultation |
| `GET` | `/analytics/summary` | Dev 5 | Dashboard statistics |
| `GET` | `/analytics/operations` | Dev 5 | Current authorized clinic-day overview |
| `GET` | `/analytics/overview` | Dev 5 | Authorized aggregate analytics with range/resource filters |
| `GET` | `/analytics/export` | Dev 5 | Filtered JSON download; dashboard also offers CSV |

Detailed Dev 4 request, response, authorization, and recovery contracts are in
[`backend/DEV4_API_CONTRACTS.md`](backend/DEV4_API_CONTRACTS.md).

### WebSocket Events (through `https://localhost`, upgraded to WSS)

| Event | Direction | Description |
|-------|-----------|-------------|
| Socket handshake `auth.token` | Client → Server | Authenticate the connection with a JWT access token |
| `join-queue` | Client → Server | Authorized staff request to join a resource queue room |
| `queue-snapshot` | Server → Client | Initial staff snapshot after `join-queue` succeeds |
| `queue-updated` | Server → Client | Updated staff snapshot for an authorized resource room |
| `queue-status-updated` | Server → Client | Private patient queue status update |
| `notification` | Server → Client | Persisted real-time notification sent to the authenticated user's room |
| `analytics.updated` | Server → Client | Empty invalidation for currently authorized admins; reload the REST overview |
| `join-chat` | Client → Server | Join an authorized booking chat and receive its history |
| `send-chat-message` | Client → Server | Persist and broadcast a message using the authenticated sender |
| `chat-message` | Server → Client | New message for an authorized booking chat room |

Clients do not authenticate by sending a user ID and cannot join arbitrary room
names. The server derives the user room from the verified JWT and authorizes
resource and booking rooms before joining them.

---

## Database (Prisma)

The unified schema lives in `backend/prisma/schema.prisma`. **All devs share this single schema file.**

### After modifying the schema:
```bash
cd backend

# Push changes to the database (dev mode, no migration files)
npx prisma db push

# Regenerate the TypeScript types
npx prisma generate
```

### View your database visually:
```bash
cd backend
npx prisma studio
# Opens a GUI at http://localhost:5555
```

### Schema conventions:
- Table names: `PascalCase` (e.g., `Booking`, `QueueEntry`)
- Field names: `camelCase` (e.g., `userId`, `createdAt`)
- Every table should have `id`, `createdAt`, and `updatedAt`
- Use `@relation` to link tables

---

## Adding Dependencies

### Frontend
```bash
cd frontend
npm install <package-name>
# Example: npm install @tanstack/react-query
```

### Backend
```bash
cd backend
npm install <package-name>
# Example: npm install @nestjs/jwt passport-jwt
```

> **Important**: After installing new packages, run `docker compose up --build` to rebuild the containers with the updated `package-lock.json`.

### Commonly Needed Packages

| Package | For | Install in |
|---------|-----|------------|
| `@nestjs/jwt` | JWT auth tokens | Backend |
| `passport`, `@nestjs/passport` | Auth strategies | Backend |
| `@nestjs/swagger` | API documentation | Backend |
| `multer`, `@nestjs/platform-express` | File uploads | Backend |
| `@tanstack/react-query` | Data fetching | Frontend |
| `zustand` | State management | Frontend |
| `react-router-dom` | Routing (already installed via `react-router`) | Frontend |
| `axios` | HTTP client | Frontend |
| `date-fns` | Date formatting (already installed) | Frontend |
| `recharts` | Charts (already installed) | Frontend |

---

## Troubleshooting

### "Cannot connect to the Docker daemon"
→ Open **Docker Desktop** and wait for it to show the green "Running" status.

### "HTTPS security warning in browser"
→ This is normal with self-signed certificates. Click **Advanced → Proceed to localhost**.

### Build takes too long
→ After the first build, Docker caches the layers. Subsequent builds are much faster.
→ If you suspect cache issues: `docker compose build --no-cache`

### "Port already in use"
→ Stop any other services using ports 80, 443, 3000, 5432, or 9000/9001.
```bash
# macOS/Linux: find what's using a port
lsof -i :3000
```

### Prisma errors after schema changes
```bash
cd backend
npx prisma generate   # regenerate types
npx prisma db push    # sync schema to database
```

### Backend crash-loops in Docker
→ This is expected if the database hasn't finished initializing. Docker will auto-restart it. Wait 10-15 seconds.

---

## Git Workflow

```bash
# Create your feature branch
git checkout -b dev1/auth-module

# Work on your code...

# Stage and commit
git add .
git commit -m "feat(auth): implement login endpoint"

# Push
git push origin dev1/auth-module

# Create a Pull Request on GitHub
```

### Branch naming convention:
- `dev1/feature-name` — Dev 1 branches
- `dev2/feature-name` — Dev 2 branches
- etc.

---

**Happy coding! 🚀**

## Dev5 workspace and verification

See [the Dev5 implementation runbook](docs/DEV5_IMPLEMENTATION.md) for doctor,
consultation, notification and analytics contracts, migration instructions,
measurement coverage and the automated verification commands.

## Dev3 Booking integration notes

Slot confirmation is owned by the booking submission transaction: clients hold a
slot, attach it to a draft and call `POST /booking/:id/submit`. This validates the
owner, hold and required documents, then confirms the Slot and updates the Booking
atomically. The unused slot-only `POST /slots/:id/book` endpoint has been removed;
it could mark a Slot BOOKED without a Booking. Dev2's hold/release and generation
APIs remain available. The guarded `backend/scripts/verify-slot-booking.cjs` checks
ownership, competing holds, failed-write rollback, concurrent submission and
cancellation using a disposable test database only.

Patient booking list/detail include `slot: { startAt, endAt }` in UTC, or `slot: null` before final submission. Resource IDs are existing catalog strings; the server validates existence and doctor/machine booking-type consistency.

This integration preserves main's migration history and adds three migrations for BookingHold, document-deletion coordination and document correction metadata. A fresh database or an existing database already following main's history can use the reviewed `prisma migrate deploy` path. An existing Dev3 development database with the alternative initial-schema history requires explicit reconciliation first: do not reset it, concatenate histories, or assume deployment is interchangeable.

Document uploads use private MinIO storage. Configure the internal endpoint and browser-reachable signing origin to the same service. The API proxy permits 11 MiB multipart bodies for the 10 MiB file limit. The runtime NODE_PATH resolves existing compiled `src/...` imports without modifying other developers' service logic.

Reception/Queue staff access requires the matching live clinic membership in addition to the JWT role. Check-in, consultation start and completion coordinate Booking and QueueEntry writes in the same transaction through the shared Booking lifecycle service.

Patients can call `POST /booking/:id/cancel` with `{ "expectedStatus": "APPROVED" }` (use the actual current state). Eligible states are DRAFT, SUBMITTED, IN_REVIEW and APPROVED. An assigned appointment must start more than 20 minutes after server time; exactly 20 minutes or less returns 409. Unassigned drafts can be cancelled. Successful retries do not restore the Slot again; Booking history and documents remain.

### Document correction during reception review

Booking review and document review are separate. A correction does not return the Booking to DRAFT and does not require another hold or submission.

- Reception/admin in the Booking's clinic: `POST /booking/:id/staff/documents/:docId/review` with `{ "action": "request_correction", "expectedVersion": 0, "reason": "Please upload a readable ID" }`.
- The owning patient: `PUT /booking/:id/documents/:docId/replacement`, using multipart fields `expectedVersion` (Text) and `file` (File). Do not send `docType`; replacement preserves it.
- Reception/admin: the same review endpoint with `{ "action": "accept", "expectedVersion": 2 }` after reviewing the replacement.

Use the current `reviewVersion` returned by the API; the numbers above illustrate an initial version-0 document, correction request (version 1), replacement (version 2), then acceptance (version 3). Both existing patient document lists and staff detail include the correction state/reason/version.

Corrections and replacements require an IN_REVIEW Booking. Document states progress from CORRECTION_REQUIRED to PENDING_REVIEW to APPROVED. Both Booking approval APIs reject unresolved corrections, including a replacement awaiting acceptance. Invalid versions or Booking states return 409; invalid DTOs return 400; access checks retain 401/403/404 behavior.

Replacement uses the existing 10 MiB PDF/JPEG/PNG/DOCX content validation and private storage. A unique new object is saved before metadata changes; failed persistence cleans up the new object and preserves the previous file. Old-object cleanup happens after commit and is best effort. Cleanup/event-delivery failures are logged; there is no durable cleanup queue or event outbox.

The additive migration `20261109000000_document_correction_review` adds reason, version and reviewer metadata. Coordinate the existing-database migration reconciliation before deployment; do not reset data or blindly apply the main migration history to an older Dev3 database.

Patient notifications use `document.correction_requested`, `document.replaced` and `document.accepted` after commit, with `{ user_id, booking_id, document_id }`. The Documents listener reuses the existing NotificationsService; it does not duplicate Booking notification emissions. Reception can query pending replacements through Booking staff detail; no separate reception notification recipient policy is introduced.

### Optional appointment reason

Booking includes `reason: string | null`, separate from document correction or reception rejection reasons. Input is optional, trimmed and limited to 1,000 characters. Blank strings and JSON null normalize to null; omitted input does not change an existing value.

- `POST /booking` accepts optional `reason` with `resourceId` and `type`.
- After `POST /booking/from-hold`, the authenticated owner can set/edit it while DRAFT through `PATCH /booking/:id` with `{ "reason": "Recurring headaches" }`. Use `{ "reason": null }` to clear it. An empty update body returns 400; edits after submission return 409. No active hold is required merely to preserve draft information.
- Owned patient list/detail/create/update/submission responses include `reason`.
- Existing authorized `GET /booking/:id/staff` exposes it as `booking.reason`, including to the assigned doctor under the existing clinic/status checks. Reception detail and lifecycle summaries include the field. General reception worklists intentionally omit this free text.

The additive migration `20261109120000_add_booking_reason` adds a nullable TEXT column. Existing Bookings retain their data with reason=null. Apply the reviewed migration and regenerate Prisma Client before using the new application code. Ownership and draft/submission locking remain server-enforced.


## Dev5 subject 21.2 implementation

The authoritative subject is now [version 21.2](ft_transandance.pdf). Dev5's
implementation and verification are documented in
[Dev5 subject alignment](docs/DEV5_SUBJECT_21_2.md).

- Analytics: interactive booking charts, custom date/resource filters, live
  invalidation and REST recovery, and filtered CSV/JSON downloads.
- Notifications: persisted confirmations for successful business CRUD actions,
  recipient-specific clinical events, private chat alerts, unread counts and
  individual/bulk read controls. No audit-log feature is included.
- Internationalization: English, Arabic and French; Arabic mirrors the shared
  layout. New export/notification labels have all three translations.
- Shared UI: reusable controls in `frontend/src/components/ui`, shared tokens,
  icons, responsive layouts and accessible dialogs; doctor workspace,
  consultation editing and finalized patient summaries remain included.
- Platform: Compose isolates internal services; browsers and scripts use nginx
  HTTPS/WSS. Signed document links also use the HTTPS origin.

These are implementation evidence, not a certified module score. Team members
must still complete the required README team roles, curriculum logins, module
selection/point map, contributions and project-management details. AI assistants
(Claude/Codex) helped draft portions of Dev5 implementation, tests and
explanations; generated work must be reviewed, understood and explained by the
responsible student. The repository history records contributions.
