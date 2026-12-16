# GatePass

Mobile-first Event Ticketing & Entry Management System built with **React Native + Expo (SDK 58)**, **NestJS**, **Neon PostgreSQL**, and **Prisma**.

## Monorepo Layout

- `backend/` — NestJS REST API (`/api/v1`, Swagger docs at `/docs`, 16 domain modules, Prisma + Neon PostgreSQL)
- `frontend/` — React Native + Expo SDK 58 mobile app (Attendee, Organizer, and Staff QR Scanner workspaces)
- `packages/shared/` — Shared TypeScript enums, error codes, and pagination contracts
- `docs/` — [Deployment Guide](docs/DEPLOYMENT.md), [Release Checklist](docs/RELEASE_CHECKLIST.md), and architecture notes

## Quick Start

```bash
# 1. Install dependencies across all workspaces
npm install

# 2. Build shared package and generate Prisma client
npm run build --workspace=@gatepass/shared
npm run db:generate

# 3. Copy environment templates (never commit real .env files)
cp backend/.env.example backend/.env
cp frontend/.env.example frontend/.env

# 4. Apply Prisma migrations & seed synthetic dev data (requires DATABASE_URL & DIRECT_URL)
npm run db:migrate:deploy
npm run db:seed

# 5. Start NestJS API (http://localhost:4000/api/v1, Swagger at /docs)
npm run api:dev

# 6. Start Expo mobile app (Expo Go / Android)
npm run mobile:dev
```

## Verification & Isolated Concurrency Tests

```bash
# Build, lint, typecheck, and unit tests
npm run build
npm run lint
npm run typecheck
npm run test

# Full PostgreSQL integration & concurrency E2E tests (via Docker Postgres on port 5433)
npm run db:test:up
npm run db:migrate:deploy
npm run test:e2e --workspace=@gatepass/api
npm run db:test:down
```
