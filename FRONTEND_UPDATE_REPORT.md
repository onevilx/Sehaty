# Frontend update — 19 November 2026

Branch: `dev2-admin-frontend`. Includes latest `main` (`2e127a4`), Dev4 (`278ee50`), and our saved `dev4-fixes` (`e555a0a`).

## Reception

- Kept Dev4's English/Arabic translations and notification behavior, including unread counts, mark-one/mark-all-read, and links to booking reviews.
- Reused the global shell, Admin controls, clinic name/timezone, and consistent control sizing.
- Restored real follow-ups and empty states, correct document-status counts, refresh actions, stable patient references, working appointment sorting, and links to the selected patient's conversation.
- Added full notification access and pagination across the review and visits worklists, including records after the first 100.

## Patient visit summaries

- Implemented the updated published-report directory and read-only detail for desktop and mobile, in English and Arabic.
- Added report metadata, finalized badges, Figma tab/report icons, loading/empty/error/retry states, and links back to the matching appointment.
- Uses existing `/visits` and `/visits/:bookingId` APIs; renders only fields explicitly shared with the patient.
- Figma: [Patient Experience — My Visit Summaries](https://www.figma.com/design/yN3uJSb5p0rjjqnqKEu0bZ?node-id=4522-34252).

## Verification

- Frontend unit/component suite: **287/287 passed**, 41 files (`npm test -- --maxWorkers=2`). The initial unrestricted run hit two existing Clinic Settings timeouts; the complete rerun passed.
- Chromium browser checks with mocked API responses: summary directory/detail at 1440px and 390px in EN/AR; matching-booking navigation, local asset loading/geometry, and no horizontal overflow or page errors passed.
- Reception browser checks: real-data follow-ups, shared shell, configured clinic, and review lists passed on desktop EN and mobile AR.
- Impeccable detector: no findings on the changed page/shell targets. Git whitespace checks passed.
- Production Compose rebuild passed; all six services running. App and API returned HTTP 200; PDF.js worker returned HTTP 200 with `application/javascript`. Latest main was fetched again before committing.
- Physical devices and live authenticated patient/report workflows were not tested.
