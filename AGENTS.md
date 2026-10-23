# Repository Guidelines

## Project Structure & Module Organization

Sehaty is a clinic booking application using NestJS, React/Vite, PostgreSQL, and Prisma.
- `backend/src/`: feature modules, controllers, services, DTOs, authentication, and shared infrastructure.
- `backend/prisma/`: shared schema, migrations, and seed scripts.
- `backend/test/`: database integration tests; unit tests sit beside backend source files.
- `frontend/src/app/`: pages, routes, and UI components. Additional shared components live in `frontend/src/components/`.
- `frontend/src/hooks/`, `i18n/`, and `styles/`: reusable hooks, translations, and visual assets/styles.
- `nginx/` and `docker-compose.yml`: HTTPS proxy and service orchestration. `dev2_docs/` contains module maps and integration handoffs.

## Build, Test, and Development Commands

Run commands from the indicated package directory; the root package has no development scripts.
- Root: `cp .env.example .env`, then `docker compose up --build` starts the full stack at `https://localhost`. Use `docker compose down` to stop it.
- Install dependencies with `npm install` separately in `backend/` and `frontend/`.
- Backend: `npx prisma generate` generates database types; `npm run start:dev` starts watch mode; `npm run build` generates Prisma types and compiles NestJS.
- Frontend: `npm run dev` starts Vite; `npm run build` produces the production bundle; `npm run preview` serves that bundle locally.
- Backend: `npm run lint` applies ESLint fixes; `npm run format` applies Prettier.

## Coding Style & Naming Conventions

Use TypeScript and two-space indentation. Backend Prettier uses single quotes and trailing commas; preserve surrounding frontend formatting. Use PascalCase for React components/classes and camelCase for functions/variables. Follow NestJS filenames such as `slots.service.ts` and `upload-document.dto.ts`. Reuse existing UI components and translation infrastructure.

## Testing Guidelines

Backend tests use Jest and ts-jest: `npm test` runs colocated `*.spec.ts` files; `npm run test:cov` reports coverage. No minimum coverage threshold is configured. Add tests for changed behavior, especially authorization, validation, and booking concurrency. For `npm run test:e2e`, prepare `backend/.env.test` from its example and provision the migrated `sihaty_test` database. Frontend has no configured test script; run its build and manually check affected flows.

## Commit & Pull Request Guidelines

History commonly uses scoped Conventional Commits: `feat(slots): ...`, `fix(slots): ...`, and `docs(glossary): ...`. Prefer this format and focused commits. PRs should describe behavior changes, link relevant issues, list validation performed, and include screenshots for UI changes. Call out schema migrations and API changes affecting other modules.

## Security & Configuration

Keep credentials in local environment files. Never commit secrets or use production databases for tests. Coordinate changes to the shared Prisma schema and include migration files when persisting schema changes.
