# Dev 2 API and Postman Test Flow

This is the living test guide for Dev 2's backend work. Update this file every
time a Dev 2 feature or endpoint is completed.

It answers four questions:

1. What can the backend do now?
2. Which HTTP request calls each feature?
3. What result or error should Postman show?
4. What is still missing?

## 1. Postman setup

The backend uses port `3000` unless `BACKEND_PORT` contains another value.

Create these Postman variables:

```text
baseUrl    = http://localhost:3000
token      = JWT returned by login
resourceId = an existing Resource ID, for example machine-ecg
slotId     = an existing Slot ID
holdToken  = token returned by the hold request
```

For protected requests, add this header:

```text
Authorization: Bearer {{token}}
```

For requests with JSON bodies, add:

```text
Content-Type: application/json
```

## 2. Current endpoint map

| Feature | HTTP request | Authentication now | Main result |
| --- | --- | --- | --- |
| Login helper | `POST /auth/login` | No | Returns a JWT |
| List/search Resources | `GET /resources` | No | Paginated Resource list |
| Get one Resource | `GET /resources/:id` | No | One Resource |
| Create Resource | `POST /resources` | Admin JWT required | New Resource |
| Update Resource | `PATCH /resources/:id` | Admin JWT required | Updated Resource |
| Retire Resource | `DELETE /resources/:id` | Admin JWT required | Same Resource with `RETIRED` status |
| List a Resource's Slots | `GET /resources/:id/slots?date=YYYY-MM-DD` | No | Slots for one UTC date |
| Hold Slot | `POST /slots/:id/hold` | JWT required | Five-minute hold and secret token |
| Release Slot | `POST /slots/:id/release` | JWT required | Slot becomes `AVAILABLE` |
| Book Slot | `POST /slots/:id/book` | JWT required | Slot becomes `BOOKED` |

Resource write authorization:

```text
POST, PATCH, and DELETE /resources require a valid admin JWT.
Missing or invalid JWT -> 401 Unauthorized
Authenticated non-admin -> 403 Forbidden
```

Resource GET routes remain public. The write routes use `JwtAuthGuard`,
`RolesGuard`, and `@Roles('admin')`.

## 3. Obtain a JWT for Slot requests

### Request

```http
POST {{baseUrl}}/auth/login
Content-Type: application/json
```

```json
{
  "email": "your-user@example.com",
  "password": "your-password"
}
```

### Successful result: `200 OK`

```json
{
  "user": {
    "id": "user-id",
    "email": "your-user@example.com",
    "roles": ["patient"]
  },
  "access_token": "JWT-VALUE"
}
```

Copy `access_token` into the Postman `token` variable.

Main failure case:

| Case | Expected result |
| --- | --- |
| Wrong email or password | `401 Unauthorized` |

Authentication belongs to Dev 1. It is listed here only because Dev 2's Slot
requests require its JWT.

## 4. Resource requests

Resource types:

```text
DOCTOR
MACHINE
```

Resource statuses:

```text
ONLINE
OFFLINE
PAUSED
BROKEN
MAINTENANCE
RETIRED
```

### 4.1 Get all Resources

#### Basic request

```http
GET {{baseUrl}}/resources
```

Default pagination:

```text
page     = 1
pageSize = 10
```

#### Successful result: `200 OK`

```json
{
  "items": [
    {
      "id": "machine-ecg",
      "clinicId": "clinic-main",
      "type": "MACHINE",
      "name": "ECG",
      "status": "ONLINE",
      "avgServiceMin": 15,
      "createdAt": "2026-09-10T08:37:36.237Z",
      "updatedAt": "2026-09-16T00:59:14.964Z"
    }
  ],
  "total": 1,
  "page": 1,
  "pageSize": 10
}
```

### 4.2 Filter, search, sort, and paginate Resources

All query parameters are optional:

| Query | Meaning | Example |
| --- | --- | --- |
| `type` | Exact Resource type | `type=MACHINE` |
| `status` | Exact Resource status | `status=ONLINE` |
| `q` | Case-insensitive name search | `q=ecg` |
| `sort` | Sort field in ascending order | `sort=name` |
| `page` | Requested page number | `page=2` |
| `pageSize` | Number of rows per page | `pageSize=5` |

Combined example:

```http
GET {{baseUrl}}/resources?type=MACHINE&status=ONLINE&q=ecg&sort=name&page=1&pageSize=5
```

Current B2 behavior:

- The single-Clinic MVP does not accept public `clinicId` filtering; sending
  `clinicId` returns `400 Bad Request`.
- `type` and `status` use uppercase Prisma enum values. `sort` accepts only
  `name` or `avgServiceMin` (ascending).
- `page` defaults to 1; `pageSize` defaults to 10 and is limited to 1–100.
  Invalid enum, sort, or pagination values return `400 Bad Request`.

### 4.3 Get one Resource by ID

#### Request

```http
GET {{baseUrl}}/resources/{{resourceId}}
```

Example:

```http
GET {{baseUrl}}/resources/machine-ecg
```

#### Results

| Case | Expected result |
| --- | --- |
| Existing ID | `200 OK` and the Resource object |
| Unknown ID | `404 Not Found` with `Resource not found` |

### 4.4 Create a Resource

#### Request

```http
POST {{baseUrl}}/resources
Authorization: Bearer {{token}}
Content-Type: application/json
```

```json
{
  "clinicId": "clinic-main",
  "type": "MACHINE",
  "name": "MRI machine",
  "avgServiceMin": 30
}
```

`status` is optional. PostgreSQL/Prisma uses `ONLINE` by default when it is not
sent.

Optional status example:

```json
{
  "clinicId": "clinic-main",
  "type": "DOCTOR",
  "name": "Dr Ahmed",
  "avgServiceMin": 20,
  "status": "OFFLINE"
}
```

#### Results

| Case | Expected result |
| --- | --- |
| No JWT or invalid JWT | `401 Unauthorized` |
| Valid non-admin JWT | `403 Forbidden` |
| Valid body and existing clinic | `201 Created` and the new Resource |
| Clinic does not exist | `404 Not Found` with `Clinic not found` |
| Empty `clinicId` | `400 Bad Request` |
| Invalid `type` or `status` | `400 Bad Request` |
| `avgServiceMin` is not an integer or is below 1 | `400 Bad Request` |
| Unknown extra body field | `400 Bad Request` |

The returned Resource ID is generated by Prisma because `id` is not part of
the create DTO.

### 4.5 Update part of a Resource

#### Request

```http
PATCH {{baseUrl}}/resources/{{resourceId}}
Authorization: Bearer {{token}}
Content-Type: application/json
```

Only send the fields that should change:

```json
{
  "name": "MRI room 2",
  "avgServiceMin": 25
}
```

You can also change status:

```json
{
  "status": "MAINTENANCE"
}
```

#### Results

| Case | Expected result |
| --- | --- |
| No JWT or invalid JWT | `401 Unauthorized` |
| Valid non-admin JWT | `403 Forbidden` |
| Existing Resource and valid body | `200 OK` and the updated Resource |
| Unknown Resource ID | `404 Not Found` with `Resource not found` |
| Invalid field value | `400 Bad Request` |
| Unknown extra body field | `400 Bad Request` |

`UpdateResourceDto` uses `PartialType`, so every create field is optional for a
PATCH request. Fields not sent are not overwritten.

In the single-Clinic MVP, `clinicId` cannot be changed through PATCH. An admin
PATCH body such as `{ "clinicId": "another-clinic" }` returns `400 Bad Request`
with `Resource clinic cannot be changed`; a follow-up GET must show the original
`clinicId`. The user manually confirmed this behavior for `clinic-main`.

### 4.6 Retire a Resource

#### Request

```http
DELETE {{baseUrl}}/resources/{{resourceId}}
Authorization: Bearer {{token}}
```

#### Successful result: `200 OK`

The Resource still exists, but its status becomes `RETIRED`:

```json
{
  "id": "machine-ecg",
  "clinicId": "clinic-main",
  "type": "MACHINE",
  "name": "ECG",
  "status": "RETIRED",
  "avgServiceMin": 15,
  "createdAt": "2026-09-10T08:37:36.237Z",
  "updatedAt": "2026-09-16T00:59:14.964Z"
}
```

Behavior:

- A missing or invalid JWT returns `401 Unauthorized`.
- A valid non-admin JWT returns `403 Forbidden`.
- This is soft deletion, not physical deletion.
- Existing Slots and history remain in the database.
- New holds are rejected while the Resource is `RETIRED`.
- Repeating DELETE safely returns the Resource as `RETIRED` again.
- An unknown Resource ID returns `404 Not Found`.

## 5. Slot reading and lifecycle requests

Slot statuses:

```text
AVAILABLE
HELD
BOOKED
BLOCKED
```

### 5.1 Get Slots for one Resource and date

#### Request

```http
GET {{baseUrl}}/resources/{{resourceId}}/slots?date=2026-09-12
```

Example:

```http
GET {{baseUrl}}/resources/machine-ecg/slots?date=2026-09-12
```

#### Successful result: `200 OK`

```json
[
  {
    "id": "slot-id",
    "resourceId": "machine-ecg",
    "startAt": "2026-09-12T08:00:00.000Z",
    "endAt": "2026-09-12T08:30:00.000Z",
    "status": "AVAILABLE"
  }
]
```

Important behavior:

- The date is interpreted as one UTC calendar day.
- Results are ordered by `startAt` ascending.
- `holdToken`, `heldByUserId`, and `holdExpiresAt` are never exposed.
- An expired `HELD` Slot is shown to the client as `AVAILABLE`, even if the
  cleanup job has not updated the row yet.
- Past Slots can still appear in this historical list, but the hold endpoint
  refuses to hold them.
- An unknown Resource ID returns `404 Not Found`.
- `date` is required and must be a real calendar date in strict `YYYY-MM-DD`
  form; invalid or missing dates return `400 Bad Request`.

### 5.2 Hold an available future Slot

#### Request

```http
POST {{baseUrl}}/slots/{{slotId}}/hold
Authorization: Bearer {{token}}
```

There is no request body.

#### Successful result: `201 Created`

```json
{
  "id": "slot-id",
  "status": "HELD",
  "holdToken": "64-character-secret-hexadecimal-token",
  "holdExpiresAt": "2026-09-16T12:05:00.000Z"
}
```

Save `holdToken` in the Postman `holdToken` variable.

The hold succeeds only when all these conditions are true in one atomic
database update:

```text
Slot ID matches
+ status is AVAILABLE
+ startAt is later than now
+ Resource status is ONLINE
= hold succeeds
```

The hold lasts five minutes.

#### Failure cases

| Case | Expected result |
| --- | --- |
| No JWT or invalid JWT | `401 Unauthorized` |
| Slot already held/booked/blocked | `409 Conflict` |
| Slot start time is in the past | `409 Conflict` |
| Resource is not `ONLINE` | `409 Conflict` |
| Unknown Slot ID | `409 Conflict` |
| Two users hold simultaneously | Exactly one succeeds; the other gets `409` |

### 5.3 Release a held Slot

#### Request

```http
POST {{baseUrl}}/slots/{{slotId}}/release
Authorization: Bearer {{token}}
Content-Type: application/json
```

```json
{
  "holdToken": "{{holdToken}}"
}
```

#### Successful result: `201 Created`

```json
{
  "id": "slot-id",
  "status": "AVAILABLE"
}
```

The service clears:

```text
heldByUserId
holdToken
holdExpiresAt
```

#### Failure cases

| Case | Expected result |
| --- | --- |
| No JWT | `401 Unauthorized` |
| Token is not exactly 64 lowercase hexadecimal characters | `400 Bad Request` |
| Different user, even with the correct token | `403 Forbidden` |
| Owner sends the wrong valid-format token | `403 Forbidden` |
| Slot is not `HELD`, including `BOOKED` | `403 Forbidden` |

Release never changes a `BOOKED` Slot because the atomic update requires
`status: HELD`.

### 5.4 Book a held Slot

#### Request

```http
POST {{baseUrl}}/slots/{{slotId}}/book
Authorization: Bearer {{token}}
Content-Type: application/json
```

```json
{
  "holdToken": "{{holdToken}}"
}
```

#### Successful result: `201 Created`

```json
{
  "id": "slot-id",
  "status": "BOOKED"
}
```

The booking succeeds only when:

```text
status is HELD
+ heldByUserId matches the JWT user
+ holdToken matches
+ holdExpiresAt is later than now
+ Resource status is ONLINE
= booking succeeds
```

On success, the temporary hold owner, token, and expiration values are cleared.

#### Failure cases

| Case | Expected result |
| --- | --- |
| No JWT | `401 Unauthorized` |
| Invalid token format | `400 Bad Request` |
| Wrong user | `409 Conflict` |
| Wrong valid-format token | `409 Conflict` |
| Hold expired | `409 Conflict` |
| Resource is no longer `ONLINE` | `409 Conflict` |
| Slot is not `HELD` | `409 Conflict` |

In the future, Dev 3's `BookingService` should call this confirmation logic
inside one backend-controlled booking workflow. The frontend should not perform
two unrelated requests where one may succeed and the other fail.

## 6. Automatic expired-hold cleanup

This is an internal scheduled method, not an HTTP endpoint:

```text
SlotsCleanupService.recoverExpiredHolds()
```

NestJS runs it every minute. It finds rows where:

```text
status = HELD
holdExpiresAt <= current time
```

It changes them to:

```text
status        = AVAILABLE
heldByUserId  = null
holdToken     = null
holdExpiresAt = null
```

There are three layers of expired-hold protection:

```text
Scheduled cleanup
       +
Expired holds appear AVAILABLE in GET Slots
       +
hold() recovers the requested expired Slot before trying a new hold
```

## 7. Complete Postman flows

### Flow A: search and inspect Resources

```text
1. GET /resources
2. GET /resources?type=MACHINE&status=ONLINE
3. GET /resources?q=ecg
4. Copy one Resource ID
5. GET /resources/:id
6. GET /resources/:id/slots?date=YYYY-MM-DD
```

### Flow B: create, update, and retire a Resource

```text
1. POST /resources with an existing clinicId
2. Copy the returned Resource ID
3. GET /resources/:id
4. PATCH /resources/:id with one changed field
5. GET /resources/:id and verify the change
6. DELETE /resources/:id
7. Verify status is RETIRED
8. Repeat DELETE and verify it remains RETIRED
9. Try to hold one of its AVAILABLE Slots and expect 409
```

Use an admin JWT for steps 1, 4, 6, and 8. A patient JWT must return `403`, and
a request without a JWT must return `401` without changing the Resource.

### Flow C: hold and release

```text
1. POST /auth/login
2. Save access_token
3. GET /resources/:id/slots?date=YYYY-MM-DD
4. Choose a future AVAILABLE Slot on an ONLINE Resource
5. POST /slots/:id/hold with the JWT
6. Save holdToken
7. POST /slots/:id/release using the same user and holdToken
8. GET Slots and verify the Slot is AVAILABLE
```

### Flow D: hold and book

```text
1. Choose a different future AVAILABLE Slot
2. POST /slots/:id/hold
3. Save its holdToken
4. POST /slots/:id/book using the same JWT and token
5. GET Slots and verify the Slot is BOOKED
6. Try release and verify the BOOKED Slot does not change
```

### Flow E: test hold expiration

```text
1. Hold a future AVAILABLE Slot
2. Do not release or book it
3. Wait longer than five minutes
4. GET Slots: it should appear AVAILABLE
5. The cleanup job should clear its hold fields on its next one-minute run
6. Another authenticated user should be able to hold it
```

## 8. Controller-to-service method map

| Controller route | Service method | Purpose |
| --- | --- | --- |
| `GET /resources` | `ResourcesService.findAll()` | Filter, sort, and paginate Resources |
| `GET /resources/:id` | `ResourcesService.findOne()` | Find one Resource or throw `404` |
| `POST /resources` | `ResourcesService.create()` | Validate clinic and create Resource |
| `PATCH /resources/:id` | `ResourcesService.update()` | Check existence and partially update |
| `DELETE /resources/:id` | `ResourcesService.remove()` | Change status to `RETIRED` |
| `GET /resources/:id/slots` | `ResourcesService.getSlots()` | Return safe Slot availability data |
| `POST /slots/:id/hold` | `SlotsService.hold()` | Atomically create a five-minute hold |
| `POST /slots/:id/release` | `SlotsService.release()` | Release only the owner's matching hold |
| `POST /slots/:id/book` | `SlotsService.book()` | Confirm only a valid unexpired hold |
| Scheduled every minute | `SlotsCleanupService.recoverExpiredHolds()` | Clear expired hold data |

## 9. Automated verification commands

Run focused Resource tests:

```bash
cd backend
npm test -- --runInBand resources.controller.spec.ts resources.authorization.spec.ts
```

Run focused Slot tests:

```bash
cd backend
npm test -- --runInBand src/slots/slots.service.spec.ts
```

Run every backend unit test:

```bash
cd backend
npm test -- --runInBand
```

Run database concurrency tests with the test database:

```bash
cd backend
npm run test:e2e
```

Build the backend:

```bash
cd backend
npm run build
```

Latest verified state when this guide was created:

```text
Resource controller and authorization tests: 13 passed across 2 suites
All backend unit tests:                    38 passed across 7 suites
Backend build:           passed
```

## 10. Not implemented yet

This section prevents us from confusing the design mock with completed backend
features.

- Schedule CRUD and schedule-rule management.
- Automatic Slot generation from schedules.
- Capacity endpoint.
- Clinic-member management endpoint.
- Full Organization/Clinic create, edit, list, and retirement APIs.
- The remaining search contract needed by the frontend design, including
  clinic filtering and richer clinic/address/contact data.

When one of these becomes complete, move it out of this list and add its exact
request, response, failures, and Postman flow above.
