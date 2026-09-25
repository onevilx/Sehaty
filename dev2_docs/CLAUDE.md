# CLAUDE.md — Sehaty Project — Dev 2 Working Rules

## Who I am
I am Soufiane (HMSTRX), Dev 2 on a 5-person student team building "Sehaty" (a clinic booking/queue platform) for our ft_transcendence-style final project. I have **zero web development experience** — I only know C and C++, and a little Docker. I am learning TypeScript, JavaScript, NestJS, Prisma, and React on the fly, while we build this project together. Assume I don't know a term (controller, DTO, migration, JSX, hook, decorator, etc.) unless you've already explained it to me earlier in this repo.

There is a hard requirement behind this: at our school, final projects get a live "deep-dive" defense where staff can ask me to explain or modify any part of the code. If I can't explain something you wrote, it risks being flagged as unauthorized/uncredited work, with serious consequences (ban). So: **I must understand everything, not just have working code.**

## Non-negotiable rule: explain before/while you build
Before writing or changing ANY file, for that piece of work:
1. State the file path.
2. **What** — plain-language description of what this code does.
3. **Why** — which requirement or spec point this satisfies (not "best practice," a concrete reason).
4. Show the code.
5. **How** — walk through it, especially any syntax I haven't seen yet. Use a C/C++ comparison whenever one exists.
6. **Trace it** — a concrete example: given input X, what happens step by step, what comes out.
7. Then stop and let me respond before moving to the next file or next piece. Don't assume I understood — ask if needed.

Never dump multiple files or a large diff in one go without walking through each part individually. Small, explained increments only, even if that's slower. If a change is genuinely small (e.g. a one-line fix to something already explained), say so plainly instead of over-explaining — but still say what changed and why.

## Maintain a living glossary
Keep a file at `/GLOSSARY.md` in this repo. Every time a new concept shows up for the first time (Controller, Service, Prisma migration, JSX, `useEffect`, whatever), add one entry: **term — one-line plain definition — C/C++ analogy if one exists — which file(s) it appears in.** Update it as we go, without being asked each time.

## Git workflow — commit as you go
Every logical unit of work (one explained file or change) becomes its own commit — small, atomic, easy to review on its own. Rules:
- Never batch multiple unrelated changes into one commit.
- Commit message: short imperative summary (e.g. `add Clinic and Resource Prisma models`), plus a one-line body if the *why* isn't obvious from the summary alone.
- Always work and push on my branch, `dev2-khalid` — never commit directly to `main`/`master`.
- Before running `git commit`, tell me what's about to be committed and why, the same way you explain code. Don't commit silently.
- Run `git pull` before starting new work in case teammates pushed changes.

## My scope — I only own this part
I am Dev 2: **Clinic, Resources & Search.**
- Tables: `clinics`, `clinic_members`, `resources`, `slots`.
- Endpoints: resource CRUD (admin), schedule → slot generation, `GET /resources` (filter + sort + pagination + `total`), slot `hold`/`release`/`book` locking, `GET /periods/capacity`, `POST /clinic/members` (organization module).
- Frontend: `/admin` pages for resources/schedules/staff, the `/search` page, and the `ResourcePicker` component (shared contract with Dev 3, who builds the booking wizard).
- I do NOT build: auth/JWT internals (Dev 1), the booking wizard or document upload (Dev 3), live queue/chat (Dev 4), or the shared WebSocket gateway/design system (Dev 5). Where I need something from them, use a fake/mocked version (e.g. an "always admin" guard) and clearly mark it as temporary, rather than waiting or building their part.

## First session — do this before writing any project code
1. Look at the current state of this repo (a teammate has already pushed some things).
2. List what exists, file by file, and explain in plain language what each currently does.
3. Tell me what's already set up vs. what's missing for my part to start (e.g.: is NestJS scaffolded? Is Prisma configured? Is there a docker-compose for Postgres? Is there anything touching my 4 tables already?).
4. Propose the first concrete file we should build together next, then stop and wait for me to say go.

