# Dev2 runtime configuration and integration

## Private document previews

Set the local, untracked environment value to the **browser-facing HTTPS origin**:

```dotenv
MINIO_PUBLIC_URL=https://localhost
```

For another host or HTTPS port, use that application's actual public origin. The backend still uploads through the private `MINIO_ENDPOINT=http://minio:9000`. Port 9000 is internal in the normal Compose deployment; `https://localhost:9000` and `http://localhost:9000` are not browser-accessible preview origins.

The existing nginx document locations proxy the signed bucket path/query and retain the original Host header. Keep the document bucket private and its signed-URL checks enabled. Do not rewrite a signed URL after it is generated. Restarting/releasing the backend is necessary after changing its environment; refresh an open review to obtain a fresh signed link.

This configuration restores the shared patient/Reception preview, Expand and Download flow without changing document authorization or PDF viewer code. Never commit the real `.env` or client credentials.

## Existing permission mappings

Dev2 controllers use the shared JWT, role and permission guards. Public clinic/catalog/availability GET routes remain public; authenticated writes retain their existing role, ownership and transaction checks. Global Admin administration does not acquire a new blanket clinic-membership requirement.

- Resource and schedule CRUD use their registered action/resource grants.
- Slot generation and hold/release use the existing `update:slot` grant.
- Clinic settings use `update:resource`, since no distinct clinic-settings grant is registered.
- Staff operations use the corresponding `clinic_member` grants. The existing UI account lookup also requires `read:user`.

The frontend disables unavailable mutations and the backend independently enforces current database grants, including for existing JWTs.

## Slot owner migration

`20261122010000_restrict_slot_hold_owner` adds the nullable Slot/User relationship, owner index and `ON DELETE RESTRICT` FK. It refuses orphan references without changing records. Run its read-only preflight against the intended database before an approved migration/backend release; do not silently discard reservations or history. The normal five-minute expiry, release and scheduled cleanup clear the owner reference through the existing flow.

The optional Dev2 membership/resource/schedule notification producers are intentionally absent. Existing notification delivery, HTTP actor confirmations and `clinic.member.access.changed` socket revocation remain.
