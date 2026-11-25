# My Circle frontend handoff

Implemented from Patient Experience → Profile / My Circle in the official Figma
file `yN3uJSb5p0rjjqnqKEu0bZ` (desktop `4632:35352`, mobile `4632:35374`,
RTL content `4646:37949`, handoff `4643:36663`).

The account shell now has Profile, My Circle, Security and Preferences tabs.
`/profile?section=circle` includes accepted connections, received/sent invitations,
Account ID copying/manual-copy fallback, request validation and loading/error
states, safe-profile loading and removal confirmation. The patient dashboard
uses the same lazily loaded Circle snapshot. Existing profile/avatar/security/
language operations retain their original APIs. EN/FR/AR translations and logical
CSS support desktop and mobile. Figma SVG assets are local in `assets/circle`.

## Backend integration

The feature branch now includes Dev2's `origin/my-circle` backend commit
`c1a4575`: Friendship schema/migration, Circle routes and private `circle.changed`
events. GatewayModule supplies the real Prisma accepted-friend authorization for
live `circle.presence`, and the snapshot uses authenticated personal-room sockets.
Neither pending invitations nor clinic/chat membership grants presence access.
There are no runtime fixture friends or simulated successful mutations.

The frontend follows `SEHATY_MY_CIRCLE_DEV5_CONTRACT.md`:

- `GET /users/me/circle` → `friends`, `incoming`, `outgoing`.
- `POST /users/me/circle` → `{target_user_id}`, returns the pending invitation.
- `PATCH /users/me/circle/:id` → `{action: "accept"}`.
- `DELETE /users/me/circle/:id` → 204.
- `GET /users/:id/profile` → authorized safe identity and presence only.
- `circle.changed` refetches the shared snapshot; reconnect also refetches.
- `circle.presence` updates accepted peers only. Disconnect/error shows unknown
  rather than stale Online/Offline. Account changes dispose the previous store.

The latest Figma profile also has Member since and Connected since rows. The
safe profile response supplies `member_since` (User creation) and
`connected_since` (acceptance timestamp). These names match Dev2's backend.
Missing/invalid dates show “Not available”. Do not infer acceptance from
Friendship creation or expose private account fields.

Integrating the source does not migrate or rebuild the normal Docker app.
Apply the merged migration and deploy the updated backend before expecting the
normal preview to provide Circle data. Combined verification uses a disposable
database; the normal development data is preserved. UI filtering supplements
the database authorization and never replaces it.

## Verification

- `npm test` includes Circle state, requests, removal/privacy, languages, account
  switching and presence-versus-REST races, plus existing profile/avatar tests.
- `npm run build`.
- `CIRCLE_UI_URL=https://127.0.0.1:5173 npx playwright test e2e/my-circle-ui.spec.ts`
  after starting the Vite dev server on port 5173. Uses Chrome with intercepted
  REST/Socket.IO fixtures only; no normal database data is changed. Verifies
  desktop and EN/AR/FR mobile, modal focus, asset geometry and viewport fit.
- Backend `scripts/verify-circle.cjs`, after building and migrating a disposable
  database, exercises real JWTs, Circle APIs, SQL constraints and Socket.IO.
  Requires `NODE_ENV=test` and equal `DATABASE_URL`/`CIRCLE_TEST_DATABASE_URL`.
  Add `CIRCLE_BROWSER=1` for the real two-patient Chrome walkthrough using
  `scripts/verify-circle-browser.cjs`: no intercepted API/socket responses.
  Its temporary Vite/Nest servers bind loopback only; storage initialization is
  substituted to avoid modifying the normal MinIO bucket. Normal app keeps TLS.

This integration reuses the shared Profile, Account Settings and Patient Dashboard
components. Review overlapping frontend changes with Dev2 before merging parallel
branches.

An out-of-scope existing dashboard issue was observed with a deliberately
underprivileged fixture: denied booking access returns a new empty array from
`usePatientBookings` each render, which can repeatedly trigger the dashboard's
document-loading effect. The Circle UI check uses a normal patient's booking/
document grants. This issue belongs to the existing Patient dashboard hooks and
was not changed as part of the Figma/profile implementation.
