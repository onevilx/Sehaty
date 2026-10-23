# Dev 3: Documents — Code, Fixes, and Testing

> **Workflow update — 22 October 2026:** In the [new confirmed journey](DEV2_DEV3_BOOKING_WORKFLOW.md), acquire a five-minute slot hold before completing information and documents. Expiry preserves saved draft information and completed uploads. This document module currently checks DRAFT ownership, not an active hold; draft timing, token binding, edits/in-flight uploads on expiry and submission coordination are unresolved. See the [contract](DEV2_DEV3_BOOKING_API_CONTRACT.md) and [diagrams](DEV2_DEV3_BOOKING_SEQUENCES.md). The manual document tests below are isolated module tests, not proof that the new journey is enforced.

Reviewed on 22 October 2026. This explains the current document backend, including the changes made during its review. It does not describe a finished booking submission or staff-review milestone.

## 1. What this part does

Think of a booking as a patient's folder and documents as its attachments. A patient can upload an ID or referral, list attachments, obtain a temporary link, and delete an attachment while the booking is a draft.

The actual bytes are stored in MinIO. PostgreSQL stores a document's name, type, status, and storage key. **A document record is not the file itself.**

```text
Patient → login/role checks → document controller → document service
                                                 ├→ Prisma → PostgreSQL metadata
                                                 └→ storage adapter → MinIO file
```

## 2. Problems found and fixed

| Before review | Current behavior |
| --- | --- |
| DocumentsModule was not imported by the application | Routes are registered in AppModule |
| Module and service imported each other for the storage identifier | Both import a separate constants file |
| Mock adapter logged uploads and returned a fake URL | MinioStorageAdapter stores actual bytes and signs actual URLs |
| Missing file caused access to `file.size` on an undefined value | Missing/empty files return 400 |
| Size was checked only after the complete file entered memory | Multer enforces 10 MiB while receiving; the service checks actual buffer length too |
| Any ZIP header could pass the DOCX check | A content detector distinguishes DOCX from ordinary ZIP files |
| Unknown booking types silently required ID | Invalid types are rejected |
| Checklist existed only as an internal service | An authenticated requirements endpoint exposes it |
| Metadata was deleted even when removing stored bytes failed | Storage failure leaves metadata so deletion can be retried |
| Nginx's default upload limit was smaller than the backend limit | API requests allow 11 MiB, including multipart overhead |

Dev 2's resource, schedule, slot, and generation code was not changed. Existing user comments in the Prisma schema and application module were preserved. No schema migration was needed for these document fixes.

## 3. Every document file explained

Paths below are relative to `backend/src/documents/`.

### `documents.module.ts`: connects the pieces

A NestJS module groups controllers and services. This one imports authentication/database support, registers both controllers, and provides DocumentsService, RequirementsService, and the MinIO adapter.

The storage provider maps the name `STORAGE_ADAPTER` to `MinioStorageAdapter`. Nest supplies that object when DocumentsService asks for it. This is dependency injection: the service receives its storage tool instead of creating it.

RequirementsService is exported so a future booking submission service can use the same checklist rules.

### `documents.constants.ts`: shared settings

- `STORAGE_ADAPTER`: the name used to select the storage implementation.
- `MAX_DOCUMENT_SIZE`: `10 * 1024 * 1024` bytes, exactly 10 MiB.
- `DOCUMENT_URL_TTL`: 300 seconds, or five minutes.

Keeping these separately avoids circular imports and inconsistent limits.

### `documents.controller.ts`: receives patient requests

All routes require a valid patient login token. The controller takes patient identity from `req.user.sub`, not a field supplied by the caller.

`ParseUUIDPipe` checks booking/document identifier format. `FileInterceptor('file')` receives the binary part named `file`. `memoryStorage()` temporarily holds that file in a Buffer, which is Node's representation of raw bytes.

Multer accepts one file and one text field, `docType`. Its receiver threshold is 10 MiB plus one byte because the parser rejects at its threshold; the service still enforces the actual 10 MiB maximum. Real integration checks cover both the exact maximum and an oversized file.

### `dto/upload-document.dto.ts`: validates the text field

`@IsIn(...)` accepts only `ID` or `REFERRAL`. `docType` describes why the patient is uploading the file; it does not describe its physical format.

For example, an ID may be uploaded as a PDF or PNG. `ApiProperty` describes the input for API documentation; the validation decorator enforces it.

### `file-validation.ts`: checks actual content

This helper uses `file-type` to inspect the bytes. Allowed formats are PDF, JPEG, PNG, and DOCX. It rejects unknown/disallowed types, invalid/truncated content detected by the library, and a mismatch with the MIME type declared by the upload.

A MIME type is a format label such as `application/pdf`. A filename extension is only the suffix, such as `.pdf`. Neither is proof of content. The saved extension comes from the detector, not the original filename.

`await import('file-type')` loads the library's ESM format from this application's NodeNext/CommonJS output without changing the existing Jest or Dev 2 configuration.

**Detection is best effort.** It is not antivirus scanning, OCR, proof of a genuine ID, or full validation of every PDF/image/Office structure. A permitted format can still contain harmful or incorrect content.

### `documents.service.ts`: owns document rules

The service performs these operations:

**Upload:**

1. Find a booking matching both booking ID and authenticated patient ID.
2. Require its status to be `DRAFT`.
3. Require nonempty bytes within the size limit.
4. Detect and verify the file format.
5. Generate a storage key such as `bookings/BOOKING_ID/RANDOM_UUID.pdf`.
6. Upload the bytes to MinIO and create a five-minute signed URL.
7. Create a Document row with status `UPLOADED`.
8. Return the row plus `url` and `expiresInSeconds`.

If signing or metadata creation fails after storage succeeds, the service attempts to remove the uploaded object. If cleanup itself fails, it logs the failure and returns the original error.

**List:** check booking ownership, then return that booking's documents, oldest first. The result contains metadata/storage keys, not automatically generated preview links.

**Preview:** check booking ownership and that the requested document belongs to that booking, then create a signed URL. Reads remain allowed after the draft stage.

**Delete:** check ownership, require DRAFT, check the document/booking relationship, remove stored bytes, then remove metadata. A storage error prevents metadata deletion and returns an error so the caller can retry.

There is no true all-or-nothing transaction spanning PostgreSQL and MinIO. A database failure after successful file deletion can still leave metadata pointing to a missing object; retrying deletion is the recovery path. Upload cleanup failure can leave an orphan object. These are explicit remaining operational limitations.

### `storage/storage.adapter.ts`: the storage contract

An interface lists the operations the service needs:

```ts
upload(key, buffer, mimeType)
getSignedUrl(key, expiresInSeconds)
delete(key)
```

It resembles a C++ abstract interface: the document rules call these operations without needing MinIO details. TypeScript interfaces disappear at runtime, so the separate injection name identifies the actual provider.

### `storage/minio-storage.adapter.ts`: real storage

This implementation uses the MinIO JavaScript client. On first upload it checks for the configured bucket and creates it if missing. New buckets are private by default; this code does not grant anonymous access.

One client reaches MinIO through its internal address. Another signs links using the browser-reachable address. The configured region lets signing work without trying to contact the browser's `localhost` from inside Docker.

Storage failures return 503 with a simple message rather than exposing credentials or internal SDK error details. Do not attach a public bucket policy to the document bucket.

### `storage/mock-storage.adapter.ts`: retained old development stub

This file is retained for reference but is no longer selected by the module. It only logs operations and produces a fake URL. Do not switch to it and interpret successful metadata creation as successful file storage.

### `requirements.service.ts`: the document checklist

| Booking type | Required document types |
| --- | --- |
| `consultation` | `ID` |
| `machine` | `ID`, `REFERRAL` |

`getRequired(type)` returns a separate copy of the checklist. `getMissing(type, uploadedTypes)` returns the required types absent from the supplied list. Unknown booking types return 400.

Future submission must load actual stored documents and decide which document statuses count. The checklist service does not perform submission or approve documents itself.

### `requirements.controller.ts` and `dto/get-requirements.dto.ts`

These expose the checklist and validate its `type` query parameter. AppModule registers DocumentsModule before BookingModule so the fixed `/booking/requirements` route is reached before `/booking/:id`. Otherwise the word `requirements` could be treated as an invalid booking UUID.

### Test files

- `documents.service.spec.ts`: focused Jest checks using simulated storage/database operations, including ownership, edit restrictions, failed-save cleanup, and deletion retries.
- `requirements.service.spec.ts`: checklist and invalid-type checks.
- `backend/test/documents.integration.cjs`: actual HTTP tests against an independently started backend, `sihaty_test` PostgreSQL database, and `sihaty-documents-test` bucket. It creates disposable fixtures and cleans up its own records/files.

## 4. API reference

Direct backend base: `http://localhost:3000`. Through Nginx: `https://localhost/api`. Every route below requires `Authorization: Bearer YOUR_TOKEN` with the patient role.

| Request | Purpose | Normal success |
| --- | --- | --- |
| `GET /booking/requirements?type=consultation` | Read the checklist | 200, `{type, required}` |
| `POST /booking/:id/documents` | Upload multipart `file` and `docType` | 201, metadata and temporary URL |
| `GET /booking/:id/documents` | List metadata | 200, array |
| `GET /booking/:id/documents/:docId` | Request a new temporary link | 200, `{url, expiresInSeconds: 300}` |
| `DELETE /booking/:id/documents/:docId` | Delete a draft attachment | 200, empty body |

`UPLOADED` means received and saved, not reviewed or approved. The schema lists APPROVED/REJECTED document statuses, but this module does not expose a staff document-review endpoint.

## 5. MinIO configuration

| Variable | Meaning |
| --- | --- |
| `MINIO_ENDPOINT` | Backend-to-storage URL; Compose supplies `http://minio:9000` |
| `MINIO_PUBLIC_URL` | Browser-reachable storage URL; defaults to `http://localhost:9000` |
| `MINIO_ROOT_USER`, `MINIO_ROOT_PASSWORD` | Existing local development storage credentials |
| `MINIO_BUCKET` | Private object container; defaults to `sihaty-documents` |
| `MINIO_REGION` | Signing/bucket region; defaults to `us-east-1` |

Compose waits for healthy MinIO before starting the backend. Nginx permits an 11 MiB request envelope; the backend still permits only a 10 MiB file. Standalone backend development needs reachable endpoint/configuration values; Docker service names are not generally resolvable from the host terminal.

For a remotely accessed deployment, `localhost` is not the patient's storage address: configure the actual reachable storage origin. The two endpoint settings must refer to the same MinIO service. A signed URL is a temporary bearer capability: anyone holding it can use it until expiration. Do not share or commit those URLs.

## 6. Manual test: one draft and one file

First rebuild and start from the repository root:

```bash
docker compose up --build -d
docker compose exec -T nginx nginx -t
docker compose exec -T nginx nginx -s reload
```

Use your existing patient account, a fresh `BOOKING_TOKEN`, and a real owned DRAFT booking. The token is a shell variable, not a value to add to `.env`.

```bash
BOOKING_ID='REPLACE_WITH_YOUR_DRAFT_BOOKING_ID'
curl -sS 'http://localhost:3000/booking/requirements?type=consultation' \
  -H "Authorization: Bearer $BOOKING_TOKEN"
```

Expect `{"type":"consultation","required":["ID"]}`. Then upload a real PDF from your computer:

```bash
curl -i -X POST "http://localhost:3000/booking/$BOOKING_ID/documents" \
  -H "Authorization: Bearer $BOOKING_TOKEN" \
  -F 'docType=ID' \
  -F 'file=@/absolute/path/to/id.pdf;type=application/pdf'
```

Replace the path. `-F` sends multipart form data: text and binary parts in one request. Do not add a JSON Content-Type header; curl sets the multipart boundary automatically. For a PNG, use `type=image/png`.

Expect 201, a document `id`, `status: "UPLOADED"`, a storage key in `fileUrl`, and a signed `url`. Keep the URL private. Save the returned document ID:

```bash
DOCUMENT_ID='REPLACE_WITH_RETURNED_DOCUMENT_ID'
curl -sS "http://localhost:3000/booking/$BOOKING_ID/documents" \
  -H "Authorization: Bearer $BOOKING_TOKEN"
curl -sS "http://localhost:3000/booking/$BOOKING_ID/documents/$DOCUMENT_ID" \
  -H "Authorization: Bearer $BOOKING_TOKEN"
```

Open the returned signed URL locally to view/download the file. Expiration requires requesting a new link, not re-uploading the file. Finally:

```bash
curl -i -X DELETE "http://localhost:3000/booking/$BOOKING_ID/documents/$DOCUMENT_ID" \
  -H "Authorization: Bearer $BOOKING_TOKEN"
```

Expect 200. Listing should no longer contain the document; the old URL should no longer retrieve its deleted object.

## 7. Negative checks and automated tests

| Attempt | Expected result |
| --- | --- |
| No token, invalid token, or expired token | 401 |
| Valid token without the patient role | 403 |
| Another patient's booking, mismatched document, or missing record | 404 |
| Malformed UUID, missing/empty file, invalid docType/type | 400 |
| Upload/delete after DRAFT | 403 |
| File larger than 10 MiB | 413 |
| Disallowed/unrecognized bytes or MIME mismatch | 415 |
| Storage unavailable | 503 |
| Direct anonymous request for a stored object | 403 |
| Expired signed URL | 403 from MinIO |

Run unit tests from `backend/`:

```bash
npm run test:documents
```

Run the real integration checks from the repository root, with containers running and the backend rebuilt:

```bash
docker compose exec -T backend node < backend/test/documents.integration.cjs
```

The script refuses non-development environments, creates `sihaty_test` if missing, applies the active migrations there, and starts a separate test server on port 3101 inside the container. It does not send tests to your normal running backend or reset your manual booking database. It retains the test database/bucket for reuse and removes its own account, clinic, booking, and object fixtures. No real patient documents belong in these fixtures.

## 8. Remaining Dev 3 work

### Verification completed in this review

- Backend build and TypeScript checks passed.
- All 18 targeted Jest document/checklist checks passed.
- All six real integration groups passed (seven TAP tests including their parent). They exercised the isolated test database, actual MinIO objects, all four formats, ownership/authentication, private access, expired links, deletion, and upload size boundaries.
- Nginx configuration validation passed and the running proxy was reloaded. A full-size upload through the public HTTPS proxy was not part of the isolated integration suite.
- These are document-specific results, not a claim that all existing Dev 2 tests or the full project suite pass. Dev 2's tests were not modified.

### Work not covered by this module

- Atomic booking submission with document checks and Dev 2's held-slot helper.
- Coordination so upload/delete cannot race with submission once that workflow is implemented.
- Staff-readable documents, review statuses, and legal booking transitions agreed with Dev 4.
- Insurance/follow-up checklist conditions if the team retains them; current inputs support two types only.
- Frontend upload progress, preview/delete UI, translations, and RTL behavior.
- Operational orphan cleanup/reconciliation and stronger content scanning if required. PostgreSQL and object storage are separate systems; current compensation is not a distributed transaction.

Multiple files of the same docType are currently allowed. No replacement, expiry, OCR, or automatic approval behavior should be assumed.

## References

- [Dev 3 assignment](../../dev2_docs/Dev3.md): original scope; some older timing assumptions differ from current slot integration.
- [Current slot handoff](DEV3_SLOT_INTEGRATION_HANDOFF.md): future atomic submission contract.
- [MinIO client API](https://github.com/minio/minio-js/blob/master/docs/API.md): bucket/object operations and signed links.
- [File-type documentation](https://github.com/sindresorhus/file-type/tree/v20.5.0): content detection and its best-effort limits.
