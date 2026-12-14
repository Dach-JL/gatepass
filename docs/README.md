# GatePass Documentation

This directory holds living engineering documentation alongside the project baseline in `GatePass_Complete_Project_Documentation.pdf`.

## Finalized Architecture Decisions (Sprint 0)
- **Monorepo**: `npm` workspaces (`apps/api`, `apps/mobile`, `packages/shared`, `docs`)
- **Backend**: NestJS + TypeScript (REST API under `/api/v1`, Swagger at `/docs`)
- **Mobile**: React Native + Expo + TypeScript (Android-first)
- **Database**: Neon PostgreSQL (primary, pooled `DATABASE_URL` + `DIRECT_URL`) + Docker Compose PostgreSQL for local isolated integration/concurrency tests
- **Media Storage**: Cloudinary
- **Payments**: Provider-agnostic `PaymentAdapter` starting with `manual` reconciliation + free tickets
- **Notifications**: Mock/console delivery + in-app `Notification` records for MVP
