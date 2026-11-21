# Application language review — 21 November 2026

English, French and Arabic are the supported interface languages. Arabic uses
RTL; English and French use LTR. This review covers the current routed app,
including the shared screens owned by other developers.

## Behavior and fixes

- The saved browser language takes priority over browser-language detection.
  Landing → login → registration → sign-in → dashboard and reloads preserve it,
  including when the account's stored preference differs from that UI choice.
- Saving a profile name no longer silently resets the interface language. Saving
  an explicitly changed language preference still changes the interface.
- User/role administration, permission labels, generic loading/error states,
  required hints, toast dismissal, password controls and OTP input labels use
  translations. Known server errors have translated messages; unknown errors
  have a translated fallback on the updated screens.
- Login and registration use translated validation instead of native browser
  validation popups whose language can differ from the app.
- Arabic plural forms cover zero, one, two, few, many and other. The missing
  doctor slot/session forms previously allowed English fallback for counts of two.
- Known document types, including RESULTS, are translated in dashboard,
  appointment, document and reception views. Yesterday is translated in chat.
- Arabic password fields reserve space on the visibility button's side.
  Patient report time ranges retain start-to-end ordering within RTL text.
- Landing artwork no longer causes horizontal page overflow at 1280px.
- Active auth routes import their current pages directly instead of importing
  the unused legacy auth screen through its barrel.

## Browser coverage

Chrome exercised the following screens in **each of EN, FR and AR**. Captures
include rendered text, accessible labels/placeholders and full-page screenshots.

| Area | Screens and states |
| --- | --- |
| Public | Landing, login, registration, privacy, terms, 401, 403, 404, 500; selected-language handoff, sign-in and reload |
| Patient | Dashboard, appointments/details, documents, visit list, finalized report, find care, booking workspace/submitted booking, chat; cancellation confirmation |
| Doctor | Weekly board and booking popover, consultation history, patients/history, consultation studio; editable note, reason sharing, finalization review and completed state |
| Reception | Today, reviews, queue, messages, visits, booking/document review |
| Admin | Operations, analytics, resources, schedules, users/details, roles, staff, clinic settings; resource validation/discard, staff lookup, custom dates, exact values, duration editing |
| Shared account | Notifications for every role; populated unread/read notifications; profile, preferences and security; login OTP and security-code form |
| Narrow layout | 390px main workspace for each role and finalized patient reports |

There are **246 distinct captured page/state views** after normalizing disposable
record IDs: 82 per language. This is a coverage count, not a claim that the app
has 246 separate screens. Rendered copy was reviewed alongside source/catalog
checks, and screenshots were inspected for layout and RTL problems. The actual
Arabic login handoff already worked on the initial running build; the regression
test now protects it. The separate profile-save reset was reproduced in code
and fixed.

The browser fixture uses generated accounts, one booking/resource and a test PDF.
Queue transitions and report finalization use the real backend; fixture data is
cleaned afterward. OTP responses are simulated for rendering checks, without
changing real users' two-factor settings. Shared staff, role and clinic data is
not rewritten by this review.

## Verification

- Frontend unit/component tests after integrating main's PR #122:
  **337 passed, 0 failed** (324 before that integration).
- Full language browser suite: **18 passed**.
- After the final document-label/RTL/copy changes: **9 affected browser scenarios
  passed**, including populated notifications in all three languages.
- The merged-main publication check also passed the 18 language scenarios and
  10 doctor/notification scenarios. Admin Overview passed all 8 scenarios on its
  final run; its cohort assertion now compares the active range with its matching
  API response, and exports assert HTTP 200 as well as downloaded contents.
- Production frontend build and Docker frontend rebuild/startup passed.
- `npm run audit:i18n`: **181 reachable source files, 0 hardcoded JSX text/label
  candidates**. This follows static/dynamic app imports, rather than counting
  unused design samples as live screens.
- All required catalog keys are present, Arabic plural families are complete,
  and there are no empty shared-catalog translations. `git diff --check` passes.

Reproduce against the running local Compose app:

```sh
cd frontend
npm test
npm run audit:i18n
npm run build
npx playwright test e2e/language-review.spec.ts
```

Local review artifacts are under `/tmp/sehaty-language-review/`. They contain
development data and should not be committed. The Vite bundle-size advisory is
still present; it does not fail the build.

## Practical limits

Names, clinical notes, chat messages, uploaded files, resource names and canonical
timezone identifiers are data, not interface translations. They retain their
original language. Language names in the picker use their native spelling.

Captured routes, dialogs and fixture states were checked. This does not assert
that every possible server response, external OAuth provider screen, browser PDF
viewer, uploaded document, operating-system prompt or future teammate change has
been manually proofread. Catalog/source coverage alone cannot establish that.
This report records the demonstrated scope instead of claiming unconditional
100% coverage of every possible runtime sentence.

Main's PR #122 was integrated before publication, preserving OAuth two-factor
verification and its new French tests. The merge retained the profile-language
regression and updated OAuth test expectations for the translated error/OTP labels.
This review does not close issues; the Git history records publication.
