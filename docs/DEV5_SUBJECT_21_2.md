# Dev5 alignment with subject 21.2

Updated 2026-11-20. Scope: Dev5 implementation on top of main `5885870`.
The authoritative [subject PDF](../ft_transandance.pdf) is version 21.2;
page references below use its printed page numbers.

## Requirements and behavior

| Subject requirement | Dev5 implementation |
| --- | --- |
| Advanced analytics, p19: interactive charts, real-time updates, export, date ranges/filters | `/admin/analytics` retains the existing trend/outcome charts, values dialog, sorting and custom/resource filters. A successful business mutation or booking/queue owner event invalidates authorized admins' personal rooms. Active Operations/Analytics pages reload authorized REST data. CSV and JSON downloads use the exact selected query. |
| Complete notifications, p12: creation, update and deletion actions | Explicit HTTP mutation coverage plus the existing clinical event listeners and a new post-commit chat event. Persisted notifications feed the existing bell, unread count, center and read controls. |
| Multiple languages, p13: at least three complete translations and switcher | Retain main's English/Arabic/French restoration, replacing the previous owner decision for EN/AR only. All three shared/patient/reception catalogs have aligned required keys. Dev5 export/action/chat labels are translated, including French formatting of patient-summary dates. |
| RTL, p13: mirrored layout and direction switching | Existing shared/doctor/admin layouts and dialogs retain Arabic RTL. English and French use LTR. Mobile dialogs and analytics widths are exercised in Chrome. |
| Custom design system, p12: at least 10 reusable components, palette/type/icons | Existing shared `SButton`, `FormField`, `AppCard`, `SAvatar`, `SToast`, `StatusBadge`, `InlineState`, `RefreshButton`, `LiveIndicator`, `WizardStepper` and other components remain in `frontend/src/components/ui`. New controls reuse them and existing tokens/icons. |
| Mandatory HTTPS, p9 | Backend, frontend HTTP proxy, PostgreSQL and MinIO have no published host ports in Compose. Browser/script requests use nginx HTTPS; sockets use WSS. Internal container HTTP remains allowed. Vite hot reload uses the local certificate and HTTPS API defaults. |

These are implementations and test evidence, not awarded module points or a
guarantee of 125/100. Complete multilingual coverage requires reviewing real
screens as well as catalog keys. Team-wide module eligibility remains a team
evaluation task.

## Analytics contract

- `GET /analytics/overview` and `GET /analytics/export` share
  `AdminOverviewService.analytics`, including current database admin role,
  `read analytics` grant and `clinic-main` ADMIN membership checks.
- Both accept `range=7|30|custom`, `from`, `to` and `resourceId`. Existing clinic
  timezone/DST handling, range validation and resource scoping are reused.
- The export endpoint returns filtered aggregate JSON. The authenticated UI can
  download that result as JSON or CSV. It never requests all patient records or
  exports private notes, documents or account data.
- CSV has stable field identifiers, quoted UTF-8 cells/BOM for Arabic names,
  escaped quotes, and spreadsheet-formula protection for untrusted names.
- Historical service wait remains null/unavailable because reliable service-start
  history is absent. Exports preserve this distinction instead of reporting zero.
- `analytics.updated` contains an empty object, sent only to users whose current
  role/grant/clinic membership match the dashboard's checks. The event conveys no
  metrics or clinical data. REST checks authorization again on every reload.
- Server and client coalesce bursts. The client avoids overlapping automatic
  requests, reloads on reconnect/focus/visibility recovery and has a 30-second
  fallback for missed events. Hidden tabs pause refresh; unmount removes timers
  and listeners. Manual refresh/error recovery remain available.

## Notification recipient and coverage policy

`MutationNotificationsInterceptor` is registered through Nest's global
`APP_INTERCEPTOR`. It observes successful HTTP controller results after the
underlying service/transaction resolves. It does not write any owner's business
model. Its explicit route table is in
`backend/src/notifications/mutation-notifications.interceptor.ts`.

| Action family | Recipient and safe content |
| --- | --- |
| Resource create/update/delete, schedule create/update/delete, slot generation | Verified acting user; entity/action only |
| Clinic update; clinic-member add/change/remove; user-role/role-permission changes | Verified acting user; entity/action only |
| Profile update, avatar upload/removal, successful 2FA enable/disable verification | Verified acting user; entity/action only |
| Account registration | Created user's ID from the successful server response; entity/action only |
| Booking draft/create/hold attachment/reason edit/submit/cancel/review actions | Verified acting user confirmation; existing submitted/approved/rejected events retain their recipient-specific notices |
| Slot hold/release/book and queue enqueue/call/start/complete | Verified acting user confirmation; existing patient check-in/call/movement/consultation notices are preserved |
| Document upload/replacement/review/deletion; consultation save/finalize | Verified acting user confirmation; existing document-review and finalized-report recipient notices remain |
| New chat message | Booking patient for a staff sender; current matching clinic ADMIN/reception members with corresponding application roles for a patient sender. Exclude the sender. Include booking ID only, never message text. |

Clinical notifications and actor confirmations serve different purposes and may
both result from one action. Generic confirmations have no clinical detail or
resource deep link; opening one marks it read. Chat alerts link only to the
patient/reception chat workspace where supported. Existing notification wire
event remains `notification`; no legacy event or room authentication is restored.

Session login/refresh/logout, OTP challenges and notification acknowledgements
are not business CRUD notifications. Read acknowledgements never trigger more
notifications. Infrastructure rows, database migrations, seeds, derived counters
and temporary-hold housekeeping are not turned into per-row alerts. HTTP mutation
coverage is checked against the actual controller declarations so newly added
business write endpoints must receive an explicit policy.

Failed/forbidden/rolled-back requests generate no success notification. Delivery
failure after a domain commit is logged without falsely failing the action and
inviting a duplicate write. This remains the existing in-process event/persistence
architecture; no durable outbox, retry engine or exactly-once guarantee is claimed.

## Verification

Commands from the repository root:

```sh
cd backend
npm ci
npm run build
npm test -- --runInBand
cd ../frontend
npm ci
npm test
npm run build
cd ..
docker compose build backend frontend
docker compose up -d --no-build
docker compose exec backend npm run verify:realtime
cd frontend
npx playwright test e2e/admin-overview.spec.ts e2e/dev5.spec.ts
```

Tests cover failed-write notification suppression, actor identity/privacy,
acknowledgement recursion, current admin invalidation permissions, burst handling,
cleanup/reconnect recovery, exact export filters, spreadsheet-safe CSV,
three-language catalog coverage and patient-summary French dates. A 320px native
date-input clipping issue found during visual review was fixed by stacking the
range fields on mobile; Chrome checks verify both inputs stay within the dialog
in French and Arabic. Browser tests
use disposable fixture accounts/data and clean those up without resetting the
existing database. Runtime HTTPS checks verify the application API remains
reachable on 443, HTTP redirects, and ports 3000/5173/9000/9001 no longer accept
connections to this deployment.

Verified in this work:

- Backend: **284 tests, 38 suites passed**; Nest/Prisma build passed.
- Frontend: **318 tests, 45 files passed**; Vite production build passed.
- Realtime security/integration: **40 checks passed**, with transactional fixture rollback.
- Chrome: **8 Admin Overview scenarios and 10 Dev5 doctor/notification scenarios
  passed**, including real filtered downloads, a socket-triggered refresh within
  five seconds, private offline chat alerts and EN/AR/FR mobile behavior.
- Compose backend/frontend image builds and startup passed with retained volumes.
  HTTPS API returned 200; HTTP returned a 301 redirect. Application bypass ports
  3000/5173 and storage ports 9000/9001 refused connections. Vite's optional TLS
  development server also returned 200 and was stopped after its smoke check.
- Three-language required-key coverage passed for all shared, patient and reception
  catalogs. French patient dates are verified as French rather than English.

The subsequent app-wide language review (21 November) expanded this to **324
frontend tests and 18 language browser scenarios**, with 246 captured page/state
views across EN/FR/AR and a final 9-scenario affected-screen rerun. It also fixed
language persistence, untranslated admin/shared controls, Arabic plural fallbacks
and RTL credential/report spacing. See [the language review](APP_LANGUAGE_REVIEW.md)
for exact coverage, reproduction commands and limits; the earlier counts above
remain the evidence for the preceding backend/compliance changes.

Before publication, main's PR #122 (OAuth two-factor authentication and French
support) was merged and the combined source passed **299 backend tests and 337
frontend tests**, plus both production builds. The language and doctor/
notification browser suites passed 28 scenarios; the Admin Overview suite passed
all 8 scenarios after correcting a test that reused a 7-day resource count for a
30-day cohort. Export checks assert both the HTTP result and downloaded contents.

Vite reports a bundle-size advisory; it is not a browser JavaScript error. No
backend or frontend dependency upgrades or schema changes were made for this work.

## Remaining team responsibilities

- Actual curriculum logins and named PO/PM/Tech Lead, management process,
  module selections/points and individual contributions still need the team's
  confirmed README content. Dev5 evidence/AI-use notes are now linked there.
- User deletion/permissions and organization create/delete are their domain
  owners' work if the corresponding major modules are selected. A clinic-member
  deletion does not implement organization or user deletion.
- No public API-key module, friendship system, game or audit log is added.
- The module list must be counted only after its full criteria are demonstrated;
  the restored third language changes the previous candidate point calculation.

## Sources

- [Subject 21.2](../ft_transandance.pdf), printed p8–9, p11–14, p19, p27–30.
- [Nest interceptors](https://docs.nestjs.com/interceptors) and
  [events](https://docs.nestjs.com/techniques/events).
- [Socket.IO client events and listener cleanup](https://socket.io/docs/v4/client-api/).
