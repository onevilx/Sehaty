# Sehaty

Sehaty is a clinic appointment platform built for ft_transcendence. Patients book care, submit documents, communicate with reception and follow their queue. Staff review bookings and manage visits; doctors conduct consultations; administrators manage clinic operations and analytics.

## Features

- Email/password registration, Google OAuth, profile and avatar management, and email two-factor authentication.
- Roles and configurable permissions for Patient, Receptionist, Doctor and Admin workspaces.
- Clinic resources, weekly schedules, generated slots and temporary reservations.
- Booking submission, document review and replacement, cancellation and check-in.
- Authorized appointment chat, live queues, doctor consultations and finalized visit summaries.
- Persisted notifications with unread counts and links to the relevant workflow.
- My Circle invitations, friends, permitted profiles and live online/offline presence.
- Interactive analytics with date/resource filters, live updates and CSV/JSON exports.
- English, French and Arabic, mirrored RTL layouts and responsive shared components.
- Privacy Policy, Terms of Service and recovery pages.

## Prerequisites

Install Git, Docker Engine or Docker Desktop, and Docker Compose. Node.js, PostgreSQL and Go do not need to be installed on the host for the container deployment.

## Configuration and startup

```sh
git clone https://github.com/onevilx/Sehaty.git
cd Sehaty
cp .env.example .env
```

Edit `.env` before starting:

- Set private PostgreSQL, MinIO and JWT credentials. Keep the database URL consistent with the PostgreSQL settings and the internal `postgres` host.
- Set `BOOTSTRAP_ADMIN_EMAIL` and `BOOTSTRAP_ADMIN_PASSWORD`; the password must contain at least 12 characters. `BOOTSTRAP_ADMIN_NAME` is optional.
- Configure the SMTP variables for account verification, password recovery and 2FA email delivery. The Compose Mailpit service provides the local email inbox.
- Configure Google OAuth credentials and its callback URL when enabling Google sign-in.
- Set the public application/API/OAuth origins and `MINIO_PUBLIC_URL` to the same HTTPS deployment origin. The local origin is `https://localhost`.

Keep `.env` private and excluded from Git. Do not publish production secrets in `.env.example`.

Start all services with one command:

```sh
docker compose up -d --build
```

The backend entrypoint applies committed migrations with `prisma migrate deploy`, runs the minimal bootstrap seed, and starts NestJS. A migration or seed failure stops startup. The seed initializes RBAC, `clinic-main` and the configured Admin; it does not reset existing users, passwords, clinic data, bookings or configured permission grants.

Open `https://localhost`. The API is available through `https://localhost/api`; Socket.IO uses the same origin and upgrades to WSS. The local Mailpit inbox is at `http://127.0.0.1:8025`.

The included certificate is for local development. When hosting, configure a valid certificate and the deployment hostname in nginx. Keep PostgreSQL, MinIO, the backend HTTP port and the frontend's internal nginx private to the Compose network. Use real SMTP for hosted email delivery; the local inbox is not an external mail provider.

MinIO is built from its pinned upstream source release. The first build downloads Go dependencies and may take several minutes.

## Running and updating

```sh
docker compose ps
docker compose logs backend
docker compose down
```

`docker compose down` stops the app and preserves its named data volumes. Back up the database and document storage before deployment changes. Do not remove data volumes to fix a build problem.

After updating the source, run `docker compose up -d --build`. After changing environment values, recreate the affected services so they receive the new configuration.

## Architecture

| Layer | Technology | Purpose |
|---|---|---|
| Frontend | React, React Router, Vite, Tailwind and shared CSS tokens | Role workspaces, navigation and consistent responsive UI |
| Backend | NestJS and TypeScript | Modules, validated controllers, authorization and domain services |
| Database | PostgreSQL and Prisma | Relational records, migrations and transactional updates |
| Realtime | Socket.IO | Authorized chat, booking/queue updates, notifications, analytics invalidation and friend presence |
| Files | MinIO | Controlled document storage and avatars |
| Email | Nodemailer and SMTP | Authentication and account emails |
| Deployment | Docker Compose and nginx | Service isolation and the HTTPS entry point |

```text
backend/
  prisma/          Schema, committed migrations and bootstrap seed
  src/             NestJS application modules
  Dockerfile
  docker-entrypoint.sh
frontend/
  src/             React pages, shared components, assets and translations
  Dockerfile
  nginx.conf
minio/
nginx/
docker-compose.yml
.env.example
README.md
```

## Database and workflows

`backend/prisma/schema.prisma` defines users, roles, permissions, clinic membership, resources, schedules, slots, bookings, documents, chat, queue entries, consultations, analytics and friendships. IDs link their relations; timestamps record lifecycle changes. Uploaded document metadata belongs to a booking, and consultation records belong to the authorized visit.

The migration history in `backend/prisma/migrations` is preserved. Apply it through startup or `docker compose exec backend npx prisma migrate deploy`; do not edit already applied migrations or replace migration deployment with `db push` against an existing installation.

Slot confirmation belongs to booking submission. A patient holds a slot, attaches the hold to a draft, uploads the required documents and submits through `POST /booking/:id/submit`. Hold validation, slot confirmation and booking persistence use one transaction. The retired slot-only `POST /slots/:id/book` route is unavailable because it could mark a slot booked without a booking.

Socket identity comes from a verified JWT handshake, never a client-selected user ID. Booking, queue and presence access retains the relevant ownership, clinic, permission, assigned-doctor or friendship checks. Appropriate 401, 403, 404 and conflict responses remain part of those protections.

## Team responsibilities

| Contributor | Main areas |
|---|---|
| Dev 1 | Authentication, profiles, roles, permissions and account management |
| Dev 2 | Clinics, resources, schedules, availability and slot generation |
| Dev 3 | Patient booking, documents and patient workflows |
| Dev 4 | Reception review, appointment chat, check-in and queue workflows |
| Dev 5 | Shared UI, notifications, analytics, realtime integration, translations/RTL, Doctor workspace and friend presence |

The team coordinates changes through GitHub issues and pull requests. Git history records individual changes. The final school submission still needs the team's actual 42 logins, named Product Owner/Project Manager/Technical Lead, complete module-point map and individual contribution explanations; these identities and assignments must be supplied by the team.

## Resources and AI usage

- [ft_transcendence v21.2 subject retained in project history](https://github.com/onevilx/Sehaty/blob/a31891e/ft_transandance.pdf)
- [Official Sehaty Figma design system](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ)
- [React documentation](https://react.dev/)
- [NestJS documentation](https://docs.nestjs.com/)
- [Prisma documentation](https://www.prisma.io/docs)
- [PostgreSQL documentation](https://www.postgresql.org/docs/)
- [Socket.IO documentation](https://socket.io/docs/v4/)
- [Docker Compose documentation](https://docs.docker.com/compose/)

Claude and Codex assisted with implementation, debugging, translations, documentation and verification. Team members are responsible for reviewing, understanding and explaining the submitted code. Development notes, mockups, automated tests and verification evidence were archived outside this deployment repository at the owner's request; they are not required to build or start the application.
