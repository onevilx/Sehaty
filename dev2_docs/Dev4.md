# Dev 4 — Reception, Chat & Live Queue — Full Build Guide

> **Your mission:** the live heart of the app. A receptionist validates a booking in real-time chat, the patient checks in with a QR, and everyone watches a live queue with a live ETA.
> **You own:** the reception review + validation chat, booking approval/rejection, QR check-in (kiosk), the live queue + ETA, and the doctor's consult/route screen.
> **Points you earn for the team:** Real-time WebSockets (Major, 2) — *shared with Dev 5's gateway* · Users interact with users / the chat (Major, 2). = the two hardest majors.
> **This is the hardest module.** Start learning WebSockets in Week 0. Don't leave real-time for the end.

---

## 0. Where you sit in the team (30-second map)

```
   Dev 3 gives YOU: the SUBMITTED booking + its documents (to review)
                    + a status endpoint you call to APPROVE / REJECT / move to queue
   Dev 2 gives YOU: resource info — avg_service_min + status (for the ETA + pausing broken machines)
   Dev 1 gives YOU: the RECEPTIONIST / DOCTOR role checks
   Dev 5 gives YOU: the shared WebSocket gateway (you are its #1 user) + design system + i18n

   YOU (Dev 4)  →  call Dev 3 to change booking status
                →  emit events to Dev 5 (queue moved, patient called) so it notifies + broadcasts
```

**Golden rule:** you do **not** write to Dev 3's `bookings` table. You call their `PATCH /booking/:id/status`. You own the *workflow*; they own the *table*.

---

## 1. What you OWN

### Your database tables
`chat_sessions`, `chat_messages`, `queue_entries`.

### Your backend endpoints
```
GET  /reviews/next                 (next booking waiting for review)
POST /reviews/:id/action           (approve | reject → calls Dev 3's status endpoint)
WS   /chat/:bookingId              (live validation chat)
POST /checkin                      (QR scan at the kiosk → enter queue)
POST /appointments/:id/route       (doctor sends patient to a machine/another doctor)
POST /appointments/:id/complete    (doctor finishes → next patient)
WS   /queue/:resourceId            (live queue + position + ETA)
```

### Your frontend pages
`/reception` (review list + chat), `/doctor` (live queue + consult + route), `/kiosk` (QR check-in screen), and the **live queue board**.

---

## 2. What you NEED from other devs (your inputs)

| From | What | While you wait, do this |
|---|---|---|
| **Dev 3** | `GET /booking/:id` + documents; `PATCH /booking/:id/status` | Mock a submitted booking + 2 fake documents; mock the status endpoint as a console.log. |
| **Dev 2** | Resource `avg_service_min` + `status` | Hard-code `avg_service_min = 12` and `status = ONLINE` while building the ETA. |
| **Dev 1** | `@Roles('receptionist')` / `@Roles('doctor')` guards | Fake guard locally. |
| **Dev 5** | The **shared WebSocket gateway** (`emitToRoom`, `useSocket()`) | This is your biggest dependency. In Week 0, build a *tiny* Socket.IO echo demo yourself so you understand it, then switch to Dev 5's shared gateway when ready. |

---

## 3. What you PROVIDE to other devs (your outputs — the contracts)

### 3.1 Status changes → Dev 3
You never touch their table. After a decision you call:
```
PATCH /booking/:id/status   { "status": "APPROVED" }   // or REJECTED, IN_QUEUE, IN_PROGRESS, DONE
```
Agree the legal transitions with Dev 3 in Week 0. **You set:** `IN_REVIEW`, `APPROVED`, `REJECTED`, `IN_QUEUE`, `IN_PROGRESS`, `DONE`.

### 3.2 Events → Dev 5 (notifications + live push)
Emit internal events Dev 5 listens for:
```json
{ "type": "queue.moved",    "user_id": "...", "booking_id": "bk-1", "resource_id": "res-1", "position": 3 }
{ "type": "patient.called", "user_id": "...", "booking_id": "bk-1", "resource_id": "res-1" }
{ "type": "booking.approved", "user_id": "...", "booking_id": "bk-1" }
```
Dev 5 turns these into a notification *and* a live WebSocket push. You just fire the event.

### 3.3 The live ETA → the patient's `/booking/[id]` page (Dev 3's page)
You compute ETA and broadcast it over the `resource:<id>` and `user:<id>` rooms. Dev 3's booking-detail page and your queue board both subscribe and display it. **ETA formula:** `ETA = queue_position × resource.avg_service_min`, recalculated on every queue change.

---

## 4. Pages — screen by screen

| Page | Route | Who sees it | What's on it | Uses |
|---|---|---|---|---|
| Reception console | `/reception` | Receptionist | list of bookings awaiting review, ordered by time; open one → **live chat** + document viewer + **Approve / Reject** | `GET /reviews/next`, `WS /chat/:id`, `POST /reviews/:id/action` |
| Doctor screen | `/doctor` | Doctor | their live queue; call next patient; consult; **route** to machine/doctor; **complete** | `WS /queue/:resourceId`, `/appointments/:id/route\|complete` |
| Kiosk | `/kiosk` | Public device at the door | scan QR → confirm → "you're in the queue, position N" | `POST /checkin` |
| Queue board | inside `/doctor` + patient's `/booking/[id]` | Staff + patient | live positions + ETA updating in real time | `WS /queue/:resourceId` |

---

## 5. How the two real-time features work

### 5.1 Validation chat (`WS /chat/:bookingId`)
1. Patient finishes uploading → a `chat_session` opens, joined by a receptionist.
2. Messages flow both ways over WebSocket and are saved in `chat_messages`.
3. If a document is missing, the receptionist just asks in chat; the patient re-uploads (Dev 3's upload).
4. Two final buttons: **Approve** (→ status APPROVED, patient cleared) or **Reject** (→ REJECTED + reason).
5. **Edge case:** patient silent ~5 min → session flagged idle → receptionist keeps waiting or closes it (patient resumes later). Keep this simple.

### 5.2 Live queue + ETA (`WS /queue/:resourceId`)
1. QR check-in creates a `queue_entry` with a position.
2. When a doctor completes a patient, everyone behind moves up one; you recompute positions + ETAs and broadcast to the `resource:<id>` room.
3. Each patient also gets their personal ETA in their `user:<id>` room.
4. If Dev 2's resource goes `BROKEN`, pause that queue and notify waiting patients.

---

## 6. Your database tables in detail

```
chat_sessions: id, booking_id (Dev 3), receptionist_id (Dev 1 user),
               status('OPEN'|'IDLE'|'CLOSED'), opened_at
chat_messages: id, session_id→chat_sessions, sender_id (Dev 1 user), text, sent_at
queue_entries: id, booking_id (Dev 3), resource_id (Dev 2), position,
               status('WAITING'|'CALLED'|'IN_PROGRESS'|'DONE'), enqueued_at
```

---

## 7. Your build order (personal checklist)

**Week 0 (critical for you):**
- [ ] Learn Socket.IO with a tiny echo demo. **Do not skip this.**
- [ ] Agree the status contract with **Dev 3** and the gateway interface with **Dev 5**.
- [ ] Prisma models for your 3 tables.

**Weeks 3–5 (Booking + Validation):**
- [ ] `GET /reviews/next` + reception list.
- [ ] Validation chat over WebSocket (send/receive/persist).
- [ ] Approve/Reject → call Dev 3's status endpoint.
- [ ] **Milestone: a submitted booking gets approved in a live chat.**

**Weeks 6–7 (Execution + Insights):**
- [ ] QR check-in (`/kiosk`) → `queue_entry`.
- [ ] Live queue board + ETA recalculation + broadcast.
- [ ] Doctor route/complete flow.
- [ ] **Milestone: the live queue runs end to end.**

**Weeks 8–9:** reconnection handling, idle-chat edge case, i18n/RTL on your screens.

---

## 8. ⚠️ Risk to raise with the team: the "friends system"

The **"users interact with users" major** officially asks for chat **+ profiles + a friends system**. Your validation chat covers the chat cleanly, and profiles are Dev 1's — but a **friends system doesn't fit a hospital app**. Before the team locks scope, confirm with your evaluators / peers how you'll satisfy this. Lightest honest options to discuss: treat patient↔staff messaging + a staff directory as the "interaction," or add a minimal "favorite doctors" list. **Flag this early — it's the shakiest of the six majors and it affects whether the 22-point plan holds.**

## 9. Beginner tips & gotchas

- **WebSockets are the thing to learn first, not last.** The whole module fails if real-time isn't solid at eval. Handle connect, disconnect, and **reconnect** gracefully — evaluators unplug the network to test this.
- **Use Dev 5's shared gateway**, don't build your own second WebSocket server — one gateway, many rooms.
- **Rooms keep it simple:** `resource:<id>` for a queue, `user:<id>` for one person. Broadcast to a room, not to everyone.
- **Recompute, don't guess ETA.** On every queue change, recalc positions × avg service time and push.
- **Don't write Dev 3's `bookings` table.** Call their endpoint. This one discipline prevents a whole class of bugs.

## 10. Definition of done (your part)
A receptionist reviews a booking in live chat and approves/rejects it; an approved patient checks in by QR and appears in a live queue whose positions and ETAs update in real time across all connected screens; a doctor calls, routes, and completes patients. When two browsers see the queue move at the same moment without refreshing, you're done.