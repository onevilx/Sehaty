# Dev 1 — Identity & Access — Full Build Guide

> **Your mission:** everyone logs in, has a role, and the app knows who they are and what they're allowed to do.
> **You own:** authentication, OAuth, 2FA, the RBAC (roles & permissions) system, and user profiles.
> **Points you earn for the team:** Standard user management + auth (Major, 2) · Advanced permissions / RBAC (Major, 2) · OAuth 2.0 (Minor, 1) · 2FA (Minor, 1) = **6 points**.
> **Reality check:** you are the **foundation**. Everyone waits on your login + role guard. **You ship first.**

---

## 0. Where you sit in the team (30-second map)

```
        YOU (Dev 1)  →  give everyone: "who is this user + what role"
          │
          ├─ Dev 2 needs your ADMIN role check (only admins manage resources)
          ├─ Dev 3 needs the logged-in PATIENT id (to attach bookings)
          ├─ Dev 4 needs RECEPTIONIST / DOCTOR role checks
          └─ Dev 5 needs the user id (to send them notifications)

        You need FROM Dev 5: the login/register UI components, the app shell,
                             and the translation (i18n) setup.
```

**The golden rule of this project:** you only ever write to *your own* database tables. If another module needs your data, they call your API. Nobody reads the `users` table directly except you.

---

## 1. What you OWN

### Your database tables (only you write to these)
`users`, `accounts` (OAuth links), `roles`, `permissions`, `user_roles`, `role_permissions`.

### Your backend endpoints
```
POST /auth/register          POST /auth/2fa/setup
POST /auth/login             POST /auth/2fa/verify
POST /auth/refresh           GET  /users/me
POST /auth/logout            PATCH /users/me
GET  /auth/oauth/:provider   GET  /auth/permissions
GET  /auth/oauth/:provider/callback
```

### Your frontend pages
`/login`, `/register`, `/profile`, plus the **2FA setup screen** and **OAuth buttons**.
**Plus the most important thing you build for everyone:** the shared **auth context + route guards** (see §4).

---

## 2. What you NEED from other devs (your inputs)

You have almost no upstream dependencies — that's why you go first. The little you need:

| From | What | While you wait, do this |
|---|---|---|
| **Dev 5** | Design-system components (Button, Input, Card, Form) for your login/register pages | Use plain HTML `<input>`/`<button>` first, swap them for Dev 5's components later. Don't block on this. |
| **Dev 5** | `useTranslation()` i18n hook | Hard-code English text first, wrap it in translations at the end. |
| **Dev 2** | The list of **staff roles** the clinic needs (receptionist, doctor, admin) | You already know them — just create these four roles: `patient`, `receptionist`, `doctor`, `admin`. |

---

## 3. What you PROVIDE to other devs (your outputs — THIS IS YOUR REAL JOB)

Everything below is a **contract**. Once you publish it, don't change the shape without telling the team.

### 3.1 The JWT (how everyone knows who's calling)
Every logged-in request from the frontend carries a header:
```
Authorization: Bearer <jwt>
```
The JWT payload contains at least:
```json
{ "sub": "user-uuid", "email": "a@b.com", "roles": ["patient"] }
```

### 3.2 `GET /users/me` (the "who am I" endpoint — everyone calls this)
```json
{
  "id": "user-uuid",
  "email": "patient@example.com",
  "full_name": "Sara B.",
  "avatar_url": "https://.../avatar.png",
  "locale": "ar",
  "roles": ["patient"],
  "twofa_enabled": true
}
```

### 3.3 The backend RBAC guard (Dev 2 & Dev 4 use this constantly)
You provide a NestJS guard + decorator so other devs can protect their routes in one line:
```ts
// Dev 2 writes this in their controller — powered by YOUR guard:
@UseGuards(JwtAuthGuard, RolesGuard)
@Roles('admin')
@Post('/resources')
createResource() { ... }
```
So you must export: `JwtAuthGuard`, `RolesGuard`, and the `@Roles(...)` decorator.

### 3.4 The frontend auth context (every page uses this)
You provide a React hook other devs import:
```ts
const { user, roles, hasRole, login, logout, loading } = useAuth();
// hasRole('receptionist') → true / false
```
And a route guard component:
```tsx
<RequireRole role="admin"><AdminPage /></RequireRole>
```

> **Publish §3.1–§3.4 in the shared "contracts" doc in Week 0.** The moment these exist (even faked), the other four can build against them.

---

## 4. Pages — screen by screen

| Page | Route | Who sees it | What's on it | Calls |
|---|---|---|---|---|
| Register | `/register` | Everyone | email, password, full name → create account | `POST /auth/register` |
| Login | `/login` | Everyone | email + password, "Login with Google/42" buttons, 2FA code field if enabled | `POST /auth/login`, OAuth |
| 2FA setup | inside `/profile` | Logged-in user | "Enable 2FA" → shows QR code → user scans in Google Authenticator → confirms one code | `POST /auth/2fa/setup`, `POST /auth/2fa/verify` |
| Profile | `/profile` | Logged-in user | edit name, upload avatar, change language, toggle 2FA | `GET/PATCH /users/me` |

---

## 5. API — endpoint by endpoint

**`POST /auth/register`**
Request: `{ email, password, full_name }` → hashes password (use **bcrypt** or **argon2**, never store plain text), creates a `users` row, assigns default role `patient`.
Response: `{ user, access_token, refresh_token }`

**`POST /auth/login`**
Request: `{ email, password }`. If the user has 2FA enabled, first response is `{ twofa_required: true }`; the frontend then sends `{ email, password, twofa_code }`.
Response: `{ user, access_token, refresh_token }`

**`GET /auth/oauth/:provider`** → redirects to Google / 42. **`/callback`** receives the code, finds-or-creates the user, links it in `accounts`, returns tokens. Use **Passport** with the Google and 42 strategies.

**`POST /auth/2fa/setup`** → generates a TOTP secret with **otplib**, stores it, returns an `otpauth://` URL. Frontend turns that into a QR code (library: `qrcode`).
**`POST /auth/2fa/verify`** → checks the 6-digit code, flips `twofa_enabled = true`.

**`GET /auth/permissions`** → returns the current user's effective permissions, so the frontend can hide buttons the user can't use.

---

## 6. Your database tables in detail

```
users:            id, email(unique), password_hash, full_name, avatar_url,
                  locale(default 'en'), twofa_enabled(bool), twofa_secret, created_at
accounts:         id, user_id→users, provider('google'|'42'), provider_account_id
roles:            id, name('patient'|'receptionist'|'doctor'|'admin')
permissions:      id, action('create'|'read'|'update'|'delete'), resource('booking'|'resource'|...)
user_roles:       user_id→users, role_id→roles
role_permissions: role_id→roles, permission_id→permissions
```
A user has one or more roles; a role has many permissions. That join is the whole "advanced permissions" module.

---

## 7. Your build order (personal checklist)

**Week 0 (with the whole team):**
- [ ] Set up **Prisma** schema for your 6 tables (you're likely the one who initializes Prisma — coordinate with Dev 5).
- [ ] Fake JWT + `useAuth()` so others aren't blocked. Publish the contracts in §3.

**Weeks 1–2 (Identity + Catalog sprint):**
- [ ] Real register + login (password hashing + JWT).
- [ ] `JwtAuthGuard`, `RolesGuard`, `@Roles()` decorator — hand these to Dev 2 & Dev 4.
- [ ] `useAuth()` + `<RequireRole>` on the frontend — hand to everyone.
- [ ] Seed the four roles and basic permissions.
- [ ] **Milestone: a user can log in and the app knows their role.**

**Weeks 8–9 (Accessibility + Extras sprint):**
- [ ] OAuth (Google + 42) fully working.
- [ ] 2FA fully working (QR + verify + login flow).
- [ ] Profile page polished, avatar upload, language preference saved.

---

## 8. Beginner tips & gotchas

- **Never store passwords in plain text.** Hash with bcrypt/argon2. This is the #1 thing evaluators check.
- **HTTPS is mandatory** for anything touching auth — Dev 5's nginx handles the certificate, but test that login works over `https://`.
- **JWT + refresh token:** short-lived access token (~15 min), longer refresh token. Keep it simple; don't over-engineer.
- **2FA flow trips people up:** the secret is generated once at *setup*; at *login* you only verify the 6-digit code. Store the secret, not the code.
- **OAuth needs redirect URLs** registered in Google/42 developer consoles — do this early, it takes admin time.
- **Test your guard early** by protecting one dummy route and confirming a `patient` gets `403` on an admin route.

---

## 9. Definition of done (your part)
A user can register, log in (email, Google, or 42), optionally with 2FA, edit their profile, and — critically — **every other module can protect a route by role and read `GET /users/me`.** When Dev 2/3/4/5 can all call your guard and hook without you, you're done.