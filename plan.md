# Dev 4 Plan — Reception, Chat & Live Queue

*A build-and-study plan for the hardest module in the clinic booking system, mapped onto the project's 10-week timeline.*

---

## 0. Why this module is the hard one (and the valuable one)

Auth is well-trodden CRUD-with-tokens. Catalog and search are filtered lists. Your module is different — it's the only one with:

- **Real concurrency** — two receptionists, a kiosk, and a doctor console can all touch the same queue at once.
- **Real-time consistency** — chat messages and queue positions must never be lost, duplicated, or shown stale.
- **An actual algorithm** — ETA isn't a lookup, it's an estimation problem.

That's exactly what makes it the best module to learn from. Everything below is written to make you *defend* your design decisions, not just ship working code.

---

## 1. Your scope, precisely

| Piece | What you own |
|---|---|
| Reception validation chat | `ChatSession`, `ChatMessage`, `WS /chat/:bookingId`, `GET /reviews/next`, `POST /reviews/:id/action` |
| Live queue & ETA | `QueueEntry`, `WS /queue/:resourceId`, `POST /checkin`, `POST /appointments/:id/route`, `POST /appointments/:id/complete` |
| Frontend | `/reception`, `/doctor`, `/kiosk` |
| Shared | The booking state transitions `IN_REVIEW → APPROVED/REJECTED` and `APPROVED → IN_QUEUE → IN_PROGRESS → DONE` |

You depend on Dev 3 (a `SUBMITTED` booking with documents) and hand off to Dev 5's shared WebSocket gateway infrastructure and notification triggers. You don't own auth or resource/slot data — you consume them read-only.

---

## 2. Core design decisions (do these before you write feature code)

### 2.1 Treat the booking lifecycle as an explicit state machine — not a status column with `if`s

The moment you write `if (booking.status === 'IN_REVIEW')` scattered across three route handlers, you've built an implicit state machine that nobody can see or test as a whole. Instead:

- Write down the transition table once: `{from, to, guard, sideEffects}[]`.
- A single `transition(booking, event)` function is the *only* place status ever changes. Every route calls it; nothing writes `status` directly.
- Invalid transitions throw a typed error (`InvalidTransitionError`) → HTTP 409, not a silent no-op and not a 500.
- Decide idempotency deliberately: is `POST /reviews/:id/action` with `approve` on an already-approved booking a no-op (200) or a conflict (409)? Pick one and document it — this exact question comes up in every real ticketing/approval system.
- Draw the diagram in Mermaid *before* coding it. If you can't draw it cleanly, the model is wrong.
- Test the transition table exhaustively: for every state, assert which events are accepted and which are rejected. This is cheap to write and it's the test suite that actually proves your core logic is correct — much more valuable than a handful of happy-path integration tests.

This single habit — a table-driven FSM with rejection of invalid transitions — is one of the clearest "this person thinks like a senior engineer" signals you can put in front of an evaluator.

### 2.2 Chat: design for reliability, not just `socket.emit`

The naive version (`socket.on('message', () => socket.broadcast.emit(...))`) loses messages on a crash, on a reconnect, and on a page refresh. Senior version:

- **Persist-then-broadcast.** Write the `ChatMessage` row first (in a transaction), then emit. Never emit-then-persist — if the process dies between the two, the message existed for online clients but not for anyone reconnecting.
- **Room per booking.** `socket.join('booking:' + bookingId)`. Authorize on connect: verify the JWT in the handshake, then check the connecting user is either the patient on that booking or the assigned receptionist — reject the socket otherwise.
- **Reconnection replay.** Client sends `lastSeenMessageId` on connect/rejoin; server queries `ChatMessage` since that id and replays the gap over the socket (or a REST call) before live events resume. This is what makes the chat feel solid instead of "sometimes messages just don't show up."
- **Typing indicators are ephemeral** — emit them directly, never persist them.
- **A receptionist may have multiple tabs open.** Broadcast to a per-user room too (`user:' + userId`), not just the booking room, so all their sessions stay in sync.
- Add a lightweight `kind` field to `ChatMessage` (`text | doc_request | system`) so "please upload your ID" and "booking approved" can render differently from free text — cheap now, painful to retrofit later.

### 2.3 Live queue & ETA — the interesting algorithmic core

This is where you can go from "it works" to "I can explain why this is correct under concurrency," which is the actual senior-level bar.

**Concurrency control.** Multiple actors (receptionist approving → enqueue, kiosk check-in, doctor completing → dequeue) can touch the same resource's queue simultaneously. Don't let two concurrent requests both read "3 people ahead of me" and both write position 4. Options, cheapest first:
1. Wrap every queue mutation in a DB transaction and lock the resource row (`SELECT ... FOR UPDATE` on the `Resource` row) before reading/writing `QueueEntry` rows for it.
2. If your backend is a single process (true for the MVP), a per-resource in-memory mutex (a `Map<resourceId, Promise>` you chain onto) is simpler and works — just be honest in your defense that this doesn't survive horizontal scaling, and that's *why* option 1 is the real answer.

**Recompute positions as a whole, don't patch them.** On any mutation (enqueue, complete, no-show, manual reorder), recompute the full ordered list for that resource and re-broadcast it as a snapshot to the resource's room. Trying to send incremental deltas ("patient X moved from 4 to 3") is more efficient in theory and much easier to get subtly wrong in practice — at clinic scale (tens of people, not thousands) a full snapshot is the pragmatic senior choice, not the naive one.

**ETA — three tiers of ambition, pick based on time left:**
- *Tier 1 (must-have):* `eta = position_ahead × resource.avg_service_min`. Ship this first, always.
- *Tier 2 (do this if you have a week):* stop treating `avg_service_min` as static. After each completed appointment, update it with an exponential moving average: `avg = avg + α × (actual_duration - avg)` with `α ≈ 0.2`. Now the ETA adapts to how today is actually going, which is a genuinely better product and a one-paragraph explanation in your defense.
- *Tier 3 (stretch, strong defense flex):* if a resource type has multiple doctors in parallel (a "general doctor" pool, not a single machine), the naive single-server formula undercounts throughput. Look up the M/M/c queueing intuition — you don't need the full formula, just the idea that with *c* parallel servers, expected wait is roughly the single-server wait divided by *c*, adjusted for utilization. Present the ETA as a **range**, not a false-precision single number — this is also better UX and easy to justify.

**Why this order matters:** Tier 1 is required for the "milestone: live queue works end to end" checkpoint in week 7. Tiers 2–3 are what turn a working feature into something worth talking about at evaluation.

### 2.4 QR check-in security

- `qr_token` must not be a guessable or sequential id. Generate a signed, booking-scoped token (JWT with a short-ish expiry, or a random opaque token stored on the booking) at approval time.
- `POST /checkin` must be **idempotent** — scanning the same QR twice must not double-enqueue. Check current status before transitioning; if already `IN_QUEUE`, return the existing queue position instead of erroring or duplicating.
- The kiosk is a public, unauthenticated physical device. It should only ever be able to submit a token and receive a minimal confirmation — never expose other booking or patient data through that endpoint.

### 2.5 Observability and testing mindset

- Give every booking a stable correlation id and log chat + queue events against it. When something breaks during a live demo, "grep the booking id" should tell you exactly what happened.
- Load-test the WebSocket queue broadcast at a small scale (a script with `k6` or `artillery`'s Socket.IO plugin simulating ~20–30 concurrent clients on one resource room) — proving you thought about load, even briefly, is a strong defense point and takes an afternoon.
- Your state-machine transition tests are your first-class test suite; integration tests for chat/queue come second.

---

## 3. Common pitfalls to avoid

- Storing `position` as a column that's set once and never recomputed → it silently goes stale the moment anything else in the queue changes.
- Mixing chat-broadcast logic and notification-broadcast logic in the same handler — keep Dev 5's notification triggers as a *listener* on your domain events, not code you inline.
- Putting FSM transition logic inside HTTP controllers — it belongs in a standalone service/module you can unit test without spinning up Express/Nest routing.
- Doing heavy computation (EMA recalculation, position resort) synchronously inside a socket event handler on the shared event loop for large payloads — keep it cheap, or move it off the hot path if it grows.
- Trusting the kiosk's QR payload without verifying a signature — a copied or guessed token becomes a way to fake a check-in.

---

## 4. Week-by-week plan

Aligned to the project's own 10-week timeline. Early weeks look light on "your" work because Dev 1/Dev 2 are building auth and catalog first — use that time to prepare so you're not starting from zero when the real dependencies land.

### Week 0 — Foundation (whole team)
- [ ] **Study:** Socket.IO fundamentals — rooms, namespaces, authenticating a socket during handshake.
- [ ] **Study:** finite state machines / statecharts as a concept (you don't need a library, just the mental model of states + guarded transitions).
- [ ] **Build:** draw the full booking lifecycle as a Mermaid state diagram, covering every state you touch.
- [ ] **Build:** draft the Prisma models for `ChatSession`, `ChatMessage`, `QueueEntry`.
- [ ] **Build:** agree on a mocked WS contract (`/chat/:bookingId`, `/queue/:resourceId` payload shapes) with Dev 5 and Dev 3 so they can integrate against your interface before your backend is real.
- **Deliverable:** state diagram + schema draft + mocked contract doc.

### Weeks 1–2 — while Dev 1/Dev 2 build auth + catalog
- [ ] **Study:** the transactional outbox pattern (why "persist, then emit" beats "emit, then persist").
- [ ] **Study:** Postgres explicit locking — `SELECT ... FOR UPDATE`, advisory locks.
- [ ] **Build:** the FSM module — transition table, guard functions, `InvalidTransitionError` — fully table-driven-tested against an in-memory booking object (no DB, no HTTP yet).
- [ ] **Build:** skeleton `/reception`, `/doctor`, `/kiosk` pages against fake data.
- [ ] **Build:** wire the Socket.IO gateway skeleton with Dev 5 — confirm the `/chat` and `/queue` namespaces exist and auth on handshake works.
- **Deliverable:** FSM module with full transition-table test coverage; three page shells rendering fake data.

### Weeks 3–5 — Booking + Validation (project milestone: "a booking goes from upload to approved")
- [ ] **Study:** Socket.IO reconnection and message-replay patterns.
- [ ] **Build:** `ChatSession`/`ChatMessage` backend — persist-then-broadcast, room-per-booking, socket auth guard.
- [ ] **Build:** reception console — live inbox of `IN_REVIEW` bookings (`GET /reviews/next`), chat window, approve/reject buttons wired through the FSM (optimistic UI update, rollback on 409).
- [ ] **Build:** the `doc_request` message kind for "please upload X" flows.
- [ ] **Build:** reconnection replay — demo it by refreshing mid-chat and confirming no messages are lost.
- **Deliverable:** working chat with visible reconnection/replay; approve/reject correctly rejecting invalid transitions.

### Weeks 6–7 — Execution (project milestone: "the live queue works end to end")
- [ ] **Study:** the EMA formula for adaptive averages; just enough queueing-theory intuition for the multi-server case (Tier 3, optional).
- [ ] **Build:** signed, idempotent `POST /checkin`; kiosk page.
- [ ] **Build:** queue enqueue/dequeue with per-resource locking (transaction + row lock, or in-memory mutex documented as an MVP limitation).
- [ ] **Build:** ETA calculator, Tier 1 minimum, Tier 2 if time allows.
- [ ] **Build:** doctor console — call next, mark in-progress, mark complete → triggers recompute + broadcast.
- **Deliverable:** a multi-tab demo — three simulated patients watch their position/ETA update live as the doctor completes appointments ahead of them.

### Weeks 8–9 — Accessibility + polish
- [ ] **Study:** basic WS load testing (k6 or artillery's socket.io plugin); structured logging with correlation ids.
- [ ] **Build:** i18n/RTL pass on your three pages (coordinate with Dev 5).
- [ ] **Build:** Tier 3 ETA range if not already done.
- [ ] **Build:** a short load-test script proving the queue broadcast holds under ~20–30 simulated clients.
- [ ] **Build:** harden edge cases — double check-in, concurrent double-approve, kiosk scanning an expired token.
- **Deliverable:** passing load-test script + edge-case tests.

### Week 10 — Hardening + defense
- [ ] Prepare a live demo script specific to your module: state diagram → chat reconnection resilience → queue concurrency handling → ETA logic.
- [ ] Rehearse the *why* behind each decision above — that's what separates "it works" from a strong defense.

---

## 5. What you'll be able to say you learned

- Designing and exhaustively testing a finite state machine for a real business process.
- Real-time system design: authenticated rooms, reconnection/replay, persist-then-broadcast.
- Concurrency control in a relational database (row locks, transactions) under simultaneous writers.
- Applying basic queueing theory and adaptive averaging to a real scheduling problem.
- Observability practices — correlation ids, targeted load testing — applied at a scale that's actually achievable in a student project.

---

## 6. Where to look things up

No specific links here since they age — search for these when you hit each topic:
- Socket.IO docs: rooms, namespaces, middleware/auth on handshake.
- Postgres docs: explicit locking (`SELECT ... FOR UPDATE`), advisory locks.
- "Transactional outbox pattern" — any general software-architecture writeup.
- XState docs, if you want a formal state-chart library instead of hand-rolling the transition table (optional — hand-rolled is often clearer for a state set this small).
- M/M/1 and M/M/c queue intuition — a short primer is enough, you don't need the full derivation.
- k6 or Artillery's Socket.IO plugin docs, for the load test script.
