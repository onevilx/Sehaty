*This project has been created as part of the 42 curriculum by adechaji, sojammal, ael-gady, obouftou, yaboukir.*

# <img src="frontend/src/assets/brand/sehaty-symbol-dark.svg" alt="" width="44" align="absmiddle"> SEHATY | صحتي

SEHATY is a single-clinic management platform that connects patients, receptionists, doctors and administrators through appointment booking, document validation, real-time queues and clinical consultations.

## See SEHATY in action

[![SEHATY demo showing appointment search, reception review, consultations, scheduling, and analytics.](docs/media/SEHATY-README-Demo.webp)](docs/media/SEHATY-README-Demo.mp4)

[Watch with sound (38 seconds)](docs/media/SEHATY-README-Demo.mp4)

Follow the workflow from finding an appointment to reception review and consultation. See how administrators manage clinic availability and track activity.

**Contents**

[See SEHATY in action](#see-sehaty-in-action) · [Description](#description) · [Team information](#team-information) · [Instructions](#instructions) · [Project management](#project-management) · [Technical stack](#technical-stack) · [Database schema](#database-schema) · [Booking data lifecycle](#database-lifecycle--booking-use-case) · [Technical workflows](#technical-workflows) · [Features list](#features-list) · [Official modules](#official-modules) · [Individual contributions](#individual-contributions) · [License](#license) · [Resources](#resources)

## Description

Patients search for a doctor or medical machine, filter the results and compare availability. They choose a resource and a time, hold the slot for five minutes, upload the required documents and submit the booking. Reception reviews the request and checks in approved patients on arrival. Doctors call patients from the live queue, conduct consultations and publish visit summaries. Administrators manage the clinic’s staff, resources and schedules.

```mermaid
flowchart TD
    subgraph patient[Patient]
        search[Search for a doctor or machine] --> explore[Filter and explore resources]
        explore --> resource[Select a resource] --> slot[Select an available slot]
        slot --> hold[Hold slot for five minutes]
        hold --> upload[Upload required documents] --> submit[Submit booking]
    end
    subgraph reception[Reception]
        review{Review booking and documents}
        review -->|Approve| checkIn[Check patient in]
        checkIn --> queue[Add to waiting queue]
        review -->|Request correction| correct[Patient replaces document]
        correct --> review
    end
    subgraph doctor[Doctor]
        callPatient[Call patient] --> consult[Conduct consultation]
        consult --> publish[Publish visit summary]
    end
    submit --> review
    review -->|Reject| rejected[Patient sees rejection reason]
    queue --> callPatient
    publish --> summary[Patient reads visit summary]
```

### Application use cases

```mermaid
flowchart LR
    patient[Patient] --- patientCases("`Search doctors and machines
Reserve appointments
Track appointments
Upload documents
Message reception
View visit summaries`")
    reception[Receptionist] --- receptionCases("`Review bookings and documents
Request corrections
Approve or reject bookings
Check in patients
Manage queues
Message patients`")
    doctor[Doctor] --- doctorCases("`View assigned schedule and queue
Call patients
Conduct consultations
Finalize and publish visit summaries`")
    admin[Administrator] --- adminCases("`Manage clinic and staff
Manage resources
Configure schedules and generate slots
Manage users, roles and permissions
View analytics`")
```

## Team information

All five team members contributed to development. The team shares product and technical decisions alongside the responsibilities below.

| 42 login | Role                                   | Responsibility                                                                                                                                                                              |
| -------- | -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| adechaji | Developer                              | Owns identity and authorization.                                                                                                                                                            |
| sojammal | Developer                              | Owns clinic capacity and contributes UI/UX design.                                                                                                                                          |
| ael-gady | Technical Lead / Architect & Developer | Coordinates architectural decisions and reviews critical changes to maintain consistent technical practices. Owns patient booking, required documents, submission and correction workflows. |
| obouftou | Project Manager & Developer            | Organizes tasks and meetings, tracks progress and dependencies, and coordinates validation. Owns reception review, appointment messaging, check-in and queue operations.                    |
| yaboukir | Product Owner & Developer              | Maintains the backlog, prioritizes features and reviews completed work against user needs. Owns the Doctor workspace and shared platform integration.                                       |

```mermaid
flowchart TD
    subgraph team[SEHATY development team]
        adil["adechaji · Developer"]
        soufiane["sojammal · Developer"]
        gady["ael-gady · Technical Lead / Architect"]
        othman["obouftou · Project Manager"]
        youssef["yaboukir · Product Owner"]
    end
```

The team defined the project idea, features, architecture, database design, backend conventions and API contracts together. adechaji and ael-gady helped propose the stack. yaboukir coordinated infrastructure, Docker and deployment integration.

## Instructions

1. Install Git, Make and Docker Engine or Docker Desktop with the Compose plugin. Check it with `docker compose version`. Local startup uses ports 80 and 443 and loopback port 8025. The images include Node.js 20, PostgreSQL 16 and a pinned MinIO release.
2. Clone the repository and open its directory.

   ```sh
   git clone https://github.com/onevilx/Sehaty.git
   cd Sehaty
   ```

3. Copy the environment template.

   ```sh
   cp .env.example .env
   ```

4. Configure the values below in your private `.env`. Replace the example secrets with your own. [Environment template](.env.example)

   | Configuration         | Values to set or check                                                                                                                                                                                                                                                                                                                                                        |
   | --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
   | PostgreSQL            | Set `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` and a matching `DATABASE_URL`. Use Docker host `postgres` and port 5432. URL-encode reserved characters in the URL credentials.                                                                                                                                                                                       |
   | Sessions              | Set independent random `JWT_SECRET` and `JWT_REFRESH_SECRET`. The example lifetimes are `JWT_EXPIRES_IN=15m` and `JWT_REFRESH_EXPIRES_IN=7d`.                                                                                                                                                                                                                                 |
   | First Admin           | Set `BOOTSTRAP_ADMIN_EMAIL`, `BOOTSTRAP_ADMIN_PASSWORD` (at least 12 characters) and optionally `BOOTSTRAP_ADMIN_NAME`. Use this account for the first Admin login.                                                                                                                                                                                                           |
   | Documents and avatars | Set `MINIO_ROOT_USER` and `MINIO_ROOT_PASSWORD`. Keep `MINIO_ENDPOINT=http://minio:9000` internal. Use the example `MINIO_BUCKET` and `MINIO_AVATAR_BUCKET` names routed by nginx. Set `MINIO_PUBLIC_URL` to the **browser's HTTPS origin** so signed previews and downloads resolve from the browser.                                                                        |
   | Application addresses | For local Compose, keep `BACKEND_PORT=3000`, `FRONTEND_URL=https://localhost`, `VITE_API_URL=https://localhost/api` and `VITE_WS_URL=https://localhost`. Vite embeds its addresses when the frontend image builds. Use the template's `NODE_ENV` for local evaluation.                                                                                                        |
   | Email                 | For local 2FA, use `SMTP_HOST=mailpit`, `SMTP_PORT=1025`, `SMTP_SECURE=false` and a valid `SMTP_FROM`. Leave `SMTP_USER` and `SMTP_PASSWORD` empty for Mailpit. For external delivery, supply your SMTP provider's host, port, TLS setting, sender and credentials.                                                                                                           |
   | Google OAuth          | Create a **Web application** OAuth client in Google Cloud. Register the exact redirect URI `https://localhost/api/auth/oauth/google/callback`. Set `GOOGLE_OAUTH_CLIENT_ID`, `GOOGLE_OAUTH_CLIENT_SECRET` and the matching `GOOGLE_OAUTH_CALLBACK_URL`. If the consent screen is in testing, allow the demo account. Provider credentials are needed for this sign-in option. |
   | Optional 42 provider  | The backend also supports a registered 42 client through `FORTYTWO_OAUTH_CLIENT_ID`, `FORTYTWO_OAUTH_CLIENT_SECRET` and `FORTYTWO_OAUTH_CALLBACK_URL`. The template gives its separate callback path.                                                                                                                                                                         |

5. Build and start the application with one command.

   ```sh
   make
   ```

   The equivalent command without Make is `docker compose up -d --build`. The first build downloads dependencies. Once PostgreSQL and MinIO are healthy, the backend applies committed Prisma migrations and seeds roles, permissions, the single clinic and its bootstrap administrator. A failed migration or seed stops the backend. An existing administrator keeps their current password. [Compose](docker-compose.yml) · [Backend entrypoint](backend/docker-entrypoint.sh) · [Bootstrap seed](backend/prisma/seed.ts)

6. Open SEHATY on HTTPS. Nginx generates a local self-signed certificate on first startup and reuses it on later starts. Browsers may show a certificate warning. Open Mailpit to read 2FA codes. For a booking demo, sign in with the bootstrap administrator, add staff, create a resource, add its weekly schedule and generate future slots. Assign a Doctor resource to the doctor account before demonstrating consultations. Register a patient account for the booking flow. [SEHATY](https://localhost) · [Local Mailpit inbox](http://127.0.0.1:8025)

| Command     | Purpose                                                     |
| ----------- | ----------------------------------------------------------- |
| `make`      | Build and start all services.                               |
| `make up`   | Start the services with the available images.               |
| `make down` | Stop the application and remove its containers and network. |
| `make re`   | Stop the application, then rebuild and start it.            |
| `make logs` | Follow container logs.                                      |
| `make ps`   | Display container status.                                   |

All six commands preserve the named volumes `pgdata` for PostgreSQL, `miniodata` for uploaded files and `nginx_tls` for the local certificate and private key. Back up these volumes when moving a deployment. For hosting, configure a trusted TLS certificate, public origins and matching OAuth callback URLs. Use an external SMTP service for hosted 2FA delivery.

## Project management

Discord was the team's primary place for discussions, planning, meetings and coordination. Each developer worked in a domain branch. Shared schema or endpoint changes were discussed with their callers before integration. Pull requests brought that work back together for conflict resolution and functional checks.

| Tool            | How the team used it                                                   |
| --------------- | ---------------------------------------------------------------------- |
| Product backlog | Organize features, priorities and progress.                            |
| GitHub Issues   | Define tasks, assign owners and track dependencies.                    |
| Markdown        | Record implementation plans, API contracts and technical handoffs.     |
| Discord         | Discuss requirements, plan work and resolve integration questions.     |
| Git             | Develop independently and reconcile concurrent edits.                  |
| GitHub          | Review pull requests and integrate changes into the shared repository. |
| Figma           | Agree on layouts, interactions and reusable visual components.         |

```mermaid
flowchart TD
    discord[Discord discussions] --> backlog[Backlog]
    backlog --> issues[GitHub Issues] --> assignment[Task assignment]
    assignment --> plans[Markdown plans and Figma]
    plans --> branches[Development branches] --> requests[Pull requests]
    requests --> validation[Integration and validation]
```

## Technical stack

| Technology                                            | Why it fits SEHATY                                                                                                                                                                                                                                                                                                 |
| ----------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| React 18, TypeScript, React Router and Vite 6         | Four workspaces share components and typed data shapes while retaining separate navigation and page access. Vite builds static assets served by nginx.                                                                                                                                                             |
| NestJS 11 on Node.js 20                               | Controllers describe the HTTP surface, guards check access and injectable services coordinate clinic operations. Domain events connect completed writes to other modules.                                                                                                                                          |
| PostgreSQL 16 and Prisma 5                            | A visit ties together a person, a time, documents and staff decisions. Foreign keys keep these links valid. Unique constraints resolve competing writes, and transactions let slot confirmation and booking submission succeed or roll back together. Prisma supplies a typed client and versioned SQL migrations. |
| Socket.IO 4                                           | Authenticated connections, scoped rooms and reconnection support keep queues, appointment chat, notifications, analytics and friend presence current across browsers.                                                                                                                                              |
| MinIO and React-PDF                                   | Object storage holds uploaded bytes. PostgreSQL stores the booking association and review state. Authorized, time-limited document links support preview and download.                                                                                                                                             |
| Argon2, JWT, OAuth 2.0, Nodemailer                    | Password hashing, access tokens, refresh sessions and provider sign-in establish identity. SMTP delivers one-time second-factor codes.                                                                                                                                                                             |
| i18next, React i18next, Tailwind, Radix UI and Lucide | Translation resources, layout direction, shared typography, colors and icon components keep the four workspaces consistent in English, French and Arabic.                                                                                                                                                          |
| Docker Compose, nginx and TLS                         | One command builds the service network. nginx redirects HTTP to HTTPS and routes browser requests to the right internal service.                                                                                                                                                                                   |

```mermaid
flowchart TD
    browser[Browser] -->|HTTPS| nginx
    browser <-->|Sign-in and redirect| oauth[External OAuth provider]
    subgraph compose[Docker Compose]
        nginx[Nginx reverse proxy]
        nginx -->|Web UI| react[React frontend]
        nginx <-->|REST and Socket.IO| nest[NestJS backend]
        nginx -->|Document and avatar requests| minio[(MinIO)]
        nest -->|Object storage| minio
        nest --> prisma[Prisma ORM] --> postgres[(PostgreSQL)]
        nest -->|SMTP| mail[Mailpit]
    end
    nest <-->|Code exchange and profile| oauth
```

Nginx exposes HTTP and HTTPS. Mailpit exposes its inbox on host loopback. The database, MinIO, NestJS and the server for the React build communicate over the Compose network. A hosted deployment can point NestJS at an external SMTP service. [Edge routes](nginx/nginx.conf) · [Backend build](backend/Dockerfile) · [Frontend build](frontend/Dockerfile) · [MinIO build](minio/Dockerfile)

## Database schema

The diagrams show declared relations. A fork means “many” and a circle marks an optional end. The tables use Prisma field names and types. Unless a row specifies another primary key (PK), its PK is `id String` with a UUID default. Foreign keys (FKs) below are `String` unless marked optional (`String?`). [Prisma schema](backend/prisma/schema.prisma) · [SQL migration history](backend/prisma/migrations)

### Identity, authentication and permissions

```mermaid
erDiagram
    direction LR
    User ||..o{ Account : authenticates
    User ||..o{ RefreshSession : holds
    User ||..o{ TwoFactorChallenge : verifies
    User ||--o{ UserRole : has
    Role ||--o{ UserRole : assigned
    Role ||--o{ RolePermission : grants
    Permission ||--o{ RolePermission : specifies
```

| Model                     | Purpose, key fields and constraints                                                                                                                                                     |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| User                      | Identity and profile. Unique `email String`, `fullName String`, optional `passwordHash String?` and `avatarUrl String?`, `locale String`, `twofaEnabled Boolean`, `createdAt DateTime`. |
| Account                   | External identity for one `userId`. The pair `provider String` and `providerAccountId String` is unique.                                                                                |
| RefreshSession            | One user's refresh credential. Stores `tokenHash String` and `expiresAt DateTime`.                                                                                                      |
| TwoFactorChallenge        | Belongs to `userId`. Stores `purpose TwoFactorPurpose` (ENABLE, LOGIN or DISABLE), `codeHash String`, `expiresAt DateTime`, `failedAttempts Int` and `usedAt DateTime?`.                |
| Role / Permission         | A role has a unique `name String`. A permission has a unique pair of fields, `action String` and `resource String`.                                                                     |
| UserRole / RolePermission | Many-to-many joins. Composite PKs are the FK pairs `(userId, roleId)` and `(roleId, permissionId)` respectively.                                                                        |

### Clinic, staff and resource scheduling

```mermaid
erDiagram
    Clinic ||..o{ ClinicMember : includes
    User ||..o{ ClinicMember : joins
    Clinic ||..o{ Resource : owns
    Resource o|..o| User : "assigned doctor"
    Resource ||..o{ Schedule : schedules
    Resource ||..o{ Slot : offers
```

| Model                 | Purpose, key fields and constraints                                                                                                                                                                                                                                                                                |
| --------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Clinic / ClinicMember | Clinic stores `name String`, `timezone String` and `defaultLanguage String`. A membership has FKs `clinicId`, `userId` and `staffRole StaffRole` (DOCTOR, RECEPTIONIST or ADMIN). The clinic/user pair is unique. The application operates one configured clinic.                                                  |
| Resource              | Belongs to `clinicId`. `type ResourceType` is DOCTOR or MACHINE. `status ResourceStatus` tracks ONLINE, OFFLINE, PAUSED, BROKEN, MAINTENANCE or RETIRED. `avgServiceMin Int` sets slot length. Optional unique `userId String?` links at most one resource to a doctor account.                                    |
| Schedule              | Weekly interval for `resourceId`. `dayOfWeek Int`, `startTime String`, `endTime String` describe local clinic time.                                                                                                                                                                                                |
| Slot                  | A concrete interval for `resourceId` with `startAt DateTime`, `endAt DateTime`, `status SlotStatus` (AVAILABLE, HELD, BOOKED, BLOCKED). Unique resource/start/end. Optional owner FK `heldByUserId String?` restricts user deletion. `holdToken String?` is unique and `holdExpiresAt DateTime?` limits the claim. |

### Booking, documents and slot reservations

```mermaid
erDiagram
    direction LR
    User o|..o{ Slot : holds
    User ||..o{ Booking : requests
    Booking }o..o| Slot : "uses slot"
    Booking ||--o| BookingHold : binds
    Slot ||..o| BookingHold : reserves
    Booking ||..o{ Document : requires
    User o|..o{ Document : reviews
```

| Model       | Purpose, key fields and constraints                                                                                                                                                                                                                                                                                                            |
| ----------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| BookingHold | Draft-to-slot binding. `bookingId String` is both PK and booking FK. `slotId String` is a unique slot FK. Unique `tokenHash String` and `expiresAt DateTime` bind the patient's request to that reservation.                                                                                                                                   |
| Booking     | Patient FK `patientId`, optional slot FK `slotId String?`, `resourceId String`, `type String`, `status String`, `reason String?`, `rejectionReason String?`. Submission validates the resource identifier against the slot. `resourceId` has no direct Resource FK on this model. A slot can retain historical cancelled or rejected bookings. |
| Document    | Many per `bookingId`. `docType String`, `fileUrl String`, `fileName String`, `mimeType String`, `status String`, `reviewVersion Int`, optional reviewer FK `reviewedBy String?` and `correctionReason String?`. Tracks upload, review and replacement independently of booking status.                                                         |

### Queue and consultations

```mermaid
erDiagram
    Resource ||..o{ QueueEntry : serves
    Booking ||..o| QueueEntry : enters
    Booking ||..o| Consultation : produces
    User ||..o{ Consultation : writes
```

| Model        | Purpose, key fields and constraints                                                                                                                                                                                         |
| ------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| QueueEntry   | Unique FK `bookingId`, FK `resourceId`, `position Int`, `status String`. A booking enters once. The resource/position pair is unique. The working sequence is WAITING → CALLED → IN_PROGRESS → DONE.                        |
| Consultation | Unique FK `bookingId`, author FK `doctorUserId`, clinical sections and instructions of type `String`, `version Int`, `finalizedAt DateTime?`. `state ConsultationState` progresses through DRAFT, FINALIZING and FINALIZED. |

### Messages, notifications and friendships

```mermaid
erDiagram
    Booking ||..o{ ChatSession : scopes
    User o|..o{ ChatSession : handles
    ChatSession ||..o{ ChatMessage : contains
    User ||..o{ ChatMessage : sends
    User ||..o{ Notification : receives
    User ||..o{ Friendship : requests
    User ||..o{ Friendship : receives
```

| Model                     | Purpose, key fields and constraints                                                                                                                                                                                                                             |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| ChatSession / ChatMessage | Each session belongs to `bookingId`, with optional `receptionistId String?` and `status String`. A partial unique index permits one OPEN session per booking. Each message has FKs `sessionId` and `senderId`, `text String`, `kind String`, `sentAt DateTime`. |
| Friendship                | `requesterId` and `addresseeId` both reference User. One `status FriendshipStatus` moves from PENDING to ACCEPTED. SQL rejects self-links and makes the unordered user pair unique. Deleting either user cascades to the relationship.                          |
| Notification              | One recipient `userId`, `type String`, `payload Json`, `isRead Boolean`, `createdAt DateTime`. Indexed by recipient and read state.                                                                                                                             |

### Reporting

| Model                           | Purpose, key fields and constraints                                                                                                                                                                                                                                                                                                 |
| ------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AnalyticsDaily / AnalyticsVisit | Daily metrics have a unique `(date, metric, key)` with `date DateTime @db.Date`, `metric String`, `key String` and `value Float`. Visit measurements use `bookingId String` as PK, `resourceId String`, `calledAt DateTime?`, `completedAt DateTime?` and `waitMin Float?`. These reporting identifiers have no declared Prisma FK. |

### Database Lifecycle — Booking Use Case

The arrows show the order of operations in a consultation booking. The ER diagrams above show the foreign keys.

```mermaid
flowchart TD
    subgraph setup[Clinic configuration]
        direction TB
        clinic[Configure clinic and create resource] --> schedule[Set weekly schedule] --> generate[Generate slots]
    end
    subgraph booking[Patient booking]
        direction TB
        search[Search resources and availability] --> hold[Hold slot]
        hold --> draft[Create draft and upload documents] --> submit[Submit in one transaction]
    end
    subgraph visit[Review and visit]
        direction TB
        review[Review booking and documents] --> checkIn[Check in and add to queue]
        checkIn --> consult[Conduct consultation]
        consult --> publish[Publish visit summary]
    end
    setup --> booking --> visit
```

| Action                                  | Models                                                   | Database operations                                                                                           | Result                                                                                                                                                                                                                                             |
| --------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Configure clinic and create a resource  | `Clinic`, `Resource`                                     | SELECT, UPDATE clinic, INSERT resource                                                                        | The resource belongs to the configured clinic.                                                                                                                                                                                                     |
| Set schedule and generate slots         | `Resource`, `Clinic`, `Schedule`, `Slot`                 | SELECT, INSERT or UPDATE schedule, INSERT slots, DELETE obsolete slots when eligible                          | Weekly hours in the clinic’s time zone yield concrete `AVAILABLE` slots. Regeneration can remove obsolete future available slots with no booking history.                                                                                          |
| Search resources and check availability | `Resource`, `Clinic`, `Slot`                             | SELECT                                                                                                        | The patient sees filtered resources and slot times for the selected local date.                                                                                                                                                                    |
| Hold a slot                             | `Resource`, `Clinic`, `Schedule`, `Slot`, `Booking`      | SELECT, UPDATE slot                                                                                           | An eligible slot changes from `AVAILABLE` to `HELD` for five minutes with an owner, token and expiry.                                                                                                                                              |
| Attach the hold and upload documents    | `Slot`, `BookingHold`, `Booking`, `Document`             | SELECT, INSERT draft and document metadata, INSERT or UPDATE hold binding, DELETE stale binding when replaced | The `DRAFT` has no `slotId` yet. `BookingHold` binds the reservation to the draft. Uploaded documents start as `UPLOADED`.                                                                                                                         |
| Submit for review                       | `Booking`, `BookingHold`, `Resource`, `Slot`, `Document` | SELECT, UPDATE slot and booking                                                                               | Submission validates the hold and required uploads, links `Booking.slotId` and commits `HELD → BOOKED` and `DRAFT → SUBMITTED` together.                                                                                                           |
| Review booking and documents            | `Booking`, `Document`, `Slot`                            | SELECT, UPDATE booking or document, UPDATE slot when a rejection frees it                                     | Reception moves the booking to `IN_REVIEW`, then `APPROVED` or `REJECTED`. A correction marks the document `CORRECTION_REQUIRED`. A replacement updates its metadata and sets it to `PENDING_REVIEW` before reception can accept it as `APPROVED`. |
| Check in and enqueue                    | `Booking`, `Resource`, `QueueEntry`                      | SELECT, INSERT queue entry, UPDATE booking                                                                    | Check-in creates a `WAITING` entry and changes the booking from `APPROVED` to `IN_QUEUE` in one transaction.                                                                                                                                       |
| Call, start and record consultation     | `QueueEntry`, `Booking`, `Consultation`                  | SELECT, UPDATE queue and booking, INSERT or UPDATE consultation                                               | Calling changes the entry to `CALLED`. Starting puts both queue entry and booking in `IN_PROGRESS`. The doctor saves a versioned `DRAFT` report.                                                                                                   |
| Finalize and read the visit summary     | `Consultation`, `Booking`, `QueueEntry`, `Slot`          | SELECT, UPDATE consultation, queue entry and booking                                                          | The report enters `FINALIZING`. Once the queue entry and booking are `DONE`, the service sets it to `FINALIZED`. The patient reads the published summary for their own completed booking.                                                          |

- `Schedule.resourceId` and `Slot.resourceId` reference `Resource`. Weekly schedules determine which slots the service generates. Each slot belongs to a resource without a direct FK to a particular schedule row.
- `BookingHold.bookingId` and `BookingHold.slotId` reference the draft booking and reserved slot. The submission service checks `Booking.resourceId` against the slot’s resource and sets the actual `Booking.slotId` FK on success.
- `Document.bookingId`, `QueueEntry.bookingId` and `Consultation.bookingId` reference `Booking`. A booking can have several documents, one queue entry and one consultation. `QueueEntry.resourceId` also references the resource.
- MinIO stores the document bytes. PostgreSQL stores the object key in `Document.fileUrl`, along with the filename, MIME type, review state and booking association.

[Slot generation](backend/src/slot-generation/slot-generation.service.ts) · [Draft binding](backend/src/booking/booking-holds.service.ts) · [Document operations](backend/src/documents/documents.service.ts) · [Booking transitions](backend/src/booking/booking-lifecycle.service.ts) · [Queue operations](backend/src/reception/queue.service.ts) · [Report publication](backend/src/doctor/doctor.service.ts)

## Technical workflows

### Reserve a slot and submit a booking

Slot generation converts a weekly schedule in the clinic's time zone into concrete intervals of the resource's service duration. A hold on a future available slot lasts five minutes. The patient can release it with the matching token. Expired holds are recoverable on the next claim and by a cleanup job every minute.

```mermaid
sequenceDiagram
    actor P as Patient
    participant S as SlotsService
    participant B as BookingSubmissionService
    participant DB as PostgreSQL
    P->>S: Request a temporary hold
    S->>DB: Claim available slot as HELD
    S-->>P: Return hold token and expiry
    Note over P,B: Patient binds hold to draft and uploads documents
    P->>B: Submit draft with slot ID and token
    B->>DB: Begin and lock booking
    B->>DB: Check draft, files and hold
    alt Validation and updates succeed
        B->>S: confirmForBooking in same transaction
        S->>DB: Slot HELD → BOOKED
        B->>DB: Link slot, DRAFT → SUBMITTED
        B->>DB: Commit both updates
        B-->>P: Submitted for review
    else Validation or update fails
        B->>DB: Roll back the transaction
        B-->>P: Return validation or conflict error
    end
```

The draft binding stores a SHA-256 hash of the token. Confirmation checks the owner, resource, token, expiry and slot state. A failed submission cannot commit just the slot change. On cancellation or rejection, `restoreForBooking` can reopen a future booked slot when no other active booking still uses it. [Slot generation](backend/src/slot-generation/slot-generation.service.ts) · [Hold and confirmation](backend/src/slots/slots.service.ts) · [Submission transaction](backend/src/booking/booking-submission.service.ts)

### Review, check-in and publication

A consultation requires an identity document; a machine booking also requires a referral. Reception can review files, request a correction with a reason, approve the appointment or reject it. A replacement goes back to review. Check-in creates the queue entry for the approved visit. The doctor calls and starts the visit, edits a versioned report and finalizes it. The patient summary requires both a completed booking and a finalized consultation. The patient sees the published fields; private clinical working notes stay in the doctor workflow. [Document requirements](backend/src/documents/requirements.service.ts) · [Queue operations](backend/src/reception/queue.service.ts) · [Report publication](backend/src/doctor/doctor.service.ts)

### Identity and live delivery

NestJS verifies the access token and checks roles, configured grants and relevant ownership or staff assignment. A role selects a workspace; API checks decide which records and actions the account can use. Passwords use Argon2. Enabled 2FA creates a user- and purpose-bound email challenge with expiry, attempt tracking and one-time use.

Socket.IO verifies the handshake and uses authorized rooms for appointment chat, queue changes and user-specific updates. Reconnecting clients can reload current state and chat history. Friend presence follows authenticated connections across tabs. Accepted friends see the display name, avatar, membership and connection dates, and online status. Friendship grants no access to appointments or documents. [Shared gateway](backend/src/gateway/app.gateway.ts) · [Appointment chat](backend/src/reception/chat.gateway.ts) · [Friend profile access](backend/src/users/circle.service.ts)

## Features list

| Workspace                            | What a user can do                                                                                                                                                                   | Contributors                                                  |
| ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------- |
| Public                               | Read the landing page, Privacy Policy and Terms; choose a language; use error-page navigation.                                                                                       | yaboukir, sojammal                                            |
| Authentication                       | Register, sign in with a password or configured OAuth provider, refresh a session, log out, enable or disable email 2FA.                                                             | adechaji; sojammal on localized emails                        |
| Patient · Find Care and booking      | Search doctors and machines, filter and sort, inspect availability, hold a slot, save a draft, attach files and submit.                                                              | sojammal, ael-gady                                            |
| Patient · dashboard and appointments | Track drafts and upcoming visits, view approval or rejection, cancel eligible bookings, replace requested documents and read published summaries.                                    | ael-gady; yaboukir on summaries                               |
| Patient · communication              | Chat with reception about a booking, follow queue updates, and see a compact friends preview.                                                                                        | obouftou, ael-gady, yaboukir                                  |
| Reception · review                   | Open the inbox, inspect a booking, preview or download its documents, request corrections and approve or reject with a reason.                                                       | obouftou, ael-gady; sojammal on preview integration           |
| Reception · operations               | Use the arrivals desk, check in patients, follow resource queues, exchange appointment messages and inspect visits and patients within the permitted scope.                          | obouftou; yaboukir on live delivery                           |
| Doctor                               | Navigate the schedule, open assigned visits, call/start consultations, edit and finalize reports, inspect consultation history and permitted patient records.                        | yaboukir; obouftou on queue transitions                       |
| Admin · clinic and capacity          | Manage clinic settings and staff membership, assign a doctor resource, manage resource status, edit weekly schedules and generate slots.                                             | sojammal                                                      |
| Admin · users and roles              | View and edit accounts, delete eligible users, assign or remove roles and change role permissions.                                                                                   | adechaji, sojammal                                            |
| Admin · operations and analytics     | Inspect clinic operations and trends, select resource and dates, inspect chart values and download CSV or JSON.                                                                      | yaboukir; domain contributors supply booking and queue events |
| Shared · profile and friends         | Edit a profile or avatar, use a default avatar, invite by Account ID, accept/decline/cancel, list or remove friends, view a safe profile and see presence.                           | adechaji, sojammal, yaboukir                                  |
| Shared · interface and notifications | Read personal alerts and follow their links; switch languages, layout direction and theme. Shared forms, upload controls, status indicators and empty states work across workspaces. | yaboukir, sojammal; all workspace owners on integration       |

[Workspace routes](frontend/src/app/routes.tsx) · [Admin routes](frontend/src/app/admin/admin.routes.ts) · [Shared components](frontend/src/components/ui)

## Official modules

The team selected the following modules from **ft_transcendence v21.2**, Chapters IV.1–IV.3 and IV.8. Each row gives the reason for the choice and a demonstration grounded in the implementation. Points are potential evaluation credit.

| Subject module                                                                                                                                | Type · points | Why it belongs here and what to demonstrate                                                                                                                                                                                                           | Contributors                                                             |
| --------------------------------------------------------------------------------------------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| Use a framework for both the frontend and backend                                                                                             | Major · 2     | The four workspaces need common routing and consistent APIs. Follow a React booking form into its NestJS controller and service.                                                                                                                      | All five                                                                 |
| Implement real-time features using WebSockets or similar technology                                                                           | Major · 2     | Staff and patients need the same current visit state. Exchange chat across browsers, advance a queue, reconnect and recover its latest state.                                                                                                         | obouftou, yaboukir, ael-gady                                             |
| Allow users to interact with other users                                                                                                      | Major · 2     | Patients need reception communication and a private way to recognize trusted contacts. Exchange appointment messages; invite, accept, list and remove a friend; view the accepted friend's profile.                                                   | obouftou, sojammal, yaboukir, adechaji                                   |
| Use an ORM for the database                                                                                                                   | Minor · 1     | Shared relations and transactions span domains. Follow a Prisma booking query and its migration-backed relations.                                                                                                                                     | All five                                                                 |
| A complete notification system for all creation, update and deletion actions                                                                  | Minor · 1     | Users need a record of meaningful changes. Show create/update/delete action confirmations, a document correction, a live alert and persisted read state.                                                                                              | yaboukir, ael-gady, obouftou, adechaji                                   |
| Custom-made design system with reusable components, including a proper color palette, typography, and icons (minimum: 10 reusable components) | Minor · 1     | Staff and patient views need a common visual language. Compare SButton, SAvatar, SToast, AppCard, EmptyState, FileUpload, FormField, InlineState, LiveIndicator, QueuePosition, StatusBadge and WizardStepper with the shared colors, type and icons. | yaboukir, sojammal; workspace owners                                     |
| Implement advanced search functionality with filters, sorting, and pagination                                                                 | Minor · 1     | Patients need to find an appropriate resource. Search by name, filter by resource type/status, sort by name or service duration and change page.                                                                                                      | sojammal, ael-gady                                                       |
| File upload and management system                                                                                                             | Minor · 1     | Reception needs readable supporting documents. Upload PDF, JPEG, PNG or DOCX (10 MiB per file); show client checks, server size/content validation, progress, authorized preview/download, replacement and deletion.                                  | ael-gady, obouftou, sojammal                                             |
| Support for multiple languages (at least 3 languages)                                                                                         | Minor · 1     | Patients and staff use English, French and Arabic. Switch language, refresh, inspect translated workspaces and receive a localized 2FA email.                                                                                                         | yaboukir, sojammal, ael-gady, adechaji, obouftou                         |
| Right-to-left (RTL) language support                                                                                                          | Minor · 1     | Arabic needs directional layout as well as translation. Switch between Arabic and French or English and inspect menus, drawers, forms and calendar arrows on mobile and desktop.                                                                      | yaboukir, sojammal; workspace owners                                     |
| Standard user management and authentication                                                                                                   | Major · 2     | Users need an identifiable account. Edit the personal profile, upload or clear an avatar, open the profile page and observe a friend's presence change on their last disconnect.                                                                      | adechaji, sojammal, yaboukir                                             |
| Implement remote authentication with OAuth 2.0 (Google, GitHub, 42, etc.)                                                                     | Minor · 1     | A patient can sign in with an existing provider identity. Demonstrate Google consent, callback and the resulting application session with a configured client.                                                                                        | adechaji                                                                 |
| Advanced permissions system                                                                                                                   | Major · 2     | Clinical and administrative operations need different grants. Show user edit/delete, role management, role-specific views and a resource edit denied after revoking its grant.                                                                        | adechaji, sojammal; ael-gady, obouftou and yaboukir on protected domains |
| Implement a complete 2FA (Two-Factor Authentication) system for the users                                                                     | Minor · 1     | A user can require another proof of identity. Enable 2FA, perform a challenged login with the emailed code, then disable it through verification.                                                                                                     | adechaji; sojammal on email localization                                 |
| Advanced analytics dashboard with data visualization                                                                                          | Major · 2     | Administrators need to see changes in demand. Inspect an interactive trend, submit a booking in another session, observe the automatic update, apply custom dates/resource filters and export the filtered data.                                      | yaboukir; ael-gady and obouftou on source workflows                      |

The notification system stores confirmations for configured create, update and delete actions and alerts relevant users about clinical events. Friendship changes refresh both participants’ views over Socket.IO and have no persistent inbox entry. [Mutation coverage](backend/src/notifications/mutation-notifications.interceptor.ts) · [Friend endpoints](backend/src/users/circle.controller.ts)

| Category               | Calculation                 | Points |
| ---------------------- | --------------------------- | -----: |
| Major modules          | 6 × 2                       |     12 |
| Minor modules          | 9 × 1                       |      9 |
| Total selected         | 15 distinct selections      | **21** |
| Required minimum       | Fully validated modules     |     14 |
| Maximum bonus          | Beyond the required minimum |      5 |
| Maximum credited total | 14 + 5                      | **19** |

Evaluators award points for complete, demonstrated modules. The shared friend model supports both user Majors, which also have separate chat/profile and profile-management/presence requirements. The dashboard counts once as Advanced Analytics. Booking transactions and clinical orchestration are implementation details of the product and carry no separate custom-module claim.

## Individual contributions

### adechaji

Built password and OAuth sign-in, refresh sessions, profile and avatar management, Admin user management and role-based access. Kept enabled 2FA in the OAuth flow by requiring the application’s expiring, single-use email challenge before issuing a full session. [Authentication](backend/src/auth) · [Users](backend/src/users) · [Permissions](backend/src/rbac) · [Profile UI](frontend/src/app/profile)

### sojammal

Built clinic, staff and resource management, weekly scheduling, slot generation, search and reservation holds. Used serializable transactions and conditional updates to prevent competing patients from holding the same slot. Also implemented friendship records and endpoints, integrated permission-aware Admin screens, contributed to the Figma design and standardized empty states and upload controls. [Clinic](backend/src/clinics) · [Slots](backend/src/slots) · [Admin](frontend/src/app/admin)

### ael-gady

Built the patient dashboard, drafts, submission and appointment and document views. Coordinated booking and slot writes in one transaction and added per-service document requirements. Integrated the review workflow so replacement documents return to reception and patients can see why a booking was rejected. [Booking](backend/src/booking) · [Documents](backend/src/documents) · [Patient dashboard](frontend/src/app/dashboard)

### obouftou

Built reception review, patient messaging, arrivals, check-in and queue operations. Scoped conversations to bookings and used a partial unique index to keep concurrent first messages in the same open conversation. Connected review decisions and queue changes to patient and doctor updates. [Reception backend](backend/src/reception) · [Reception workspace](frontend/src/app/reception)

### yaboukir

Built the Doctor workspace, consultation reports and visit summaries. Integrated Socket.IO, analytics, notifications, translations, RTL, shared design components and Docker deployment. Added the friends interface and presence, tracking authenticated connections across tabs so closing one tab keeps the user online while another is connected. [Doctor](backend/src/doctor) · [Gateway](backend/src/gateway) · [Analytics](backend/src/analytics)

## License

Copyright (c) 2026 adechaji, sojammal, ael-gady, obouftou and yaboukir. **All rights reserved.** SEHATY is not open source. Reuse, modification and redistribution of our original work require prior written permission, subject to applicable law and the hosting platform's terms. Third-party components retain their own licenses. See [LICENSE](LICENSE). For permission requests, contact [sehatytrance@gmail.com](mailto:sehatytrance@gmail.com).

## Resources

| Topic                    | Reference                                                                                                                                                                                                      |
| ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Evaluation               | 42 ft_transcendence v21.2, Chapters II (team roles), IV (modules), VI (README) and VII (bonus credit).                                                                                                         |
| Interface and languages  | [SEHATY design in Figma](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ) · [React](https://react.dev/) · [i18next](https://www.i18next.com/)                                                              |
| Backend and persistence  | [NestJS](https://docs.nestjs.com/) · [Prisma transactions](https://www.prisma.io/docs/orm/prisma-client/queries/transactions) · [PostgreSQL concurrency control](https://www.postgresql.org/docs/16/mvcc.html) |
| Connections and identity | [Socket.IO](https://socket.io/docs/v4/) · [Google OAuth for web-server applications](https://developers.google.com/identity/protocols/oauth2/web-server)                                                       |
| Deployment               | [Docker Compose](https://docs.docker.com/compose/) · [nginx WebSocket proxying](https://nginx.org/en/docs/http/websocket.html)                                                                                 |

**AI usage.** We used Claude and Codex as learning and development assistants. They helped us understand unfamiliar technologies, analyze problems, brainstorm business logic, explore architectural choices, debug issues using official documentation.

Codex also helped draft and organize this README. The team reviewed and adapted AI-assisted work to match SEHATY’s requirements and design decisions.

<p align="center">
  <img src="frontend/src/assets/landing/signature-en.svg" alt="SEHATY" width="100%">
</p>

