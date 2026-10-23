# Booking Sequence Diagrams: Hold Before Information and Documents

Updated: 22 October 2026. These describe the target workflow, **not completed implementation**. Decisions are tracked in the [workflow](DEV2_DEV3_BOOKING_WORKFLOW.md); wire shapes and the existing helper are in the [API contract](DEV2_DEV3_BOOKING_API_CONTRACT.md).

## 1. Patient journey and successful atomic submission

The create/resume action below establishes that a draft exists before uploading. Its exact creation point and transport/binding are unresolved (D1–D3); this diagram does not mandate creation after hold or a new API endpoint.

```mermaid
sequenceDiagram
    actor Patient
    participant UI as Patient UI
    participant D2 as Dev 2 Resources and Slots
    participant D3 as Dev 3 Bookings and Documents
    participant Files as Private MinIO
    participant DB as PostgreSQL
    participant D4 as Reception

    Patient->>UI: Search and open a resource
    UI->>D2: Search, details, availability
    D2-->>UI: Resource and candidate slots
    Patient->>UI: Select date and time
    UI->>D2: Acquire hold with verified patient identity
    D2->>DB: Claim eligible slot for five minutes
    D2-->>UI: holdToken and holdExpiresAt
    Note over UI,D3: Exact empty DRAFT creation point and binding remain D1-D3
    UI->>D3: Ensure owned DRAFT available for saved information and attachments
    Patient->>UI: Complete information and choose documents
    UI->>D3: Save agreed information and upload files
    D3->>Files: Store validated private bytes
    D3->>DB: Save document metadata
    D3-->>UI: Saved metadata and temporary preview
    Note over UI,D2: Countdown is advisory; server enforces deadline
    Patient->>UI: Submit before expiry
    UI->>D3: One final submit request (transport TBD)
    D3->>DB: Begin shared Prisma transaction
    D3->>DB: Validate owned draft, completeness and agreed binding
    D3->>D2: confirmForBooking(tx, slotId, resourceId, patientId, holdToken)
    D2->>DB: Conditionally set HELD to BOOKED using same tx
    D3->>DB: Persist final slotId and DRAFT to SUBMITTED
    D3->>DB: Commit both changes
    D3-->>UI: Committed result (response shape TBD)
    Note over D3,D4: Only committed submissions enter review; handoff/event transport TBD
    D3-->>D4: Submitted booking available for administrative review
```

MinIO upload precedes submission and is not part of the SQL transaction. Staff approval happens later; BOOKED does not mean reception-approved.

## 2. Expiry, preserved work and a new hold

```mermaid
sequenceDiagram
    actor Patient
    participant UI as Patient UI
    participant D2 as Dev 2 Slots
    participant D3 as Dev 3 Bookings and Documents
    participant DB as PostgreSQL
    participant Files as Private MinIO

    Note over UI,D2: A five-minute hold was acquired before information and uploads
    UI->>D3: Save draft information and completed uploads
    D3->>DB: Persist saved work
    D3->>Files: Retain uploaded objects
    Note over UI,D2: Deadline passes without successful submission
    UI->>D3: Submit using expired hold
    D3->>DB: Begin transaction and validate draft
    D3->>D2: Confirm associated hold with same tx
    D2-->>D3: Reject expired confirmation
    D3->>DB: Roll back attempted SQL changes
    D3-->>UI: Failure; draft is not submitted
    Note over DB,Files: Saved DRAFT and completed documents remain; no expiry cleanup of either
    Note over UI,D3: In-flight upload and editing policies remain D7
    UI-->>Patient: Time expired; saved work retained; select available time
    Patient->>UI: Select available slot again
    UI->>D2: Refresh availability and acquire new hold
    D2-->>UI: New holdToken and deadline if claim succeeds
    UI->>D3: Associate retained draft with new hold (contract TBD)
    Patient->>UI: Retry submission
    Note over D2,D3: Revalidate all rules; use the same atomic confirmation protocol
```

The original time is not guaranteed to remain free. Stored expired HELD rows may await cleanup, but are never valid confirmation authority. A timeout after an actual committed submission is a different case: read the server state before trying to submit again.

## 3. Rollback and competing submissions

```mermaid
sequenceDiagram
    participant UI as Patient UI
    participant D3 as Dev 3 Submit
    participant D2 as Dev 2 Slots Helper
    participant DB as PostgreSQL

    UI->>D3: Final submit
    D3->>DB: Begin transaction
    D3->>DB: Validate ownership, saved information, documents and binding
    alt Draft, information, documents or binding validation fails
        D3->>DB: Roll back without attempting slot confirmation
        D3-->>UI: Agreed validation error (shape TBD)
    else Earlier checks pass but slot confirmation fails
        D3->>D2: confirmForBooking using tx
        D2-->>D3: Reject invalid or expired hold
        D3->>DB: Roll back; no partial submission
        D3-->>UI: Agreed error (shape TBD)
    else Slot confirmation succeeds, later booking persistence fails
        D3->>D2: confirmForBooking using tx
        D2->>DB: Tentative HELD to BOOKED
        D3->>DB: Persist Booking, but operation fails
        D3->>DB: Roll back, including tentative slot update
        D3-->>UI: Failure, saved draft remains
    else All validation and writes succeed
        D3->>D2: confirmForBooking using tx
        D2->>DB: Tentative HELD to BOOKED
        D3->>DB: Tentative DRAFT to SUBMITTED and slot link
        D3->>DB: Commit both
        D3-->>UI: Success
    end
    Note over UI,DB: Competing requests need agreed invariant, locking and retry/idempotency strategy (D9-D11)
    Note over UI,D3: Duplicate success versus conflict is not decided; do not promise both requests succeed
```

Rollback restores database state subject to actual hold expiry/concurrent activity; it does not extend a reservation. These diagrams do not claim current code already prevents every duplicate or cross-draft race.
