# GatePass Deployment & Operations Guide

## 1. Neon PostgreSQL Setup
1. Create a Neon project in the region closest to your API host.
2. Create separate `development` and `production` branches.
3. Copy both connection strings into your host's secret manager (never commit `.env`):
   - `DATABASE_URL` — Neon **pooled** connection string (used at runtime by NestJS/Prisma).
   - `DIRECT_URL` — Neon **direct** connection string (used by `prisma migrate deploy`).
4. Apply migrations as a controlled release step:
   ```bash
   npm run db:migrate:deploy
   ```
   Never run `prisma migrate dev` against production.

## 2. Backend API Deployment (`backend/`)
- Build & run via [backend/Dockerfile](../backend/Dockerfile) or a managed Node.js 22 host (Render, Railway, Fly.io, Cloud Run).
- Required production environment variables (see [backend/.env.example](../backend/.env.example)):
  - `NODE_ENV=production`, `PORT=4000`, `CORS_ORIGINS` (strict allowlist)
  - `DATABASE_URL`, `DIRECT_URL`
  - `JWT_ACCESS_SECRET` (>= 32 chars), `JWT_REFRESH_SECRET` (>= 32 chars), `TICKET_CREDENTIAL_SECRET` (>= 32 chars)
  - `STORAGE_PROVIDER=cloudinary`, `STORAGE_CLOUD_NAME`, `STORAGE_API_KEY`, `STORAGE_API_SECRET`
  - `PAYMENT_PROVIDER=manual` (or future live adapter), `PAYMENT_WEBHOOK_SECRET`
  - `NOTIFICATION_PROVIDER=mock` (swap adapter when live email/push is enabled)
- Verify liveness & DB readiness after deploy:
  - `GET https://<api-host>/api/v1/health`
  - `GET https://<api-host>/api/v1/health/ready`
  - Swagger UI: `https://<api-host>/docs`

## 3. Mobile Android Build (`frontend/`)
1. Configure `EXPO_PUBLIC_API_URL` in EAS environment secrets (public URL only — never add private secrets with `EXPO_PUBLIC_`).
2. Build profiles are defined in [frontend/eas.json](../frontend/eas.json):
   - Internal QA APK: `cd frontend && npx eas build --platform android --profile preview`
   - Production Play Store AAB: `cd frontend && npx eas build --platform android --profile production`

## 4. Rollback & Incident Response
- Keep a known-good API container image/release available for instant rollback.
- Use expand-and-contract Prisma migrations so schema changes stay backward-compatible during rollback.
- If payment or check-in integrity is in doubt: pause affected operations, preserve logs, reconcile against `audit_logs`, `payments`, and `check_ins`, and never silently edit ticket history.
