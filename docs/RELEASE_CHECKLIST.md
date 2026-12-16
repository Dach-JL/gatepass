# GatePass Release Readiness Checklist & Known MVP Limitations

Based on Appendix D and Section 17 of `GatePass_Complete_Project_Documentation.pdf`.

## Engineering Verification Status
- [x] Monorepo (`backend/`, `frontend/`, `packages/shared`) builds, lints, and typechecks cleanly
- [x] All 16 Prisma models + PostgreSQL `CHECK` and partial-unique constraints committed in versioned migrations
- [x] Runtime (`DATABASE_URL`) and migration (`DIRECT_URL`) connection strings separated
- [x] Argon2id password hashing, rotating refresh tokens with reuse-family revocation, and suspended-account blocking
- [x] Multi-role RBAC + resource ownership/assignment policy checks tested
- [x] Atomic conditional inventory reservation, `Idempotency-Key`, and exactly-once stale-booking expiry worker implemented & tested
- [x] Provider-agnostic `PaymentAdapter` (`manual` reconciliation + HMAC-SHA256 webhook verification & replay protection) implemented & tested
- [x] Opaque, PII-free HMAC-derived QR ticket credentials with SHA-256 hash storage implemented & tested
- [x] Atomic QR check-in with unique `check_ins.ticket_id` constraint & `P2002` conflict handling implemented & tested
- [x] Expo SDK 58 mobile app with Attendee, Organizer, and Staff (`Expo Camera` QR Scanner) workspaces implemented
- [x] GitHub Actions CI configured with PostgreSQL 16 service container running real integration & concurrency E2E tests

## Pre-Production Operational Sign-Off (Before Live Public Launch)
- [ ] Neon production branch provisioned with least-privilege credentials and backup/PITR verified
- [ ] Production secrets configured in managed host (never committed to Git)
- [ ] HTTPS, strict `CORS_ORIGINS`, and monitoring/alerting enabled on production host
- [ ] Cloudinary production credentials & upload presets verified
- [ ] Physical Android device QA completed on `preview` APK (camera permissions, poor network, outdoor scanner readability)
- [ ] Local Ethiopian legal, tax, privacy notice, cancellation policy, and support contact reviewed before processing live payments

## Known MVP Limitations (Disclosed per Section 17)
- **Online check-in required**: Multi-device offline check-in conflict resolution is intentionally deferred post-MVP.
- **Manual payment reconciliation**: Live Ethiopian/international payment gateway integration (e.g., Chapa, Telebirr, Stripe) is adapter-ready via `PaymentAdapter` and awaits merchant onboarding and sandbox verification.
- **Mock notifications**: In-app `Notification` records are persisted; external email/push delivery uses `MockNotificationAdapter` until live provider credentials are configured.
- **Deferred features**: Reserved seating maps, recurring events, automated refund orchestration, resale marketplace, and dedicated Admin web console.
