# Dev3: who calls what, and when

**Blue = functions you use. Green = functions you provide. Purple = events. Orange = work still needed.**

`[USE D2/D4/D5]` identifies the provider. `[YOU D3]` identifies your functions.
`[build]` means proposed function/connection; agree its final signature.
Browser calls use HTTP. Backend modules call injected services.
`tx` means the same database transaction, not a separate HTTP request.
Export your Booking/document services; Dev4/Dev5 import their module and inject
them to call the green functions below. This wiring is still to build.

**Dev2 status (2026-10-23, current branch; merge/wiring still required):**

| Dependency | Status |
| --- | --- |
| Resource/Slot reads, hold/release, expired-hold cleanup | Built |
| `confirmForBooking(tx, slotId, resourceId, patientId, holdToken)` | Built; Dev3 must connect Submit |
| BOOKED-slot restoration after rejection/cancellation | Not built; Dev2 will provide soon, signature pending |
| Doctor User → Resource link and lookup | Not built; Dev2 will provide soon for Dev5 |

Other `[build]` items below remain with their named developer.

## 1. Search, draft and documents

![1. Search, draft and documents](dev3-flow/01-start.svg)

<details>
<summary>ASCII version / copy function names</summary>

```text
PATIENT ACTION              WHO CALLS WHAT                              RESULT

Search / choose Resource
  -> [USE D2] ResourcesService.findAll(filters)                          resourceId
     Browser: GET /resources
  -> [USE D2] ResourcesService.findOne(resourceId)                       details
     Browser: GET /resources/:id
        |
Start draft
  -> [YOU D3] BookingService.create(patientId, { resourceId, type })
     Browser: POST /booking                  -> DRAFT, slotId = null
        |
Finish documents
  -> [YOU D3] BookingService.getRequirements(context) [build]                           checklist
  -> [YOU D3] DocumentsService.uploadDocument(bookingId, file, docType) [build]
       -> [USE D5] storage.put(file) [build: agree adapter]              private key
       -> Dev3 saves Document metadata
  -> [YOU D3] DocumentsService.getDocumentPreview(bookingId, docId) [build]
       -> [USE D5] storage.signRead(key) [build: agree adapter]          preview URL
        |
Choose date
  -> [USE D2] ResourcesService.getSlots(resourceId, localDate)
     Browser: GET /resources/:id/slots?date=YYYY-MM-DD                   Slot list
        |
        v
Choose a future AVAILABLE Slot. NO countdown before holding it.

FILES (paths from repository root)
[USE D2] backend/src/resources/resources.service.ts
[YOU D3] backend/src/booking/booking.service.ts -> create exists; add requirements
[YOU D3] backend/src/booking/documents.service.ts [new proposed file]
[USE D5] Storage adapter name/path must be agreed with Dev5.
```

</details>

`DOCTOR -> consultation`; `MACHINE -> machine`. Use `GET /clinic` for the clinic timezone.

## 2. Hold: when the five minutes run

![2. Hold: when the five minutes run](dev3-flow/02-hold.svg)

<details>
<summary>ASCII version / copy function names</summary>

```text
DOCUMENTS READY + SLOT SELECTED
        |
        v
[USE D2] SlotsService.hold(slotId, patientId)
Browser: POST /slots/:id/hold (no body)
        |
        +-- 409 -> refresh Slots; choose again
        |
        +-- Success: { id, holdToken, holdExpiresAt }
                     AVAILABLE -> HELD
                     TIMER STARTS at server claim time
                                  |
             +--------------------+---------------------+
             |                    |                     |
       Submit before expiry   Change / leave       Reaches expiry
             |                    |                     |
       See diagram 3       [USE D2] SlotsService.release(         Cannot confirm
                             slotId, patientId,     with expired hold
                             holdToken)                  |
                           POST /slots/:id/release  [USE D2]
                           { holdToken }           recoverExpiredHolds()
                                 |                 runs every minute
                                 +----------+-----------+
                                            v
                                         AVAILABLE

Hold 14:00 -> expires 14:05. Valid Submit at 14:03 -> BOOKED; timer ends.
Expired? Keep draft/files, reload Slots, obtain a new hold.

[USE D2] hold/release: backend/src/slots/slots.service.ts
[USE D2] cleanup: backend/src/slots/slots-cleanup.service.ts
HTTP handlers: backend/src/slots/slots.controller.ts
```

</details>

Use returned `holdExpiresAt`. `release()` restores HELD slots only. BOOKED-slot restoration is not built; Dev2 will provide it soon. Do not use `release()` for rejection/cancellation.

## 3. Your Submit calls Dev2 inside one transaction

![3. Your Submit calls Dev2 inside one transaction](dev3-flow/03-submit.svg)

<details>
<summary>ASCII version / copy function names</summary>

```text
Browser: POST /booking/:id/submit { slotId, holdToken }
        |
        v
[YOU D3] BookingService.submit(...) [build]
        |
+--------------------- SAME DATABASE TRANSACTION: tx ----------------------+
| Load Booking. Same patient + same Slot already submitted? Return it.     |
| Otherwise: require DRAFT; validate required documents.                   |
|                                                                         |
| [USE D2] await this.slotsService.confirmForBooking(                                 |
|   tx, slotId, booking.resourceId, patientId, holdToken                    |
| )                                                                       |
|   -> calls book(..., tx, resourceId) internally                          |
|   -> checks HELD, patient/token, expiry, future start, ONLINE Resource   |
|   -> Slot HELD -> BOOKED; clear hold fields                              |
|                                                                         |
| [YOU D3] tx.booking.updateMany(...)                                      |
|   -> require current DRAFT; set status SUBMITTED and slotId              |
|   -> require exactly one changed Booking; otherwise throw               |
+----------------------------------+--------------------------------------+
                                   |
                     +-------------+---------------+
                     |                             |
                COMMIT BOTH                   FAIL: ROLLBACK BOTH
                     |                        Draft/files remain
                     v
[EVENT] emit booking.submitted ONLY for a newly committed submission
        -> Dev5 notification listener -> see diagram 6

Import SlotsModule into BookingModule; inject SlotsService.
Use this helper, not a separate POST /slots/:id/book request.

[USE D2] Helper: backend/src/slots/slots.service.ts
         Export: backend/src/slots/slots.module.ts (already exported)
[YOU D3] Submit: backend/src/booking/booking.service.ts [add method]
         Wiring: backend/src/booking/booking.module.ts [add SlotsModule import]
```

</details>

## 4. Functions you provide to Dev4

![4. Functions you provide to Dev4](dev3-flow/04-reception.svg)

<details>
<summary>ASCII version / copy function names</summary>

```text
Dev4 reception opens a submitted Booking
        |
        +-> [YOU D3] bookingService.getForStaff(bookingId) [build] -> Booking + documents
        +-> [YOU D3] documentsService.getDocumentPreview(bookingId, docId) [build] -> preview
        |
Dev4 starts review
        +-> [YOU D3] transitionInTransaction(tx, bookingId, 'start_review')
            [build] -> SUBMITTED -> IN_REVIEW
        |
Dev4 ReceptionService.reviewAction(bookingId, { action })
        |
        +-- approve -> [YOU D3] transitionInTransaction(..., 'approve')
        |              [build connection] -> APPROVED; Slot stays BOOKED
        |              [EVENT] booking.approved after commit
        |
        +-- reject --> [YOU D3] transitionInTransaction(..., 'reject')
                       [build connection] -> REJECTED
                       [USE D2] Slot restore [build: Dev2 soon]
                       (same tx; signature pending)
                       [EVENT] booking.rejected after coordinated commit

Patient arrives
  -> [USE D4] QueueService.enqueueBooking(bookingId)
       SAME tx: Dev3 transitionInTransaction(tx, bookingId, 'check_in') [build connection]
                -> Booking APPROVED -> IN_QUEUE
                Dev4 creates QueueEntry WAITING
       -> position + estimatedMinutes

[USE D4] BookingFsmService.transition(bookingState, event) supplies the rules.
[YOU D3] transitionInTransaction(...) checks/applies them and saves Booking.
Dev4 must connect its current direct Booking writes to your shared service.

[YOU D3] Reads/transitions: backend/src/booking/booking.service.ts [add methods]
[YOU D3] Previews: backend/src/booking/documents.service.ts [new proposed file]
[USE D4] Decisions: backend/src/reception/reception.service.ts
[USE D4] Queue: backend/src/reception/queue.service.ts
[USE D4] State rules: backend/src/reception/booking-fsm.service.ts
[USE D4] Browser check-in: POST /reviews/:id/queue -> enqueueBooking(id)
```

</details>

The shared transition service is a proposed Dev3 interface. Dev2 will provide the missing Slot restore helper soon; connect it to rejection/cancellation in the same `tx`. Slot reuse must also allow rejected/cancelled booking history; current `hold()` blocks any linked booking. Do not wire restoration until that protection is updated.

## 5. Functions you provide to Dev5: doctor

![5. Functions you provide to Dev5: doctor](dev3-flow/05-doctor.svg)

<details>
<summary>ASCII version / copy function names</summary>

```text
DEV5 DOCTOR WORKSPACE [build]
        |
        +-- View queue --> [USE D4] queue reads / position / ETA [build]
        |
        +-- Open visit --> [YOU D3] bookingService.getForStaff(bookingId) [build]
        |                  [YOU D3] documentsService.getDocumentPreview(bookingId, docId) [build]
        |
        +-- Call patient -> [USE D4] call-patient operation [build]
        |                    -> Dev4 changes queue state
        |                    [EVENT] patient.called after commit
        |
        +-- Start visit --> Dev4 queue operation [build]
        |                    -> [YOU D3] transitionInTransaction(
        |                         tx, bookingId, 'start_consultation') [build]
        |                    -> Booking IN_QUEUE -> IN_PROGRESS
        |                    -> Dev4 updates QueueEntry in SAME tx
        |
        +-- Complete -----> Dev5 saves consultation notes [build]
                             -> Dev4 coordinates completion [build]
                             -> [YOU D3] transitionInTransaction(
                                  tx, bookingId, 'complete') [build]
                             -> Booking IN_PROGRESS -> DONE
                             -> Dev4 finishes QueueEntry in SAME tx

Dev3 writes Booking. Dev4 writes QueueEntry. Dev5 writes doctor notes.
Dev5 calls your shared services; it does not update your tables directly.

[YOU D3] Visit reads/transitions: backend/src/booking/booking.service.ts [add]
[YOU D3] File previews: backend/src/booking/documents.service.ts [new proposal]
[USE D4] Queue operations: backend/src/reception/queue.service.ts
Dev5 doctor handlers call these services; doctor handler paths are not defined.
```

</details>

## 6. Events: how Dev5 sends notifications

![6. Events: how Dev5 sends notifications](dev3-flow/06-notifications.svg)

<details>
<summary>ASCII version / copy function names</summary>

```text
AFTER DATABASE COMMIT, ONE PRODUCER EMITS EACH EVENT

[YOU D3] New Submit    -> [EVENT] booking.submitted
Review completion     -> [EVENT] booking.approved / booking.rejected
[USE D4] Queue change -> [EVENT] queue.moved
[USE D4] Call patient -> [EVENT] patient.called
                                  |
                                  v
Producer calls:
  eventEmitter.emit('booking.submitted', {
    user_id: booking.patientId,
    booking_id: booking.id
  })
  queue.moved also includes: position
                                  |
                                  v
[USE D5] NotificationsService listeners (already exist)
  onBookingSubmitted / onBookingApproved / onBookingRejected
  onQueueMoved / onPatientCalled
                                  |
                                  v
[USE D5] NotificationsService.create(userId, eventType, payload)
  -> save Notification
  -> AppGateway.emitToUser(userId, 'notification', notification)
  -> patient receives live notification

[BUILD] Connect event producers; choose one emitter for each review action.
A retry returning an existing submission emits nothing again.
Notification failure does not undo the committed Booking.

[YOU D3] Emit after Submit: backend/src/booking/booking.service.ts [add]
[USE D5] Listeners: backend/src/notifications/notifications.service.ts
[USE D5] Live push: backend/src/gateway/app.gateway.ts
Dev3 emits the event; Dev5 listener calls create() and the gateway.
```

</details>

## 7. How other developers call your functions

**Add methods to existing** `backend/src/booking/booking.service.ts`:

| You provide | Caller / when | Returns |
| --- | --- | --- |
| `getForStaff(bookingId)` [build] | Dev4 opens review; Dev5 opens visit | Booking + document metadata |
| `transitionInTransaction(tx, bookingId, event)` [build] | Dev4 review/check-in; doctor action through Dev4 | Updated Booking; same `tx` for queue/Slot changes |

**New proposed** `backend/src/booking/documents.service.ts`:
`DocumentsService.getDocumentPreview(bookingId, docId)` [build] gives Dev4/Dev5 a temporary preview URL. Upload/preview logic belongs here; the storage adapter belongs to Dev5.

**Wiring to add:** `backend/src/booking/booking.module.ts` exports `BookingService` and the new `DocumentsService`. Dev4/Dev5 import `BookingModule` and inject these services. Example business calls for the proposed interface:

```ts
const visit = await this.bookingService.getForStaff(bookingId);
const preview = await this.documentsService.getDocumentPreview(bookingId, docId);
// Inside the operation's shared transaction:
const updated = await this.bookingService.transitionInTransaction(
  tx, bookingId, 'approve',
);
```

**Existing boundary:** `SlotsModule` exports `SlotsService`. Resource reads use the shown HTTP routes; `ResourcesModule` does not currently export its service. Dev4 must export/share the FSM and queue services before direct injection; avoid circular module imports when sharing lifecycle rules.

**Sharing:** send this Markdown file together with the `dev3-flow/` folder. ASCII versions remain readable without the images.
