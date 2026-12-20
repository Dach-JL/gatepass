import { ConfigService } from '@nestjs/config';
import { BookingStatus, ErrorCode, Role, UserStatus } from '@gatepass/shared';
import { createHmac } from 'crypto';
import { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketsService } from '../tickets/tickets.service';
import { ManualPaymentAdapter } from './manual-payment.adapter';
import { PaymentsService } from './payments.service';

describe('PaymentsService', () => {
  const webhookSecret = 'test-webhook-secret-32-chars-minimum';
  let service: PaymentsService;
  let prisma: {
    payment: { findUnique: jest.Mock; findFirst: jest.Mock; create: jest.Mock; update: jest.Mock };
    booking: { findUnique: jest.Mock; updateMany: jest.Mock };
    ticketType: { update: jest.Mock };
    $transaction: jest.Mock;
  };
  let policyService: {
    assertBookingOwnerOrAdmin: jest.Mock;
    assertEventOwnerOrAdmin: jest.Mock;
  };
  let auditService: { log: jest.Mock };
  let ticketsService: { issueTicketsForBookingTx: jest.Mock };
  let notificationsService: { notifyUser: jest.Mock };

  const organizer: AuthenticatedUser = {
    id: 'org_1',
    email: 'org@gatepass.local',
    displayName: 'Organizer',
    roles: [Role.ORGANIZER],
    status: UserStatus.ACTIVE,
  };

  beforeEach(() => {
    prisma = {
      payment: { findUnique: jest.fn(), findFirst: jest.fn(), create: jest.fn(), update: jest.fn() },
      booking: { findUnique: jest.fn(), updateMany: jest.fn() },
      ticketType: { update: jest.fn() },
      $transaction: jest.fn((cb: (tx: unknown) => Promise<unknown>) => cb(prisma)),
    };
    policyService = {
      assertBookingOwnerOrAdmin: jest.fn().mockResolvedValue(undefined),
      assertEventOwnerOrAdmin: jest.fn().mockResolvedValue(undefined),
    };
    auditService = { log: jest.fn().mockResolvedValue(undefined) };
    ticketsService = { issueTicketsForBookingTx: jest.fn().mockResolvedValue(['tkt_1', 'tkt_2']) };
    notificationsService = { notifyUser: jest.fn().mockResolvedValue(undefined) };

    const configService = {
      get: jest.fn((key: string, fallback?: string) => {
        if (key === 'PAYMENT_PROVIDER') return 'manual';
        if (key === 'PAYMENT_WEBHOOK_SECRET') return webhookSecret;
        return fallback;
      }),
    } as unknown as ConfigService;

    const adapter = new ManualPaymentAdapter(configService);

    service = new PaymentsService(
      prisma as unknown as PrismaService,
      policyService as unknown as ResourcePolicyService,
      auditService as unknown as AuditService,
      ticketsService as unknown as TicketsService,
      notificationsService as unknown as NotificationsService,
      adapter,
    );
  });

  it('rejects forged webhook callbacks with UNAUTHORIZED without changing state', async () => {
    const payload = {
      eventId: 'evt_forged_1',
      providerReference: 'MAN-GP-123456-ABCD',
      bookingReference: 'GP-123456',
      amountMinor: 50000,
      currency: 'ETB',
      status: 'SUCCEEDED' as const,
    };

    await expect(
      service.handleWebhook('manual', payload, JSON.stringify(payload), 'forged-signature'),
    ).rejects.toMatchObject({ code: ErrorCode.UNAUTHORIZED });

    expect(prisma.booking.updateMany).not.toHaveBeenCalled();
  });

  it('handles duplicate webhooks idempotently with zero duplicate tickets or inventory moves', async () => {
    const payload = {
      eventId: 'evt_dup_1',
      providerReference: 'MAN-GP-123456-ABCD',
      bookingReference: 'GP-123456',
      amountMinor: 50000,
      currency: 'ETB',
      status: 'SUCCEEDED' as const,
    };
    const raw = JSON.stringify(payload);
    const sig = createHmac('sha256', webhookSecret).update(raw).digest('hex');

    prisma.payment.findFirst.mockResolvedValueOnce({ id: 'pay_1', status: 'SUCCEEDED' });

    const result = await service.handleWebhook('manual', payload, raw, sig);
    expect(result).toEqual({ received: true, duplicate: true, paymentId: 'pay_1' });
    expect(prisma.ticketType.update).not.toHaveBeenCalled();
    expect(ticketsService.issueTicketsForBookingTx).not.toHaveBeenCalled();
  });

  it('confirms manual payment, moves reserved->sold, issues tickets, and audits evidence', async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 'pay_1',
      bookingId: 'bkg_1',
      booking: {
        id: 'bkg_1',
        eventId: 'evt_1',
        attendeeId: 'att_1',
        bookingReference: 'GP-7K4M2Q',
        event: { id: 'evt_1', title: 'Addis Tech Summit' },
        items: [{ ticketTypeId: 'tt_1', quantity: 2 }],
      },
    });
    prisma.booking.updateMany.mockResolvedValue({ count: 1 });

    const res = await service.confirmManualPayment(organizer, 'pay_1', {
      evidenceReference: 'BANK-9988',
      reason: 'Confirmed bank deposit',
    });

    expect(res.status).toBe(BookingStatus.CONFIRMED);
    expect(res.issuedTicketCount).toBe(2);
    expect(prisma.ticketType.update).toHaveBeenCalledWith({
      where: { id: 'tt_1' },
      data: {
        quantityReserved: { decrement: 2 },
        quantitySold: { increment: 2 },
      },
    });
    expect(ticketsService.issueTicketsForBookingTx).toHaveBeenCalledTimes(1);
    expect(auditService.log).toHaveBeenCalledWith(
      expect.objectContaining({
        actorUserId: 'org_1',
        action: 'PAYMENT_MANUALLY_CONFIRMED',
        metadata: expect.objectContaining({ evidenceReference: 'BANK-9988' }),
      }),
      expect.anything(),
    );
    expect(notificationsService.notifyUser).toHaveBeenCalledTimes(1);
  });

  it('stores attendee payment screenshot proof without marking payment as SUCCEEDED', async () => {
    const attendee: AuthenticatedUser = {
      id: 'att_1',
      email: 'att@gatepass.local',
      displayName: 'Attendee',
      roles: [Role.ATTENDEE],
      status: UserStatus.ACTIVE,
    };

    prisma.payment.findUnique.mockResolvedValue({
      id: 'pay_1',
      bookingId: 'bkg_1',
      status: 'PENDING',
      metadataJson: { instructions: 'Send via Telebirr' },
      booking: {
        id: 'bkg_1',
        bookingReference: 'GP-123456',
        status: 'PENDING_PAYMENT',
        expiresAt: new Date(Date.now() + 60_000),
        event: { id: 'evt_1', title: 'Addis Tech Summit', organizerId: 'org_1' },
      },
    });
    prisma.payment.update.mockResolvedValue({ id: 'pay_1', status: 'PENDING' });

    const res = await service.submitPaymentProof(attendee, 'pay_1', {
      proofImageUrl: 'data:image/jpeg;base64,/9j/4AAQSkZJRg==',
      transactionReference: 'FT26350XYZ',
    });

    expect(res.status).toBe('PENDING');
    expect(prisma.payment.update).toHaveBeenCalledWith(
      expect.objectContaining({
        data: expect.objectContaining({
          metadataJson: expect.objectContaining({
            instructions: 'Send via Telebirr',
            manualProof: expect.objectContaining({
              submittedBy: 'att_1',
              transactionReference: 'FT26350XYZ',
            }),
          }),
        }),
      }),
    );
    expect(notificationsService.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'org_1', type: 'PAYMENT_PROOF_SUBMITTED' }),
    );
  });

  it('rejects non-image or insecure proof URLs with VALIDATION_ERROR', async () => {
    await expect(
      service.submitPaymentProof(organizer, 'pay_1', {
        proofImageUrl: 'http://insecure.example.com/receipt.png',
      }),
    ).rejects.toMatchObject({ code: ErrorCode.VALIDATION_ERROR });
  });

  it('allows organizer to reject manual payment proof and release reserved inventory', async () => {
    prisma.payment.findUnique.mockResolvedValue({
      id: 'pay_1',
      bookingId: 'bkg_1',
      status: 'PENDING',
      metadataJson: {},
      booking: {
        id: 'bkg_1',
        eventId: 'evt_1',
        attendeeId: 'att_1',
        bookingReference: 'GP-7K4M2Q',
        event: { id: 'evt_1', title: 'Addis Tech Summit' },
        items: [{ ticketTypeId: 'tt_1', quantity: 2 }],
      },
    });
    prisma.booking.updateMany.mockResolvedValue({ count: 1 });

    const res = await service.rejectManualPayment(organizer, 'pay_1', {
      reason: 'Screenshot amount does not match booking total',
    });

    expect(res.status).toBe('FAILED');
    expect(prisma.ticketType.update).toHaveBeenCalledWith({
      where: { id: 'tt_1' },
      data: { quantityReserved: { decrement: 2 } },
    });
    expect(notificationsService.notifyUser).toHaveBeenCalledWith(
      expect.objectContaining({ userId: 'att_1', type: 'PAYMENT_REJECTED' }),
    );
  });

  it('embeds event payout account details when initiating a manual payment', async () => {
    const attendee: AuthenticatedUser = {
      id: 'att_1',
      email: 'att@gatepass.local',
      displayName: 'Attendee',
      roles: [Role.ATTENDEE],
      status: UserStatus.ACTIVE,
    };

    prisma.payment.findUnique.mockResolvedValue(null);
    prisma.booking.findUnique.mockResolvedValue({
      id: 'bkg_1',
      bookingReference: 'GP-99AA11',
      status: 'PENDING_PAYMENT',
      totalMinor: 250000,
      currency: 'ETB',
      expiresAt: new Date(Date.now() + 60_000),
      event: {
        paymentChannel: 'Telebirr',
        paymentAccountName: 'Addis Tech Summit',
        paymentAccountNumber: '0911223344',
      },
    });
    prisma.payment.create.mockImplementation(({ data }: { data: unknown }) => Promise.resolve(data));

    const created = (await service.initiatePayment(attendee, 'bkg_1', 'pay-key-1')) as unknown as {
      metadataJson: { paymentAccount: { channel: string; accountName: string; accountNumber: string } };
    };

    expect(created.metadataJson.paymentAccount).toEqual({
      channel: 'Telebirr',
      accountName: 'Addis Tech Summit',
      accountNumber: '0911223344',
    });
  });
});
