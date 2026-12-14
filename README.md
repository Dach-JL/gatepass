# GatePass

Mobile-first Event Ticketing & Entry Management System built with **React Native + Expo**, **NestJS**, **Neon PostgreSQL**, and **Prisma**.

## Monorepo Layout

- `apps/api` — NestJS REST API (`/api/v1`, Swagger docs at `/docs`)
- `apps/mobile` — React Native + Expo mobile client (Android-first)
- `packages/shared` — Shared TypeScript enums, error codes, and API contracts
- `docs` — Architecture & operational documentation

## Quick Start

```bash
# 1. Install dependencies across all workspaces
npm install

# 2. Build shared package
npm run build --workspace=@gatepass/shared

# 3. Copy environment templates
cp apps/api/.env.example apps/api/.env
cp apps/mobile/.env.example apps/mobile/.env

# 4. Run API in development mode
npm run api:dev

# 5. Start Expo mobile client
npm run mobile:start
```

## Isolated Test Database (Docker)

```bash
npm run db:test:up
# ...run integration & concurrency tests...
npm run db:test:down
```
