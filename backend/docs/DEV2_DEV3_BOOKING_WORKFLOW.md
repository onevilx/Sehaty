# Dev 2–Dev 3 Booking Workflow: Hold Before Information and Documents

Updated: 22 October 2026. Authority: the team's workflow update supplied in this session. This replaces **Documents Before Hold** as the patient journey. This document records requirements and a plan; it does not claim the integration is implemented.

Related deliverables: [API contract](DEV2_DEV3_BOOKING_API_CONTRACT.md), [sequence diagrams](DEV2_DEV3_BOOKING_SEQUENCES.md), and [document implementation guide](DEV3_DOCUMENTS_EXPLAINED.md).

## 1. Confirmed patient journey

```text
Search → Resource details → Availability → Select date/time
  → Acquire 5-minute hold
  → Complete booking information and upload required documents
  → Submit before hold expiry
  → Atomically change Booking to SUBMITTED and Slot to BOOKED
  → Reception review
```

The order of patient-facing information entry and uploads is confirmed: both follow successful hold acquisition. The exact point when the server creates an empty DRAFT is **not** decided. A draft must exist before an attachment can reference its booking ID; an existing retained draft may also need to be resumed.

## 2. Confirmed ownership and guarantees

| Owner | Responsibility |
| --- | --- |
| Dev 2 | Resource search/details, availability, five-minute hold/release, hold owner/token/expiry and resource checks, transaction-compatible slot confirmation |
| Dev 3 | Draft lifecycle and information, document requirements and private storage, completeness checks, safe draft/hold integration, atomic submission, retention of saved work after expiry |
| Dev 4 | Administrative review/approval after successful submission; a held slot or draft alone is not a submitted case |

- Before submission: Booking is `DRAFT`; the selected slot has an active `HELD` reservation.
- Success: Booking becomes `SUBMITTED` and Slot becomes `BOOKED` in one shared Prisma transaction.
- Failure of either database operation rolls back both. Do not implement final confirmation as two independent browser requests.
- An expired hold cannot confirm a slot or submit the draft.
- Expiry preserves saved draft information and completed document uploads. It does not delete the draft, its Document rows, or MinIO objects.
- Retrying after an unsuccessful expired hold requires fresh availability and a new hold. The old time may have been taken by another patient.
- Keep verified patient ownership, draft edit restrictions, content/size checks, private storage, temporary document links, and transaction rollback guarantees.

The retention guarantee covers saved information and successfully stored uploads. It is not a guarantee that unsaved browser text or an incomplete transfer survives closing a tab.

## 3. Current code: reusable parts and gaps

This is a source inspection of the working tree, not new runtime verification. Existing local edits in BookingService, SlotsService, and the Prisma schema are preserved.

| Component | Observed behavior | Effect on the new workflow |
| --- | --- | --- |
| `booking/booking.controller.ts`, `dto/create-booking.dto.ts` | Create draft from `{resourceId, type}`, list mine, owner-only detail. No submit/update/hold-binding route | Draft timing and association contract need design; current API does not enforce hold-first |
| `booking/booking.service.ts` | Creates `DRAFT`, `slotId: null`; does not check a hold or resource/type consistency | Reusable foundation, not an implemented new coordinator |
| `booking/booking.module.ts` | Imports auth and Prisma; does not import SlotsModule/DocumentsModule | Future submit service needs exported slot and requirements services |
| `slots/slots.service.ts` | Five-minute holds, owner/token/expiry checks, matching-resource confirmation helper | Reuse; coordinate any rule change with Dev 2 |
| `documents/*` | Owner-scoped draft uploads/deletes; private MinIO files and metadata; no hold check | Reuse storage/security. Do not add expiry-driven deletion. Whether edits require an active hold is still open |
| `requirements.service.ts` | Consultation requires ID; machine requires ID and referral | Reuse; resource-specific and information-dependent rules need agreement |
| Prisma `Booking` / `Slot` | Slot holds store owner, token and expiry. Booking has no hold binding; `slotId` is optional | Model/session changes may be needed after a binding decision |
| Frontend router | `/search`, `/book`, `/dashboard`, `/appointments`, `/documents` use placeholders | New journey/countdown/recovery UI is not wired |

No final submit endpoint, idempotency policy, durable hold-to-booking binding, or completed frontend coordinator was found.

### Important slot-linking constraint

Dev 2's `hold()` only claims slots with **no linked bookings**, without excluding drafts. Generation also protects rows with linked bookings. Assigning `Booking.slotId` during the hold could therefore prevent reacquisition of an expired slot and affect availability maintenance.

**Proposal, not agreement:** keep `Booking.slotId` as the final confirmed link and represent tentative selection/hold association separately. Alternative: jointly change Dev 2's linked-booking eligibility rules. Do not silently implement either option.

The helper validates the hold's user and resource, but does not receive a booking ID. A token owned by a patient is not automatically bound to one of that patient's drafts.

## 4. State and failure behavior

| Situation | Booking | Slot | Required preservation/recovery |
| --- | --- | --- | --- |
| Active hold while completing form | DRAFT | HELD with unexpired deadline | Save information/uploads according to the future agreed save contract |
| Successful atomic submit | SUBMITTED | BOOKED | Hand off committed booking to reception |
| Validation/confirmation failure | No partial submission | No partial booking of the slot | Retain saved draft/documents; display actionable failure |
| Hold expires without successful submission | DRAFT | Expired reservation is unusable | Keep saved work; select available time and acquire a new hold |
| Submit response is lost | Must read actual server state | Must read actual server state | A committed submission must not be treated as an unsubmitted draft merely because the browser timed out |

An expired slot can remain stored as `HELD` until cleanup/recovery updates it. Existing public reads may present such a row as `AVAILABLE`; that is not a new reservation. The hold operation remains the authoritative claim.

## 5. Countdown and upload handling

Confirmed: Dev 2 returns `holdExpiresAt`; hold duration is five minutes. Confirmation authority belongs to the server, not the countdown displayed by the browser.

Proposed implementation details requiring confirmation:

- Derive the visible countdown from the server deadline, allowing for request delay/clock skew; decide whether extra server-time metadata is required.
- Keep raw tokens out of URLs, logs, analytics and error reports. Prefer limited in-memory exposure; choose refresh recovery and server-side association deliberately.
- Show expiry without clearing saved form data or attachments. Let the patient obtain a new hold and retry with the retained draft.
- Decide whether to finish or abort uploads already in flight on expiry, whether editing/saving continues without a hold, and when submit may be enabled.
- A progress bar or client upload completion event is not proof that the Document row was committed. Submit must verify required persisted documents.

No hold extension, auto-renewal, autosave cadence, warning threshold, refresh-token storage, or slot-change policy is agreed by this document.

JWT expiry and hold expiry are separate. A 401 requires authentication recovery; it does not prove the slot expired or justify discarding saved work. Do not assume an automatic login-refresh or hold-renewal endpoint exists.

## 6. Decisions requiring team confirmation

The following are open questions, not permission to implement defaults.

| ID | Decision and owner | Proposal or options for discussion |
| --- | --- | --- |
| D1 | Exact DRAFT creation/resumption point — Dev 2/3 | Proposal: create after hold and before first save/upload; reuse retained drafts. Empty pre-hold draft is an alternative |
| D2 | Secure patient/booking/slot/token association — Dev 2/3 | Server-side binding record/verifier versus another explicitly reviewed mechanism. Define persistence, token recovery and expiry replacement; no fields/storage chosen yet |
| D3 | Meaning/storage of tentative slot selection — Dev 2/3 | Keep final `slotId` unset and store selection separately, or jointly change Dev 2 eligibility rules |
| D4 | Which booking information is required and how it is saved — Dev 3/product | Current create body only has resourceId/type. Define fields, validation, update route, autosave and resource/type derivation |
| D5 | May time/resource change during form completion? — Dev 2/3/product | Define allowed changes, release/acquire order, failed replacement recovery, and document revalidation |
| D6 | Countdown/reload/multiple-tab behavior — Dev 2/3/frontend | Define clock-skew handling, token recovery, warnings and synchronization. Five-minute duration is fixed; extensions are not agreed |
| D7 | In-flight upload and editing behavior on expiry — Dev 3/product | Decide finish/abort and save permissions; completed uploads and saved draft must be retained either way |
| D8 | Which document statuses/extra requirements count — Dev 3/4/product | Proposed: count appropriate persisted uploads, exclude rejected ones. Insurance/follow-up/resource-specific conditions and treatment of APPROVED are not settled here |
| D9 | Duplicate/concurrent submit and lost-response retry — Dev 2/3 | Decide idempotency key versus explicit already-submitted result, database uniqueness/invariants, conflict/retry policy and request fingerprint |
| D10 | Deadline and concurrent schedule/resource changes — Dev 2/3 | Helper checks time at confirmation, not final commit time; define deadline boundary and existing-hold behavior after schedule/duration/timezone edits |
| D11 | Draft-edit/upload versus submit coordination — Dev 3 | Select transaction/locking protocol so completeness cannot race with metadata removal or booking edits. MinIO is outside the SQL transaction |
| D12 | Stable cross-module API/error contract — Dev 2/3 | Resolve string versus UUID resource IDs, clinic timezone exposure, typed submit body, response shape and error codes |
| D13 | Post-submit events, cancellation and review policies — Dev 3/4/5 | Define post-commit delivery/retry and restoration policies separately; expiry of an unsubmitted hold must not trigger cancellation or rejection |

Record decisions with their owners before implementing the dependent change. The existing helper signature is known; its duplicate-use/deadline guarantees still need joint verification.

## 7. Affected backend/frontend components

| Area | Expected work, subject to the decisions above |
| --- | --- |
| Booking controller/service/DTOs/module | Draft coordination, validated save/submit inputs, ownership, service imports, atomic transition and retry behavior |
| Documents service/checklist and MinIO adapter | Preserve working storage; coordinate writes/deletes with submit; extend requirements only when agreed |
| Prisma schema/migrations | Only add binding/invariant fields if the chosen design needs them; do not assume existing fields enforce uniqueness or workflow |
| Dev 2 slot service/controller/DTOs | Reuse hold/release/helper; request joint changes only for an approved missing guarantee |
| Resource detail/availability contracts | Confirm identifiers, resource/type mapping, clinic-local display metadata and fresh-slot handling |
| Frontend search and resource details | Hand off selected resource and fresh availability; actual resource-detail route is not established by the current router |
| `/book`, WizardStepper and future countdown/session state | Hold before information/docs; expiry, reselection, saved-progress and retry UX |
| Patient dashboard/detail/documents | Resume retained drafts and display committed submission state; booking-detail route still needs wiring |
| Dev 4/5 integration | Review only submitted bookings; notifications/events only after commit under the agreed delivery contract |

Existing `SearchPage.tsx` and `DashboardPage.tsx` contain demo UI and are not proof of live integration. Update the router only in the implementation milestone, not as a consequence of this documentation change.

## 8. Implementation checklist

These are delivery tasks, not claims of completion or newly assigned milestone numbers.

1. [ ] Resolve D1–D4, D9–D12 and record the request/state contracts before changing schema or submit logic. Settle the remaining UX/review decisions before their dependent steps.
2. [ ] Preserve existing draft/document behavior and security checks with targeted regression tests.
3. [ ] Implement the chosen hold-to-draft association and retention/reselection behavior; verify two drafts cannot misuse one hold.
4. [ ] Add the agreed booking information/save contract and server-derived resource checks.
5. [ ] Implement one Dev 3 submit operation using a shared Prisma transaction and Dev 2's exported helper; save slot linkage/status within that transaction.
6. [ ] Coordinate document edits with submission and define retry/idempotency behavior; do not automatically retry arbitrary writes without the agreed protocol.
7. [ ] Wire frontend search → details → availability → hold → information/docs → submit, including clock-aware countdown and retained-draft recovery.
8. [ ] Integrate post-commit reception/events; do not run notification/file-storage work as if it were part of the SQL atomic operation.
9. [ ] Run dedicated-database concurrency/rollback tests and a complete patient journey, then update evidence. Existing document tests do not verify this new workflow.

### Acceptance checks required before calling the integration complete

- Successful submission changes both records; failed document or slot checks change neither.
- Wrong patient, wrong token, expired/released hold, wrong resource, unavailable slot and non-draft submission are handled according to the agreed contract.
- Deadline crossing during uploads/confirmation, missing/incomplete documents and a concurrent document delete cannot create an invalid submitted booking.
- Expiry retains saved fields and object/metadata attachments. A new hold can be associated with the retained draft; no guarantee of the original time.
- Duplicate clicks, lost responses, two tabs, two drafts using one hold and two patients competing for a slot cannot produce duplicate confirmed bookings.
- Inject failure after slot confirmation but before booking persistence and confirm rollback in a real database. Verify committed behavior again on retry.
- Display clinic-local times correctly, refresh after stale availability/conflicts, and treat browser timer/disabled buttons as UX rather than security checks.

## 9. Documentation migration map

| Existing artifact | Treatment in this update |
| --- | --- |
| `backend/docs/DEV3_SLOT_INTEGRATION_HANDOFF.md` | Replace Documents Before Hold instructions; link to current contract/diagrams; preserve historical verification caveats |
| `dev2_docs/DEV2_TO_DEV3_HANDOFF.md` | Mark older capability snapshot; correct final submission from new-record creation to updating an owned draft |
| `dev2_docs/Dev3.md` | Update runtime order and distinguish current versus planned draft/submit behavior |
| `backend/docs/DEV3_BOOKING_EXPLAINED.md`, `DEV3_DOCUMENTS_EXPLAINED.md` | Preserve code explanations; update workflow/retention caveats |
| Root M2 learning/completion notes | Mark historical snippets/contracts and link to current implementation/workflow; M2 completion does not mean new integration is done |
| `DEV3_DEV4_HANDOFF_RAPPORT.md` | Update patient-side lifecycle visual and distinguish development milestone order from patient runtime order |
| `sehatynewversion.html` | Update static stepper illustration only; remove unproven autosave/expiry promises. It remains a design specimen, not a wired wizard |

The large Dev 2 maps, historical conversation notes and general design specimens are reference material, not authority for patient ordering or unconfirmed business rules. Use this agreement and the linked API/sequence documents for the new integration.
