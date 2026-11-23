# Dev5 implementation

## Notification scope reduction — 2026-11-23

At Dev2's request, remove only the unused additional membership, resource and
schedule notification listeners, recipient lookup policies and event interfaces.
Their producer integration is no longer required by the current plan. Keep
`user.roles.changed` and its affected-user delivery/retry contract, all existing
HTTP mutation confirmations and clinical/workflow notifications, notification
persistence/live delivery and deduplication. The independent
`clinic.member.access.changed` security event and its socket revocation remain
unchanged. No schema, permission, frontend or producer changes are part of this
cleanup. Earlier references to waiting for Dev2 producer integration are superseded.

Verification: all 532 remaining backend tests in 58 suites pass, including the
registered role-change listener/retry integration, notification route coverage,
delivery/deduplication and clinic-membership socket revocation. The three removed
tests exercised only the withdrawn recipient flows. Nest/Prisma build and
`git diff --check` pass. No references to the removed event names/types/policy
remain in tracked files. Logs: `/tmp/sehaty-notification-scope-{backend,build}.log`.

## Queue permission, rejection privacy and Analytics review — 2026-11-23

Changes based on main `4f35783`; the evidence below covers this implementation.

- `AppGateway.emitToUser` includes `queue-status-updated` in its current
  permission policy as `read queue`. QueueService awaits emission. A real
  already-connected patient's disposable role first permits WAITING, then denies
  CALLED after grant removal, then permits IN_PROGRESS after restoration.
  An unrelated socket receives none. Shared roles are never modified by the test.
- Booking rejection payloads are allowlisted to booking ID and a generic message
  before new persistence/live delivery. Existing rejection rows are redacted when
  listed, acknowledged or returned after a deduplication hit, without rewriting
  stored history. Unit and live PostgreSQL/HTTP/Socket.IO checks cover the boundary.
  The existing ReceptionService explicitly does not persist its rejection reason
  on Booking. This patch does not claim that a protected reason view exists; if
  retaining the reason is required, coordinate its storage/view with the booking
  and review owners instead of placing it back in a notification payload.
- Dev1's producer is now merged through PR #130 / closed #127. The real API role
  revocation test additionally verifies one affected-user `userRoles/updated`
  notice and an unchanged role-update retry adding none. The additional Dev2
  producer integration was subsequently withdrawn in the scope reduction above.

### Advanced Analytics Major evidence

The subject 21.2, printed p19, requires these four capabilities:

| Requirement | Current behavior and verification |
| --- | --- |
| Interactive charts and graphs | Line-chart points expose values with pointer/keyboard interaction; values dialog, outcome chart, resource bars and sortable breakdown remain available. Real Chrome focus/tooltip and values/sorting tests pass. |
| Real-time data updates | A separate Reception token approves while Admin stays on Analytics. The browser receives `analytics.updated` and reloads authorized REST data within five seconds. Doctor completion changes completed visits 0→1 and the outcome chart to 100% completed without navigation/manual refresh. Reconnect reloads the selected query and picks up a resource rename performed while offline. |
| Export functionality | CSV and JSON downloads succeed and match the dashboard's selected date/resource query; JSON equals the REST aggregate and CSV includes the selected resource without patient email. |
| Customizable date ranges and filters | Seven-day, 30-day and actual custom dates, resource selection/search, invalid dates and empty results are covered. Filters remain selected during automatic updates/reconnect. |

Approval changes status but does not create another booking: a stable total/trend
after approval is correct. Completion changes the completed/outcome metrics.
Historical waiting time remains explicitly unavailable because service-start
history is missing; no fictional average is generated. The four requested
capabilities need no Analytics redesign. This evidence supports the team's Major
claim for the verified build; it does not award points or verify a future merge.

Final evidence for this local working tree:

- Backend: 535 tests / 58 suites; frontend: 487 tests / 58 files.
- Chrome: 15 scenarios across `admin-overview`, `dev5-analytics-delivery`,
  `dev5-booking-security` and `dev5-permissions` passed.
- Realtime verifier: 40 checks passed and fixture writes rolled back.
- Nest/Prisma build and both Compose image builds passed; rebuilt app running.
- Logs: `/tmp/sehaty-nov23-{backend,frontend,browser,realtime}.log` and
  `/tmp/sehaty-nov23-{backend-build,docker-build}.log`.
- Screenshot: `/tmp/sehaty-nov23-analytics-live.png` (disposable data cleaned up).

The first reconnect test only toggled Chromium offline momentarily, which did not
close its existing WebSocket. The corrected test explicitly closes the browser
transport while offline and verifies a new REST response after real reconnection.
The first added unit test used a dynamic import unsupported by this Jest runtime;
it was corrected to the project's ordinary static Prisma import before the full
passing backend run. Neither was hidden by weakening the acceptance criteria.

## Release verification and fresh Docker deployment — 2026-11-23

Reverified the final production code on main `4f35783` plus `c4f1d92`: 535 backend
tests, 487 frontend tests, 15 browser scenarios, 40 realtime checks and both
production builds passed. No production change was needed during this release
verification; the added changes record the deployment evidence below.

Created an isolated Compose project from the resolved deployment configuration,
reusing the built application images and existing bootstrap entrypoint. It used
fresh PostgreSQL/MinIO volumes, independent generated credentials and network,
read-only local nginx configuration/certificate mounts, and no published host
ports. The normal application's containers, volumes, grants and local settings
were retained.

| Fresh-deployment check | Result |
| --- | --- |
| Automatic startup | All 18 migrations applied; bootstrap created only its Admin, four roles and the clinic membership. |
| HTTPS and frontend | nginx returned the built page and JavaScript asset over HTTPS; HTTP redirected; unauthenticated private API returned 401. |
| Login and refresh | Generated bootstrap credentials authenticated; the refresh cookie worked through nginx; empty authorized Analytics returned correct zero totals. |
| WSS and recipients | Missing-token connection rejected; a real review approval delivered the Doctor's booking update and Admin's Analytics invalidation through nginx WSS. Non-member Admin was denied summary and overview. |
| Documents | Real multipart upload succeeded, signed HTTPS download succeeded, unsigned object access returned 403, and an unrelated patient received 404. |
| Doctor workflow | Approval, queue entry, call/start, consultation save/finalize and published patient summary worked. The summary excluded the private clinical assessment. |
| Bootstrap after restart | Accounts, existing password hash, notification count and role grants persisted. An intentionally removed Admin read-notification grant stayed removed (HTTP 403), while Analytics remained accessible. |
| Storage after restart | A private document survived the MinIO restart and remained available through a signed HTTPS URL. |
| Cleanup | Workflow fixtures were cleaned up; the isolated project's containers, volumes, network and temporary credential files were removed. Original local services remained running; original test-user and temporary-role counts returned to zero. |

Logs: `/tmp/sehaty-release-{backend,frontend,browser,realtime}.log`,
`/tmp/sehaty-release-{backend,frontend}-build.log` and
`/tmp/sehaty-release-clean-{startup,workflow,restart,cleanup}.log`.
The temporary rehearsal probe remains at `/tmp/sehaty-clean-probe.cjs`; it contains
no embedded credentials and was run only in the disposable environment.

This is a fresh-database deployment rehearsal inside Docker's Linux containers
on the existing Mac, not a claim that an independent Linux host or fresh image
build on that host was verified. Protected rejection-reason storage/display in
#132 and final team acceptance remain outstanding; the additional Dev2 producer
plan was withdrawn as described above.

## Unified booking delivery and socket readiness — 2026-11-22

Based on merged Dev4 PR #126 at `f40255a`. This section supersedes the older
unmerged-Dev4/event-name warnings below for this integration.

### One booking policy and wire event

`BookingRealtimeService` consumes the committed `booking.updated` domain event
and delegates to the existing `BookingUpdatesService`. It no longer selects
membership-only recipients or sends the unguarded `booking-updated` wire event.
The shared policy reads the current booking/resource from the DB, ignoring event
patient/resource/status routing snapshots. It scopes staff by current role AND
matching clinic membership and includes the linked Doctor only for visible states.
`AppGateway` rechecks each recipient's current `read booking` grant before sending
the minimal `{bookingId, resourceId, status}` payload into their personal room.

`BookingLifecycleService` adds its locked `previous_status` to the internal event
so an approved cancellation still invalidates the Doctor's former appointment.
That field is not sent to clients. The duplicate realtime subscriptions to booking
and queue notification lifecycle events were removed; notification consumers keep
their existing events unchanged. Call/report-ready invalidations still refresh
visible data that changes without a booking-state transition. The optional older
`booking.status.changed` domain contract remains supported.

Reception review lists, open review, visit lists and queue arrivals now consume
`booking.updated`, matching Doctor/Patient. Approval refreshes arrivals even when
there is no QueueEntry or queue event yet. Reception queue data uses generation
checks to prevent a slower old response restoring cancelled/checked-in arrivals.
Existing authorized queue snapshots and reconnect refresh remain intact.

### Authentication completes before a socket becomes usable

Adding a current-account read inside `handleConnection` exposed a live race:
Socket.IO had already announced connection, allowing the first client event to
arrive before authentication completed. Authentication now runs in namespace
middleware registered by `ChatGateway.afterInit`: validate JWT, resolve current
account/roles, join the verified personal room, then accept the connection. A
missing/deleted account or invalid/missing/expired JWT receives `connect_error`
with `Unauthorized`. Token-expiry disconnect timers remain in `handleConnection`.
Per-operation current-grant checks, clinic scopes, booking-room pruning and Dev4's
role/grant/membership revocation disconnects are preserved.

The frontend recovers once from an `Unauthorized` handshake rejection through its
existing token/session refresh flow. Network failures retain normal transport
reconnection behavior. Unit coverage delays the DB read to prove connection cannot
be accepted early. Realtime verification now expects authentication failure at
handshake rather than a connection that is immediately disconnected.

### Verification

- 489 backend tests / 55 suites, including real event-listener/shared-delivery
  integration, current permissions, one delivery per status transition, trusted DB
  routing, cancelled Doctor updates and middleware readiness/current identity.
- 458 frontend tests / 55 files, including Reception arrivals, reconnect recovery,
  obsolete-response protection and rejected-handshake session refresh.
- 19 Playwright scenarios on rebuilt Docker/PostgreSQL. New cases remove the staff
  role or clinic membership through the real APIs, verify room eviction, reconnect
  with the old JWT and deny queue/booking access and private updates. Grant removal
  on a disposable role also blocks an already-connected socket. Legitimate staff
  receive one canonical event. The workflow checks Doctor, Patient and Reception
  refresh after approval/completion and Doctor/Reception recovery after offline
  changes. Concurrent first chat messages persist once in a single OPEN session.
- Existing 40-check realtime security/integration script passes with rollback.
- Nest/Prisma and Vite builds pass. i18n audit: 186 reachable files, zero hardcoded
  JSX label candidates. Existing bundle-size advisory remains.

The first live run exposed the readiness race and a test account lacking newly
configured Admin mutation grants. The race was fixed in middleware. Tests grant
only their disposable Admin a temporary role for those operations, preserving
shared configured grants; final complete rerun passes. Final fixture checks:
`testUsers=0`, `testRoles=0`, chat-message/session counts match the pre-test counts.

Docker bootstrap applied Dev4 migrations `20261121000000_enforce_single_open_chat_session`
and `20261122000000_link_chat_session_receptionist`. No volume reset or new migration
was introduced by this follow-up. The app is left running on `https://localhost`.
The user's `.env.example` changes remain untouched.

Evidence: `/tmp/sehaty-unified-booking-{backend,frontend,browser,realtime}.log`,
`/tmp/sehaty-unified-booking-{backend,frontend}-build.log` and
`/tmp/sehaty-unified-booking-i18n.log`. This closes the reviewed local booking-event
integration bug; it does not certify other owners' notification producer coverage,
Linux clean-install/design sign-off or the entire team's module score. No issue
closure or teammate message has been performed in this follow-up.

## Dev1 permission integration — 2026-11-22

Integrated main `29357c2` (merged PR #125) without conflicts before implementing
this follow-up. The remaining cross-owner socket work is listed below.

| Routes | Current configured permission |
| --- | --- |
| `GET /notifications`, `/notifications/unread-count` | `read notification` |
| `POST /notifications/:id/read`, `/notifications/read-all` | `update notification` |
| Doctor day/week, patient/history/consultation/report reads | `read booking` |
| Doctor consultation save and finalize | `update booking` |
| Patient `/visits` and `/visits/:bookingId` | `read booking` |

These use the shared `PermissionsGuard`/`PermissionsService`, after current HTTP
identity and role validation. No new consultation permission namespace or default
grants are invented. The Doctor service's linked resource, assigned-doctor,
current clinic membership and clinical-state checks are unchanged. Notifications
remain scoped to the verified owner's ID. Analytics still uses its existing
current admin + `read analytics` + clinic membership policy.

Frontend `NotificationProvider` uses `hasPermission` and the existing authenticated
request helper. Losing read access clears cached data and ignores late/live
results; update access controls mark-read operations. Read-only users can still
open an authorized destination without marking the notice read. Consultation
Studio combines its existing server capabilities with `update booking` for
editing, saving and finalization. Server guards remain authoritative; 403 responses
refresh frontend grants through Dev1's helper and never retry the denied write.

### Admin mutation confirmations

Explicit policies now cover `PATCH /admin/users/:id` (profile updated) and
`DELETE /admin/users/:id` (account deleted). `MutationStateService` compares only
`id`, `fullName`, `locale` for those routes, separately from `/roles`. A successful
unchanged edit yields no notice; deletion is recognized by existence changing to
null. Failed/forbidden deletes never enter the success path. Notifications go to
the verified actor and contain only generic entity/action values. Editable
profile values and clinical content are never included in these payloads.

### Socket boundary and Dev4 handoff

`AppGateway.emitToUser` is now async for Dev5 events: `notification`,
`booking.updated`, `analytics.updated` recheck the recipient's current respective
read grant through `PermissionsService` before emitting. Missing accounts, denied
grants and lookup errors suppress delivery. A denied live notification remains
persisted for later authorized retrieval. The gateway module imports AuthModule;
notification creation and booking updates await delivery checks.

This does **not** secure chat/queue resource rooms or remove their members. Main's
`ChatGateway` still stores JWT role claims. The inspected, unmerged Dev4 branch
`DEV4-FRONTEND` at `614df22` adds clinic-membership disconnects and booking-room
pruning, but current-role/current-permission revocation also needs integration.
Dev4 should resolve current account/roles/grants for handshake and each restricted
operation; on role/grant/membership revocation or deletion, remove or disconnect
all affected sockets before further restricted broadcasts. Deny failed lookups.
These changes and owner-event producers still need merged integration tests.

Also align booking event delivery before merging that branch: its producer sends
`booking-updated`, while the shared Dev5/Doctor contract uses `booking.updated`.
Avoid parallel incompatible delivery paths; preserve current role AND clinic
recipient checks. This handoff was inspected/documented, not sent to teammates.

### Verified locally

- Backend: 459 tests / 51 suites, including current-grant removal on every covered
  route, revoked Doctor role, unchanged profile edits, failed/forbidden deletions,
  private-payload exclusion and notification coverage.
- Frontend: 446 tests / 53 files, including notification permission removal and
  late-response isolation, read-only navigation and disabled Doctor editing.
- 16 Playwright scenarios pass against the rebuilt app/PostgreSQL: the existing
  15 Doctor/notification/platform scenarios plus a real HTTP/Socket.IO grant
  revocation scenario. It uses a disposable account/role, preserves shared grants,
  rejects revoked reads/writes with the same issued token, suppresses notification
  payloads on an existing socket, and confirms persisted delivery after restoration.
- Existing realtime verification: 40 checks pass, writes rolled back. Its module
  fixture now registers the real shared PermissionsService dependency.
- Nest/Prisma and Vite builds pass; i18n audit: 185 reachable files, zero hardcoded
  JSX label candidates. Existing Vite chunk-size advisory remains.

Logs: `/tmp/sehaty-dev1-permissions-{backend,frontend,browser,realtime}.log` and
`/tmp/sehaty-dev1-permissions-{backend,frontend}-build.log`. No schema migration,
shared-role reset, new translations or issue closure in this follow-up. User
`.env.example` modifications remain untouched and excluded from publication.

## Remaining module fixes and owner handoff — 2026-11-21

Based on main `68861ea` and [issue #123](https://github.com/onevilx/Sehaty/issues/123).
This section supersedes earlier claims that the legacy summary was sufficiently
protected or that every successful HTTP response necessarily deserves an alert.

### Analytics

`GET /analytics/summary` calls `AdminOverviewService.assertAccess` before reading
metrics. Summary, Overview, Operations and Export all require the current DB
admin role, `read analytics`, and clinic-main ADMIN membership. Summary retains
its original recorded-event metrics and response shape. No dashboard rebuild.

### Notification delivery and unchanged operations

`MutationStateService` hashes meaningful persisted state before and after an
HTTP write. An unchanged result, timestamp-only update, consultation-version-only
save, or slot generation creating/deleting zero slots produces no generic notice.
Snapshots never appear in notification payloads. Failed writes still do not emit
success. Replacement-document acknowledgements come from the existing document
listener, avoiding a second generic patient notice.

`NotificationsService.create` accepts an optional stable fourth `eventKey`.
The existing Notification primary key provides a persisted, per-user/type
uniqueness constraint; retries return the existing notice, preserving read state
and avoiding another live push. One-way booking/queue transitions also key the
actor confirmation, so concurrent retries do not create multiple confirmations.
Lifecycle notices key by booking/type; document notices include review version
so later correction cycles remain distinct. Ordinary new messages/actions are
not collapsed merely because they have similar text.

Approval alerts reach the booking's actual patient and its currently authorized
linked Doctor. Dev3's cancellation and replacement listeners retain clinic/role
scoping. Admin submission/replacement notices open `/reception/reviews/:bookingId`,
which already accepts clinic Admins. A Doctor cancellation notice opens the
Workspace because the cancelled consultation no longer permits clinical access.

### Retained role-change event contract

Consumers are implemented in `backend/src/notifications/domain-notifications.listener.ts`.
Dev1's merged producer emits after commit, only for a meaningful change, and
reuses `event_id` on delivery retries. IDs come from verified actor/domain state;
do not send role lists, passwords, document bytes or medical content.

| Owner | Event | Payload |
| --- | --- | --- |
| Dev1 | `user.roles.changed` | `event_id`, `actor_id`, affected `user_id`, `changed: true` |

The affected account receives a generic role-change notice with a stable retry
key. The actor is excluded from this additional delivery because HTTP already
acknowledges that actor. Existing membership/resource/schedule HTTP confirmations
remain; the withdrawn events add no extra affected-user or staff broadcasts.

### Shared booking invalidation and Doctor refresh

`BookingUpdatesService` consumes committed submission/approval/rejection/cancellation,
check-in/call/start/completion/report-ready events and the optional shared
`booking.status.changed` event (`booking_id`, optional `previous_status`). It
resolves the current booking and current DB roles/memberships before emitting
`booking.updated` only to authorized personal rooms:

```ts
{ bookingId: string, resourceId: string, status: string }
```

Patient and matching clinic Admin/Reception receive the invalidation. The linked
Doctor receives it for visible appointment states, including removal after an
approved cancellation. No broadcast or client-selected room grants are added.

`useBookingUpdates` coalesces bursts, filters resource/booking scopes, serializes
automatic requests and reloads on connect/focus/visibility recovery. Doctor
Workspace, history, open details and Studio use it. Existing dirty-draft protection
keeps unsaved clinical notes during background refresh. The REST endpoints remain
the authorized source of truth. Dev3 owns Patient integration, Dev4 Reception and
its outstanding chat-session/authorization/validation fixes.

### Verification and remaining dependencies

Real Chrome/PostgreSQL tests in `frontend/e2e/dev5-platform.spec.ts` verify both
analytics access outcomes, Admin review navigation, corrected-document recipient
delivery and unchanged review retries, concurrent/repeated approval, unchanged
resource edits, Doctor/Patient refresh, Doctor reconnect recovery, minimal staff
events, unrelated-user isolation, and Dev3 cancellation recipient delivery.
Fixtures are generated and cleaned; the separate realtime regression rolls its
writes back. Unit tests also cover notification replay/read-state preservation,
document review cycles, the retained role-change consumer contract and dirty drafts.

Verified locally: 324 backend tests (43 suites), 343 frontend tests (48 files),
five new platform browser scenarios, ten existing Doctor/notification browser
scenarios, and 40 realtime security/integration checks. Nest/Prisma and Vite
production builds pass. The interface audit checks 182 reachable files with zero
hardcoded JSX label candidates. Vite's existing bundle-size advisory remains.

These historical results do not certify later owner changes; see the newer
integration verification and scope updates above.
The existing in-process event system is retained; this does not add a durable
outbox. There are no schema migrations, dependency upgrades, language redesigns,
Friends/Presence, Organization or User Interaction features in this change.

## Current subject alignment — 2026-11-20

See [Dev5 subject 21.2 alignment](DEV5_SUBJECT_21_2.md) for the current
notification coverage, live analytics, filtered exports, three-language support
and HTTPS deployment. This supersedes the historical EN/AR-only decision and
legacy export behavior recorded below. Earlier test totals are dated snapshots.

## English and Arabic only — 2026-11-14

The owner reduced the supported interface languages to `en` and `ar`. Shared
navigation, landing, login/register, patient pages and profile choices follow this
contract; Arabic retains RTL. The auth/patient language hook now uses the same
persisted i18next setting as the shared shell. Unsupported cached/browser locales
resolve to English, including a correct document `lang` and direction.

Profile and clinic update validation accepts only these two locales. Migration
`20261114000000_remove_french_locale` converts retired user/clinic preferences to
English and preserves all other fields. It runs through the existing migration
workflow; no live database was changed during implementation. Local HTML
prototypes and component specimens also use English/Arabic only.

Verified: 262 backend tests (34 suites), 117 frontend tests (21 files), both
production builds, six landing/auth browser flows, seven inline prototype script
syntax checks and prototype EN/AR runtime checks. An isolated PostgreSQL check
verified migration conversion, preservation of EN/AR and other fields, and safe
repeat execution. The stopped Sehaty stack and retained data were preserved.


## Admin Operations and Analytics — 2026-11-14

The owner requested the newly ready Figma Admin Overview on top of main
`f55753e`. Operations is at `/admin`; Analytics is at `/admin/analytics`.
The implementation follows populated EN/AR screens, date/value overlays and
the developer handoff, with responsive, compact, loading, partial, empty and
error states. Original SVG assets and source geometry are recorded in
`frontend/src/assets/admin-overview/manifest.json`.

### API and counting contract

- `GET /analytics/operations`: today's clinic-local scheduled bookings,
  completed visits, active queue flow, elapsed mean wait for valid WAITING
  entries, non-retired resources, capacity and attention states. Independent
  booking/queue/slot failures retain successful modules and expose missing
  values as null, never fabricated zeroes.
- `GET /analytics/overview?range=7|30|custom&from=YYYY-MM-DD&to=YYYY-MM-DD&resourceId=...`:
  scheduled booking cohort, completed visits, outcomes, series and resource
  breakdown. The default is seven days through today. Custom dates are inclusive
  and limited to 366 days; the database end boundary is the next local midnight,
  including DST transitions. Thirty days groups seven-day buckets with a final
  partial bucket. DRAFT or slotless bookings are excluded; inconsistent
  slot/resource links are excluded. Resource filtering stays clinic scoped.
- Both endpoints require verified JWT admin identity, current database admin
  role with `read analytics`, and ADMIN membership in the configured single
  clinic (`clinic-main`). Responses contain aggregates, not patient details.
- Operations' scheduled stage is APPROVED without an active queue entry.
  Active queue entries are deduplicated by booking and must match its resource.
  Capacity counts eligible non-BLOCKED slots fully within the clinic day; only
  positive known capacity on ONLINE resources is presented.
- Historical service-start timestamps are absent from QueueEntry. Analytics
  therefore returns null historical waiting-time values and explains why in
  the UI. AnalyticsVisit call timing is not substituted for service start.
- Legacy `/analytics/summary` and `/analytics/export` keep their existing
  recorded-event/creation-date contracts. No schema or domain mutation changed.

### Frontend and integration boundaries

Date/resource filters survive URLs and browser navigation. Exact chart values,
calendar inputs, sorting and resource links work with the returned cohort.
Resource workload links preserve `resourceId` and `date` for Schedule & Slots;
attention/chart/table links preserve `resourceId` for Catalog. Those destination
pages remain the existing Dev2 stubs and are not claimed as delivered here.
Shared admin navigation preserves Users, RBAC, Clinic Staff, Clinic Settings,
and account access. Doctor/patient navigation is retained.

Source screens: [Operations](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=4168-22828),
[Analytics](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=4169-27524),
AR variants `4169:24428` / `4170:27417`, overlays `4172:30407` /
`4172:29773` and [handoff](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=4175-30865).
Frontend ownership overlap was checked against fetched `DEV4-FRONTEND`; its
unmerged reception routes/auth changes were left intact.

Validation: backend build and **257 tests / 33 suites**; frontend production
build and **117 tests / 21 files**; **40 realtime integration checks**; **6 new
HTTPS admin browser flows** plus **9 existing Dev5 browser flows**. Checks cover
real PostgreSQL totals/access control, clinic-local/DST dates, resource filters,
partial/error recovery, exact values/calendar/sorting, Arabic, compact navigation,
390px/320px bounds and existing consultation/notification flows. Browser fixtures
use unique resource names, reconcile shared clinic totals, and clean only their
owned records after each suite, preserving existing preview data. The existing Vite chunk-size
advisory remains.

## Current delivery — 2026-11-10

This section supersedes the historical MVP-only notes below. The owner requested
Workspace, the full Consultation Studio and My Consultations from the official
Figma file, including the private/public report workflow. `Dev5.md` records this
scope amendment. Main is integrated through `ed6ba9c` (OAuth, booking cleanup and admin/RBAC);
Dev1 authentication behavior is retained.

### Delivered flows

| Backlog | Implementation and verification |
| --- | --- |
| #49 | JWT handshake, personal-room isolation, live doctor-resource authorization, legacy room events removed, refreshed-token reconnect and REST recovery; chat and queue contracts retained. |
| #67 | Owned notifications, real unread count and bell, read/read-all, clinic-scoped staff recipients, live updates and a distinct public-report-ready notification. |
| #68 | Admin-only clinic-day metrics, recorded wait/completion measurements, doctor load and idempotent event handling. |
| #69 | Clinic-time weekly Workspace, scoped schedules/slots/arrivals, occurrence-specific booking popovers, signed Dev3 document previews and Dev4 Call/Start. |
| #70 | Five author-private clinical fields, three public report fields, reviewed reason snapshot, versioned Save Progress, public-only review, recoverable Finalize & Complete and patient-owned read-only reports. |
| #71 | My Consultations primary history, patient/reference search, month/report filters, scheduled-date sorting, pagination, details/timeline and finalized report viewer. The scoped patient-history routes remain available from booking details. |
| #72 | Shared Figma shell/controls, official illustrated landing, EN/AR and RTL, responsive dialogs, focus restoration, local native SVG assets, Docker startup/migrations and nginx/MinIO integration. |

### Consultation contract

- Dev5 writes only Consultation, Notification and AnalyticsVisit. Booking and queue
  mutations go through Dev4 QueueService; documents stay with Dev3.
- Private: `clinicalReason`, `clinicalHistory`, `clinicalExamination`,
  `clinicalAssessment`, `clinicalPlan`. Only the record author receives these.
- Public: `note` (summary), `instructions` (recommendations), `nextSteps`, optional
  `sharedReason`. Sharing a reason captures the reviewed wording; editing the
  private reason later does not change the public copy.
- Save requires the current linked resource/membership, an active IN_PROGRESS
  booking and queue entry, and an author-owned DRAFT. The Studio sends its version;
  stale versions produce 409 and preserve the local draft until explicit reload.
  Legacy callers may still omit the draft-save version.
- `POST /doctor/consultations/:bookingId/finalize {version}` freezes DRAFT into
  FINALIZING, invokes the owner completion service, then publishes FINALIZED.
  A failure leaves the saved version available for retry. Patients require both
  DONE and FINALIZED; completing a queue entry alone does not publish a draft.
- Retrying after owner commit or publication failure does not complete the visit
  twice. Already finalized retries return the same report. The report-ready
  notification is emitted once by the successful state transition, with no
  clinical text. Notification delivery failure does not undo a committed report.
- Doctor report viewing and patient `/visits/:bookingId` use the same explicit
  public projection. History rows contain metadata, never clinical notes.
- Existing public note/instructions retain their meaning. The additive report
  migration preserves previously shared DONE summaries. Their legacy report stamp
  comes from the stored update timestamp; it is not a reconstructed queue time.
- Display dates use the scheduled slot and clinic timezone. References use actual
  booking IDs. Details show recorded check-in/completion times; missing start
  times are explicitly unavailable rather than estimated.

New reads: `GET /doctor/consultations` (`q`, `scope`, `month`, `report`, `order`,
`page`) and `GET /doctor/consultations/:bookingId/report`. New primary UI route:
`/doctor/consultations`. Existing doctor and patient routes remain supported.

### Notification read/loading states

Read notifications remain available as history and can be viewed again. Opening
the bell does not change read state. The explicit read action appears only for
unread items; repeating a read is idempotent and the server count remains accurate.
Mark-all is disabled at zero unread, during loading and while a mutation is pending.

Initial loading is separate from a successful empty response. Refreshing cached
items retains them with an accessible loading indicator. A failed load shows an
error/retry without claiming the user is caught up; retrying clears a stale local
mutation error and reloads authoritative state. Error/status roles announce these
states on the full page as well as the bell preview.

Regression coverage includes delayed requests, HTTP503 recovery, mixed read/unread
history, absent read buttons on read items, repeated reads, cached-data failures,
failed mutations and successful recovery. Browser failures are injected only in
that isolated test page; the local user's demo/real notifications are preserved.

### Source and limits

Figma Workspace `3271:446`, Studio `3366:35709` (AR `3366:36318`), My Consultations
`3394:2401` (AR `3394:3912`), plus the field editor, share-reason, review, completed,
filter, details and report-viewer contexts. Generated prototype choices were
replaced with real editing, authorization and persistence. Fixture badges, sample
SH references, fake failure keys and simulated controls are not application data.
Mobile layouts adapt the source to the narrower viewport.

The five formerly unavailable Arabic mobile landing selections were retrieved
with full contexts and screenshots. Their source positions, responsive receptionist
crop, patient window, called card and original SVG layers now replace those earlier
approximations. There are 38 recorded local landing assets; their non-empty files,
byte counts and native root geometry are checked. English and Arabic are the only supported interface languages. No claim of pixel equality across every Figma variant
or native exported animation timeline is made.

Out of scope remain schedule editing, queue reordering, prescriptions, full EHR,
autosave/revision-history UI, advanced analytics, Redis and notification retries.
The landing Contact action stays inactive at the owner's request. Other developers'
unfinished screens remain their responsibility; importing main also brings Dev1's
OAuth implementation. External provider setup remains deployment configuration.

### Current validation

- Backend: 247 tests in 32 suites; Docker/Nest production build.
- Frontend: 107 tests in 20 files; Docker/Vite production build.
- Forty Nest/JWT/Socket.IO/PostgreSQL integration checks, including report privacy,
  stale versions, failures before/after queue commit, publication recovery,
  idempotent finalization/notification, chat, room isolation and analytics.
- Three independent PostgreSQL concurrency scenarios: overlapping first saves,
  resource reassignment/ownership takeover attempts, and save racing finalization.
- HTTPS browser evidence includes the full doctor lifecycle, save/reload, reviewed
  reason snapshots, patient-only report viewing, real history filters/sort, dialog
  focus return, notifications, analytics, Arabic/mobile bounds and original landing
  artwork/reversible story/reduced motion. All 14 HTTPS browser flows passed
  against the final combined branch (9 authenticated and 5 public landing flows).
- All 14 local migrations are applied; nginx configuration validates. Existing
  preview data is preserved. Verification uses disposable database/MinIO fixtures
  and cleans them up; no reset was run.

Commands (from the repository root):

```sh
npm --prefix backend test -- --runInBand
npm --prefix frontend test
docker compose build backend frontend
docker compose up -d backend frontend
docker compose exec -T backend npm run verify:realtime
docker compose exec -T backend npm run verify:doctor-concurrency
npm --prefix frontend run test:e2e
docker compose exec -T backend npx prisma migrate status
docker compose exec -T nginx nginx -t
```

Final integration review resolved the two shared-registration conflicts by
preserving both DoctorModule/RbacModule and both doctor/admin frontend routes.
All seven Dev5 acceptance checklists are complete. Delivery is through PR #74;
GitHub records the actual merge and linked issue closure status.

---

The following sections are dated historical checkpoints; current behavior and
scope are defined above.


Dev5 owns notifications, analytics, shared realtime, the doctor workspace,
consultation notes, scoped patient history, shared UI/i18n and platform wiring.
This implementation follows `Dev5.md`; it does not add schedule editing,
queue reordering, prescriptions, autosave, a medical-record platform or a second
component library.

## Ownership and authorization

- Dev1 supplies authentication and JWT identity. Clients never select a trusted
  user, doctor or resource ID.
- Dev2's `findDoctorResourceByUserId` supplies the doctor's linked DOCTOR resource
  and current DOCTOR clinic membership. The current application uses `clinic-main`.
- Dev3 owns booking/document writes. Doctor APIs select only authorized booking,
  patient and document metadata. Private object keys are not returned by Dev5 APIs;
  previews use Dev3's authorized signed-URL endpoint. The appointment reason comes
  from Dev3's nullable Booking.reason field and appears read only in the booking
  popup and consultation. Existing bookings without a reason show a translated
  empty state; visit type remains a separate value.
- Dev4 owns queue transitions. The frontend calls the existing call/start/complete
  APIs. Saving a consultation never changes Booking or QueueEntry directly.
- Dev5 writes Consultation, Notification and its own AnalyticsVisit read model.

A doctor can read approved or later assigned appointments, and patients previously
seen through their own consultation. Drafts and reception reviews remain private.
This follows the doctor read states in Dev3 BookingAccessService. Other doctors' notes are hidden. Saving
requires a current resource/membership check and an IN_PROGRESS booking; completed
notes are read-only. The save transaction is serializable and the booking ID is
unique. Patient summaries require that patient's own DONE booking.

## Routes

| Route | Access | Purpose |
| --- | --- | --- |
| `GET /notifications` | JWT user | Newest 50 notifications |
| `GET /notifications/unread-count` | JWT user | Total unread count, including older items |
| `POST /notifications/:id/read` | Owner | Mark one read |
| `POST /notifications/read-all` | JWT user | Mark own notifications read |
| `GET /analytics/summary` | Admin | Clinic-local day metrics |
| `GET /analytics/export` | Admin | JSON summary |
| `GET /doctor/day?date=YYYY-MM-DD` | Linked doctor | Schedule, slots, bookings and queue |
| `GET /doctor/week?date=YYYY-MM-DD` | Linked doctor | Seven clinic-local days, starting Monday |
| `GET /doctor/patients?q=` | Linked doctor | Name search within doctor scope |
| `GET /doctor/patients/:id` | Linked doctor | Allowed visits/documents/own notes |
| `GET /doctor/consultations/:bookingId` | Linked doctor | Authorized visit and own note |
| `PUT /doctor/consultations/:bookingId` | Linked doctor | Save `{ note, instructions }` |
| `GET /visits` | Patient | Own completed summaries |
| `GET /visits/:bookingId` | Patient owner | Completed visit summary |

Frontend routes: `/notifications`, `/admin/analytics`, `/doctor`,
`/doctor/consultations/:bookingId`, `/doctor/patients`,
`/doctor/patients/:patientId`, `/visits`, `/visits/:bookingId`.

## Analytics measurement coverage

The shared QueueEntry schema has no call/completion timestamps. AnalyticsVisit
records actual event-receipt times from `patient.called` and
`consultation.completed`, using atomic, idempotent inserts. It never estimates
wait by subtracting an old queue time from the current clock. Duplicate events
preserve the first measurement. Metrics cover activity recorded after this
migration/deployment; historical wait/completion times cannot be reconstructed.
Bookings use clinic-local day boundaries, including daylight-saving changes.
No measured wait is returned as `null`, and the dashboard shows an empty value.

## Realtime

`SocketProvider` supplies the access JWT through `auth.token`, updates the
connection when the token changes, and clears credentials and buffers on logout.
The server disconnects a socket at access-token expiry. A forced server
disconnection triggers one refresh attempt per token; a late refresh cannot
reconnect a logged-out session. Personal rooms come only from JWT `sub`.

The doctor board joins only the server-resolved resource. After reconnection it
rejoins and reloads REST data. Notifications similarly reload after reconnecting.
See `backend/DEV4_API_CONTRACTS.md` for the shared event payloads.

## Run and verify

Copy `.env.example` to `.env` only for a new setup; preserve existing database
credentials and volumes when updating. Configure the existing local TLS
certificate files as described in README. Frontend API/socket variables are
build-time values; the default uses the same-origin nginx proxies.

```sh
docker compose up -d --build
docker compose exec backend npx prisma migrate status
```

Backend startup applies migrations before listening. The additive Dev5 migration
creates Consultation and AnalyticsVisit; it does not reset existing tables.

```sh
cd backend
npm ci
npm test -- --runInBand
npm run build
cd ../frontend
npm ci
npm test
npm run build
npm run test:e2e
```

The browser suite requires local Docker services, the `clinic-main` clinic,
existing RBAC roles, and installed Google Chrome. It creates disposable accounts
and appointment fixtures, performs real login and the doctor/patient/admin
flows, and removes its fixtures and private MinIO object in `afterAll`. It also verifies
that signed document previews work through HTTPS and unsigned requests fail.
Do not run it against production.

```sh
docker compose exec backend npm run verify:realtime
docker compose exec backend npm run verify:doctor-concurrency
```

The realtime verification starts an isolated local Nest listener using real
Prisma services and PostgreSQL inside one rollback-only transaction. JWTs use an
ephemeral test secret and do not exercise the login endpoint; the browser suite
covers actual login. Fixtures, chat messages, notes and notifications are rolled
back. Run this verification in development/test only.

## Design reference and integration status

Official Figma file: https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ
Doctor desktop frame: `3271:446`; Arabic RTL frame: `3271:2044`.
The doctor design was originally inspected through the user's authenticated
Chrome while the connector required reauthentication. The connector became
available during the 2026-11-10 landing follow-up described below. The doctor design supplies a
weekly schedule with live queue state inside slots. The agreed completion scope
is Dev5.md; functional browser checks are not a claim of full visual matching.

Work is tracked in #49 and #67–#72. Issues remain open for review of draft PR #74.

## Private document proxy

Dev3 stores private MinIO object keys, not public document URLs. Doctor preview
buttons request `GET /booking/:id/staff/documents/:docId` with the existing access
JWT. That service checks current booking and clinic access before signing. The
HTTPS proxy preserves the signed URI, query and original Host for
`/sehaty-documents/` and the existing `/sihaty-documents/` bucket. A custom bucket
name requires a matching nginx location. Public avatar routes remain separate.

If a bind-mounted nginx configuration was replaced during a Git update, recreate
only that local container to refresh its file mount and upstream addresses:

```sh
docker compose up -d --no-deps --force-recreate nginx
```

## Verified design references and agreed MVP scope

The doctor workspace uses the official EN/AR lockups and compact symbol exported
from Figma, with native SVG dimensions preserved. Source nodes and placements are
in `frontend/src/assets/brand/README.md`. Inspected properties include canvas
`#F5F5EE`, sidebar `#104F46`, highlight `#DDEC94`, border `#D3DED4`, primary text
`#19372E`, secondary text `#486255`, 244/72 px sidebar modes, Space Grotesk for
Latin and Tajawal for Arabic. The booking popup is anchored to its actual slot,
clamped to the viewport and returns keyboard focus when dismissed.

The user confirmed `Dev5.md` as the source of truth. Consultation notes and
instructions are shared with the booking patient after completion, as the doctor
form explains. The newer Figma private-draft/report fields and versioned
finalization are outside this MVP. Figma supplies visual references where they
fit the agreed scope; full matching of those expanded screens is not a completion
requirement for this implementation.

After the latest main merge, queue staff access requires the corresponding live
clinic membership. Submission notifications follow that same clinic/role scope,
including when a user has multiple JWT roles. Tests also deny orphaned staff
accounts and hide pre-approval bookings from doctor read APIs.

## MVP verification checkpoint — 2026-11-09

The user confirmed that Dev5.md defines the scope. Its final checklist now records
verified implementation status. Notifications, admin analytics, authenticated
realtime, doctor scheduling/actions, shared consultation notes, scoped patient
history, EN/AR and Docker wiring are implemented in draft PR #74.

The consultation, visit history and patient summary use the booking slot's
scheduled date and actual clinic. Last visit means the latest completed scheduled
visit, not booking creation. Missing historical dates stay empty. The server also
returns display-only clinic-local wall times alongside canonical UTC instants;
clients localize those display values without recomputing timezone rules. This
avoids the observed one-hour difference between Node and the installed Chrome
for Africa/Casablanca. Queue actions and stored timestamps still use canonical
IDs and instants.

`verify:doctor-concurrency` uses separate real PostgreSQL transactions and a
barrier to overlap first saves. One wins and one returns 409; only one owned row
exists. It also pauses a real scope lookup while reassigning its disposable
resource and verifies that concurrent stale/replacement writes cannot take over
the note. These are test fixtures only; the implementation never reassigns a
Resource. All generated fixture rows are removed in `finally` and cleanup is
checked. This differs from `verify:realtime`, whose writes are rolled back.

Dev3's optional appointment reason was integrated from main commit `1da6acd`.
The authorized consultation response includes `booking.reason`; the doctor popup
and consultation display it as escaped text, preserving line breaks. Dev5 does
not add a Booking write or an editing control. EN/AR include reason and
missing-reason labels. Existing null values remain valid.

Final validation after integration: 213 backend tests, 72 frontend tests, both
production builds, 38 actual Nest/JWT/PostgreSQL checks and all five HTTPS browser
flows passed. The reason checks cover the authorized value, null values, denied
access, plain-text rendering and both doctor views. All 12 migrations are applied
locally, including Dev3's additive reason migration; existing data was not reset.
The separate concurrency verification above also passed before this read-only
field integration. Historical analytics measurement limits remain applicable.
No PR has been merged by this work.

## Visual follow-up — patient pages

A populated manual preview exposed presentation gaps that the functional checks
had not caught: Tailwind's heading reset left patient-page titles at body size,
and inactive sidebar links could inherit the older global blue hover color.
Doctor-scoped styles now restore heading hierarchy and keep sidebar hover/focus
within the doctor palette. My patients reuses FormField, SInput, SAvatar and
SButton for the search panel and patient rows, with responsive clinic-local visit
dates and a translated no-completed-visit state. Breadcrumbs identify the current
patient or consultation section. Backend reads and authorization are unchanged.

Verified after rebuilding the frontend: all 72 frontend tests and five HTTPS
browser flows pass. Additional browser inspection verified the 30px patient title,
search filtering, sidebar hover color, and Arabic layout at 390px without page
overflow. Desktop and Arabic mobile screenshots were inspected. These checks
address the reported views; they do not assert complete Figma visual matching.

The next manual screenshots exposed the same raw-control presentation in Dev1's
Profile and Settings pages. Those existing views now reuse FormField, SInput and
SButton with a shared, scoped account stylesheet for cards, responsive form rows,
file selection, roles and feedback. The shared doctor shell labels profile,
settings and notifications correctly in the breadcrumb and highlights the active
footer link. This is frontend presentation integration in Dev1-owned screens;
profile/2FA requests, state, validation and backend code remain unchanged.

All 72 existing frontend tests, including the profile, avatar and 2FA behavior
suites, pass; the production frontend build passes. Browser inspection checked
profile read-only/dirty states, current breadcrumbs and responsive layouts at
390px in RTL. The 2FA challenge/cancel UI was inspected with an intercepted fake
response: no real code email was sent and the doctor's 2FA was not changed. The
existing English labels in those Dev1 screens were preserved in this UI pass.


## Shared action and public-page follow-up — 2026-11-09

The booking popup now groups metadata, reason, documents and actions, keeps status
badges compact, and explains when an approved appointment still needs reception
check-in. Call/Start remain restricted to the existing queue states. Consultation
and patient-history links use the same shared button appearance as actions;
back links, preview loading, keyboard focus and refresh states are consistent.

The existing SButton implementation supplies the shared SButtonLink variant,
loading state and native spinner. Navigation stays an anchor; ordinary buttons
no longer submit a surrounding form by default. Submit controls explicitly keep
`type="submit"`. Three component tests cover those behavior contracts.

On small screens the anchored popup uses bottom placement, including in RTL.
This fixes an observed negative horizontal position from desktop left placement.
The browser regression checks viewport bounds, Escape dismissal and restored
trigger focus. A separate inspection confirmed an approved booking has the
check-in hint and no Call action; its Arabic 390px popup stays inside the viewport.
Disposable inspection fixtures were removed; the user's local preview was kept.

The public landing page reuses the exported EN/AR logos and shared controls with
scoped doctor-brand styles. EN/AR text, keyboard skip navigation and 320/390px
layouts are verified. Hardcoded provider availability, operating hours and
invented live statistics were removed. Account links use the existing login and
registration routes. This page is not a claim of exact Figma matching or of
implementing teammates' booking/search/queue frontend screens.

Latest frontend verification: 75 tests in 15 files, production Docker/Vite build,
and six HTTPS browser flows passed. These six include the existing five Dev5
flows and public-page keyboard/account navigation, translations, original logo
geometry and narrow RTL bounds. Desktop and Arabic mobile screenshots of the
landing and popup were inspected. The rebuilt frontend is served locally through
nginx; backend services and existing preview data were preserved. Vite still
reports its non-failing bundle-size warning.

The user explicitly narrowed this follow-up to Dev5.md. Dev1's login/register
screens and authentication logic were not changed. The separately diagnosed
missing auth palette and unwired provider buttons remain Dev1 work. The clinic
settings shell now disables its unwired Save action and explains unavailability;
clinic mutation APIs and the search/queue destination stubs remain owner work.
PR #74 remains a draft and the tracking issues stay open for review.


## Official Figma landing implementation — 2026-11-10

The owner requested the official landing instead of the previous custom layout,
and specified that Arabic should use the Figma RTL composition. The source is
[Desktop EN 2410:243](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ/SEHATY?node-id=2410-243),
Desktop AR 2410:1195 and the Mobile EN/AR sections 2410:2147 / 2410:3815.

The connector was reauthenticated successfully. Detailed context, screenshots,
written A–L motion guidance and original SVG masters were retrieved directly.
The handoff describes 21 key moments of one future scroll-driven story, not 21
independent production sections. The implementation uses a pinned visit scene,
whole-pose changes, the connected roles section, final sign-in invitation and
editorial footer. With reduced motion the narrative becomes ordinary readable
static moments, without a long empty pin. `get_motion_context` returned no native
animated nodes; scroll interpolation follows the written motion map, not an
exported animation timeline.

The existing SButtonLink and LanguageSwitcher are reused. The switcher gains an
optional compact Radix menu; its existing radio presentation remains available.
All public account actions use `/login`, following the source. EN and AR use their
separate layouts, original light-surface logos and mobile vignettes. English and Arabic use their source compositions. Contact
is intentionally inactive at the owner's request. No auth screens or backend
contracts were changed.

Thirty-one original local SVGs are recorded in
`frontend/src/assets/landing/manifest.json`; root geometry is preserved and the
artwork wrapper applies the scene transform. The mobile architectural vignette
uses its separate 112×176 asset. Compact wordmarks use the native text/component
geometry from the source. No screenshot is shipped as the webpage, and no runtime
URL points to temporary Figma assets. The illustrated Lina/SH-0930 request is
presentation content, not a live patient record; scrolling never calls booking,
review or queue mutation APIs.

Verification: 75 frontend tests, Docker/Vite production build and all nine HTTPS
browser flows passed on the rebuilt frontend. The four landing flows cover
keyboard/sign-in navigation, Arabic menu/asset geometry and 320/390px bounds,
reversible request-to-completion presentation without domain writes, and reduced
motion/language switching. The original five integration flows also pass. Desktop EN/AR and
mobile EN/AR hero renders, the roles/footer and EN scene states were inspected.
All 31 SVG files have non-empty content and unchanged native dimensions.

The connector subsequently reached its Education-plan call limit. Of 64 retained
moment/layout metadata reads, five AR mobile reads were limited; those slots
reuse the related captured AR actor placements and matching mobile scene layout.
Full independent comparison of every intermediate AR moment and all other Dev5
Figma screens is still pending. The checked browser behavior is not a claim that
the entire frontend is pixel-identical to every expanded Figma frame. Source
references and these limits are kept in the landing folder README. Existing user
preview data remains available; temporary integration fixtures were cleaned up.


## Official Figma shared shell and Dev5 views — 2026-11-10

The owner requested the remaining Dev5 pages and reusable components from the
same Figma file. Connector reads are working again. Detailed context and rendered
references were inspected for global shell page `2003:253`, doctor EN/AR sidebars
`3271:447` / `3271:2045`, compact master `2002:966`, patient sidebar `2002:827`,
mobile drawer `2009:4848`, utility header `3271:644`, notification/empty popups
`2002:1409` / `2002:1469`, language/account menus `2002:1821` / `2002:1851`, and
shared buttons, inputs and cards. Source IDs and adaptations are recorded in
`frontend/src/components/layout/README.md` and `frontend/src/assets/shell/README.md`.

A single role-driven AppShell replaces the separate doctor and older patient/admin
shells. Expanded 244px and compact 72px navigation, original EN/AR lockups, actual
account data, active-state geometry, notification count/preview, language menu,
settings/account actions, mobile drawer and clinic/breadcrumb header are shared.
The notification preview uses current provider data and the existing mark-all API.
Popover dismissal restores focus; nested mobile sheets stay within the viewport.
Only English and Arabic are supported, matching the Figma shell references. Shared styles are scoped to the authenticated shell; Dev1 AuthPage and its
login/register styling are unchanged. Existing owner destination routes remain.

Twenty-two unchanged local SVG icon exports retain their 20×20 root dimensions.
ShellIcon uses those original shapes as masks at native size, with the Figma
foreground color for each state. Brand geometry remains unchanged and unmirrored.
Existing shared SButton, FormField/SInput, AppCard, SAvatar and StatusBadge are
reused with scoped style variables, preserving their older defaults elsewhere.

Doctor workspace `3271:446` supplies the bounded desktop calendar reference and
signed-in doctor card. Consultation `3366:35709` supplies the paired form/document
panels and persistent actions. The implementation deliberately retains the MVP's
two shared fields rather than private clinical notes, report versions or a
separate publication lifecycle. Unsaved note/instruction edits appear as text in
a clearly marked preview, without API requests. Save/complete still uses the
existing save-before-Dev4-complete sequence. The patient receives the same document
presentation for an authorized completed visit. Patient history, notification
center and measured analytics reuse the shared surfaces/controls. My Patients
retains its scoped MVP route; the expanded Figma My Consultations application is
not introduced. Admin resource/schedule screens remain with Dev2.

Visual review included desktop workspace, consultation, patient list/history,
patient summary, notification preview/page and analytics, plus Arabic mobile
board, drawer, account/language sheets and consultation. The mobile sheet was
corrected after screenshot review exposed a transformed popper containing block:
it now measures x=12, width=366 at390px and passes a separate320px bounds check.
User preview data is retained; screenshot and browser fixtures are disposable.

This pass does not claim every intermediate landing state or expanded clinical
screen is pixel-identical. The five earlier quota-limited AR landing selections
remain documented in the landing README. No backend/schema/auth implementation
or teammate domain mutations are included in this visual follow-up.

Final verification for this pass: **76 frontend tests in 15 files**, **10 HTTPS
Playwright flows**, Docker/Vite production build and nginx configuration/reload
passed. The six authenticated flows cover save/complete and persisted summaries,
scoped patient history, notification preview/marking, recorded admin analytics,
Arabic mobile booking panels, compact navigation, keyboard language selection,
Escape/focus return and a 320px mobile sheet bounds assertion. Four public flows
cover the illustrated landing. All 22 shell SVG roots were checked against their
manifest; all 31 landing assets retain their previously verified dimensions.
The existing non-failing Vite bundle warning remains. Unchanged backend evidence
from the earlier checkpoint is retained, rather than claimed as rerun here.

## In-progress slot details regression — 2026-11-10

An active booking can appear in its original scheduled slot and today's arrivals.
The board selected popovers by booking ID alone, opening both occurrences at once;
the competing Radix layers immediately dismissed the details. A browser regression
reproduced the failure against the previous served build (zero visible dialogs).

Selection now includes the day, slot/arrival and booking ID. A dismissal from an
older occurrence cannot clear a newer selection. Authorized detail requests still
use the booking ID, and no queue or booking state is changed by opening a card.

Verification: 76 frontend unit tests, Docker production build, nginx validation and
all seven authenticated HTTPS browser flows passed. The new regression models the
carry-over read response and opens both occurrences on desktop and 390px mobile,
checking one dialog, real authorized details and Escape/focus return. The existing
real lifecycle flow now also closes and reopens an IN_PROGRESS visit before opening
its consultation. Disposable fixtures were cleaned up; user preview data remains.
The four unchanged landing checks retain their previous passing result.
