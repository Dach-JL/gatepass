import { INestApplication, ValidationPipe } from '@nestjs/common';
import { Test, TestingModule } from '@nestjs/testing';
import { createHmac } from 'crypto';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { GlobalExceptionFilter } from '../src/common/filters/global-exception.filter';
import { BookingExpiryService } from '../src/modules/bookings/booking-expiry.service';
import { PrismaService } from '../src/prisma/prisma.service';

const testDbUrl = process.env.TEST_DATABASE_URL || process.env.DATABASE_URL;
const describeWithDb = testDbUrl ? describe : describe.skip;

describeWithDb('GatePass Concurrency, Idempotency & Security (PostgreSQL e2e)', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  let expiryService: BookingExpiryService;

  const webhookSecret = 'ci-test-webhook-secret-32-characters-min';
  let organizerToken: string;
  let attendeeAToken: string;
  let attendeeBToken: string;
  let staffToken: string;
  let unassignedStaffToken: string;
  let eventId: string;
  let otherEventId: string;
  let lastSeatTicketTypeId: string;
  let paidTicketTypeId: string;

  beforeAll(async () => {
    process.env.DATABASE_URL = testDbUrl;
    process.env.PAYMENT_PROVIDER = 'manual';
    process.env.PAYMENT_WEBHOOK_SECRET = webhookSecret;

    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();

    app = moduleFixture.createNestApplication();
    app.setGlobalPrefix('api/v1');
    app.useGlobalPipes(
      new ValidationPipe({
        whitelist: true,
        forbidNonWhitelisted: true,
        transform: true,
      }),
    );
    app.useGlobalFilters(new GlobalExceptionFilter());
    await app.init();

    prisma = app.get(PrismaService);
    expiryService = app.get(BookingExpiryService);

    // Clean database tables in dependency order for isolated repeatable runs.
    await prisma.$transaction([
      prisma.checkIn.deleteMany(),
      prisma.ticket.deleteMany(),
      prisma.payment.deleteMany(),
      prisma.bookingItem.deleteMany(),
      prisma.booking.deleteMany(),
      prisma.idempotencyRecord.deleteMany(),
      prisma.eventStaff.deleteMany(),
      prisma.eventReport.deleteMany(),
      prisma.ticketType.deleteMany(),
      prisma.event.deleteMany(),
      prisma.notification.deleteMany(),
      prisma.auditLog.deleteMany(),
      prisma.refreshSession.deleteMany(),
      prisma.passwordResetToken.deleteMany(),
      prisma.userRole.deleteMany(),
      prisma.user.deleteMany(),
    ]);

    const register = async (email: string, displayName: string, registerAsOrganizer = false) => {
      const res = await request(app.getHttpServer())
        .post('/api/v1/auth/register')
        .send({ email, password: 'TestPassword123!', displayName, registerAsOrganizer })
        .expect(201);
      return res.body as { accessToken: string; user: { id: string } };
    };

    const org = await register('org.e2e@gatepass.local', 'E2E Organizer', true);
    const attA = await register('att.a@gatepass.local', 'Attendee A');
    const attB = await register('att.b@gatepass.local', 'Attendee B');
    const stf = await register('staff.e2e@gatepass.local', 'Assigned Staff');
    const stfOther = await register('staff.other@gatepass.local', 'Unassigned Staff');

    organizerToken = org.accessToken;
    attendeeAToken = attA.accessToken;
    attendeeBToken = attB.accessToken;
    staffToken = stf.accessToken;
    unassignedStaffToken = stfOther.accessToken;

    const startsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000).toISOString();
    const endsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000 + 4 * 3600 * 1000).toISOString();

    // Create & publish primary event
    const evtRes = await request(app.getHttpServer())
      .post('/api/v1/organizer/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Concurrency Summit 2026',
        description: 'Testing inventory and check-in concurrency invariants.',
        category: 'Technology',
        venueName: 'Millennium Hall',
        address: 'Bole',
        city: 'Addis Ababa',
        country: 'ET',
        startsAt,
        endsAt,
        timezone: 'Africa/Addis_Ababa',
        capacity: 50,
        cancellationPolicy: '24h notice',
      })
      .expect(201);
    eventId = evtRes.body.id;

    // 1-seat free ticket type for last-ticket race
    const ttLast = await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        name: 'Final Seat Free',
        priceMinor: 0,
        currency: 'ETB',
        quantityTotal: 1,
      })
      .expect(201);
    lastSeatTicketTypeId = ttLast.body.id;

    // Paid ticket type for webhook & expiry tests
    const ttPaid = await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${eventId}/ticket-types`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        name: 'VIP Paid',
        priceMinor: 50000,
        currency: 'ETB',
        quantityTotal: 10,
      })
      .expect(201);
    paidTicketTypeId = ttPaid.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${eventId}/publish`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .expect(200);

    // Assign staff to primary event
    await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${eventId}/staff`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ email: 'staff.e2e@gatepass.local' })
      .expect(201);

    // Create & publish second event for WRONG_EVENT test
    const otherEvtRes = await request(app.getHttpServer())
      .post('/api/v1/organizer/events')
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({
        title: 'Other Event 2026',
        description: 'Second event for wrong-event check-in testing.',
        category: 'Music',
        venueName: 'Friendship Park',
        address: 'Addis Ababa',
        city: 'Addis Ababa',
        country: 'ET',
        startsAt,
        endsAt,
        timezone: 'Africa/Addis_Ababa',
        capacity: 20,
        cancellationPolicy: 'No refunds',
      })
      .expect(201);
    otherEventId = otherEvtRes.body.id;

    await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${otherEventId}/ticket-types`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ name: 'GA', priceMinor: 0, currency: 'ETB', quantityTotal: 5 })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${otherEventId}/publish`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .expect(200);

    await request(app.getHttpServer())
      .post(`/api/v1/organizer/events/${otherEventId}/staff`)
      .set('Authorization', `Bearer ${organizerToken}`)
      .send({ email: 'staff.e2e@gatepass.local' })
      .expect(201);
  });

  afterAll(async () => {
    await app.close();
  });

  it('Scenario 1: Two attendees racing for the final ticket -> exactly 1 succeeds, inventory never < 0', async () => {
    const [resA, resB] = await Promise.all([
      request(app.getHttpServer())
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${attendeeAToken}`)
        .set('Idempotency-Key', 'race-a')
        .send({ eventId, items: [{ ticketTypeId: lastSeatTicketTypeId, quantity: 1 }] }),
      request(app.getHttpServer())
        .post('/api/v1/bookings')
        .set('Authorization', `Bearer ${attendeeBToken}`)
        .set('Idempotency-Key', 'race-b')
        .send({ eventId, items: [{ ticketTypeId: lastSeatTicketTypeId, quantity: 1 }] }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    expect(statuses).toEqual([201, 409]);

    const tt = await prisma.ticketType.findUniqueOrThrow({ where: { id: lastSeatTicketTypeId } });
    expect(tt.quantitySold).toBe(1);
    expect(tt.quantityTotal - tt.quantityReserved - tt.quantitySold).toBe(0);
  });

  it('Scenario 2: Cross-user booking & ticket access is forbidden (403)', async () => {
    const bkgRes = await request(app.getHttpServer())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${attendeeAToken}`)
      .set('Idempotency-Key', 'cross-user-bkg')
      .send({ eventId, items: [{ ticketTypeId: paidTicketTypeId, quantity: 1 }] })
      .expect(201);

    await request(app.getHttpServer())
      .get(`/api/v1/bookings/${bkgRes.body.bookingId}`)
      .set('Authorization', `Bearer ${attendeeBToken}`)
      .expect(403);
  });

  it('Scenario 3: Forged webhook is rejected; valid duplicate webhook issues tickets exactly once', async () => {
    const bkgRes = await request(app.getHttpServer())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${attendeeAToken}`)
      .set('Idempotency-Key', 'webhook-bkg')
      .send({ eventId, items: [{ ticketTypeId: paidTicketTypeId, quantity: 2 }] })
      .expect(201);

    const payRes = await request(app.getHttpServer())
      .post(`/api/v1/bookings/${bkgRes.body.bookingId}/payment-intents`)
      .set('Authorization', `Bearer ${attendeeAToken}`)
      .set('Idempotency-Key', 'webhook-pay-1')
      .expect(201);

    const webhookBody = {
      eventId: 'evt_wh_unique_1',
      providerReference: payRes.body.providerReference,
      bookingReference: bkgRes.body.bookingReference,
      amountMinor: 100000,
      currency: 'ETB',
      status: 'SUCCEEDED',
    };

    // Forged signature rejected
    await request(app.getHttpServer())
      .post('/api/v1/webhooks/payments/manual')
      .set('x-webhook-signature', 'bad-signature')
      .send(webhookBody)
      .expect(401);

    const validSig = createHmac('sha256', webhookSecret)
      .update(JSON.stringify(webhookBody))
      .digest('hex');

    // First valid webhook confirms booking and issues 2 tickets
    const wh1 = await request(app.getHttpServer())
      .post('/api/v1/webhooks/payments/manual')
      .set('x-webhook-signature', validSig)
      .send(webhookBody)
      .expect(200);
    expect(wh1.body.duplicate).toBe(false);

    // Duplicate valid webhook is idempotent
    const wh2 = await request(app.getHttpServer())
      .post('/api/v1/webhooks/payments/manual')
      .set('x-webhook-signature', validSig)
      .send(webhookBody)
      .expect(200);
    expect(wh2.body.duplicate).toBe(true);

    const issuedTickets = await prisma.ticket.findMany({
      where: { bookingItem: { bookingId: bkgRes.body.bookingId } },
    });
    expect(issuedTickets).toHaveLength(2);
  });

  it('Scenario 4: Concurrent QR check-in -> exactly 1 ACCEPTED, 1 TICKET_ALREADY_USED; wrong event & unassigned staff blocked', async () => {
    const ticketsRes = await request(app.getHttpServer())
      .get('/api/v1/users/me/tickets')
      .set('Authorization', `Bearer ${attendeeAToken}`)
      .expect(200);

    const ticketId = ticketsRes.body[0].id as string;
    const detailRes = await request(app.getHttpServer())
      .get(`/api/v1/tickets/${ticketId}`)
      .set('Authorization', `Bearer ${attendeeAToken}`)
      .expect(200);

    const qrCredential = detailRes.body.qrCredential as string;
    expect(qrCredential).toBeTruthy();

    // Unassigned staff blocked (403)
    await request(app.getHttpServer())
      .post(`/api/v1/staff/events/${eventId}/check-ins/validate`)
      .set('Authorization', `Bearer ${unassignedStaffToken}`)
      .send({ credential: qrCredential })
      .expect(403);

    // Wrong event rejected (409 WRONG_EVENT)
    const wrongEvtRes = await request(app.getHttpServer())
      .post(`/api/v1/staff/events/${otherEventId}/check-ins/validate`)
      .set('Authorization', `Bearer ${staffToken}`)
      .send({ credential: qrCredential })
      .expect(409);
    expect(wrongEvtRes.body.code).toBe('WRONG_EVENT');

    // Concurrent check-in race on the same ticket -> exactly 1 succeeds, 1 ALREADY_USED
    const [scan1, scan2] = await Promise.all([
      request(app.getHttpServer())
        .post(`/api/v1/staff/events/${eventId}/check-ins/validate`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ credential: qrCredential }),
      request(app.getHttpServer())
        .post(`/api/v1/staff/events/${eventId}/check-ins/validate`)
        .set('Authorization', `Bearer ${staffToken}`)
        .send({ credential: qrCredential }),
    ]);

    const scanStatuses = [scan1.status, scan2.status].sort();
    expect(scanStatuses).toEqual([200, 409]);

    const checkInCount = await prisma.checkIn.count({ where: { ticketId } });
    expect(checkInCount).toBe(1);
  });

  it('Scenario 5: Expiring stale booking releases reserved inventory exactly once', async () => {
    const before = await prisma.ticketType.findUniqueOrThrow({ where: { id: paidTicketTypeId } });

    const bkgRes = await request(app.getHttpServer())
      .post('/api/v1/bookings')
      .set('Authorization', `Bearer ${attendeeBToken}`)
      .set('Idempotency-Key', 'expiry-bkg')
      .send({ eventId, items: [{ ticketTypeId: paidTicketTypeId, quantity: 2 }] })
      .expect(201);

    // Force booking into past expiry window
    await prisma.booking.update({
      where: { id: bkgRes.body.bookingId },
      data: { expiresAt: new Date(Date.now() - 60_000) },
    });

    const [exp1, exp2] = await Promise.all([
      expiryService.expireStaleBookings(new Date()),
      expiryService.expireStaleBookings(new Date()),
    ]);

    expect(exp1 + exp2).toBeGreaterThanOrEqual(1);

    const after = await prisma.ticketType.findUniqueOrThrow({ where: { id: paidTicketTypeId } });
    expect(after.quantityReserved).toBe(before.quantityReserved);
  });
});
