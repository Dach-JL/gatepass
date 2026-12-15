import { HttpStatus, Inject, Injectable } from '@nestjs/common';
import { BookingStatus, ErrorCode } from '@gatepass/shared';
import { BookingStatus as PrismaBookingStatus, PaymentStatus, Prisma } from '@prisma/client';
import { randomUUID } from 'crypto';
import type { AuthenticatedUser } from '../../common/auth/authenticated-user.interface';
import { AppException } from '../../common/errors/app.exception';
import { PrismaService } from '../../prisma/prisma.service';
import { AuditService } from '../audit/audit.service';
import { NotificationsService } from '../notifications/notifications.service';
import { ResourcePolicyService } from '../roles/resource-policy.service';
import { TicketsService } from '../tickets/tickets.service';
import { ManualConfirmPaymentDto } from './dto/manual-confirm-payment.dto';
import { PaymentWebhookDto } from './dto/payment-webhook.dto';
import { PAYMENT_ADAPTER, type PaymentAdapter } from './payment-adapter.interface';

@Injectable()
export class PaymentsService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly policyService: ResourcePolicyService,
    private readonly auditService: AuditService,
    private readonly ticketsService: TicketsService,
    private readonly notificationsService: NotificationsService,
    @Inject(PAYMENT_ADAPTER) private readonly paymentAdapter: PaymentAdapter,
  ) {}

  async initiatePayment(
    user: AuthenticatedUser,
    bookingId: string,
    idempotencyKey?: string,
  ) {
    await this.policyService.assertBookingOwnerOrAdmin(user, bookingId);

    const key = idempotencyKey?.trim() || `pay-${bookingId}-${randomUUID()}`;

    const existingByKey = await this.prisma.payment.findUnique({
      where: { idempotencyKey: key },
    });
    if (existingByKey) {
      if (existingByKey.bookingId !== bookingId) {
        throw new AppException(
          ErrorCode.CONFLICT,
          'Idempotency-Key already used for another booking',
          HttpStatus.CONFLICT,
        );
      }
      return existingByKey;
    }

    const booking = await this.prisma.booking.findUnique({
      where: { id: bookingId },
    });

    if (!booking) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Booking not found', HttpStatus.NOT_FOUND);
    }

    if (booking.status !== PrismaBookingStatus.PENDING_PAYMENT) {
      throw new AppException(
        ErrorCode.CONFLICT,
        `Cannot initiate payment for a booking in ${booking.status} state`,
        HttpStatus.CONFLICT,
      );
    }

    if (booking.expiresAt && booking.expiresAt <= new Date()) {
      throw new AppException(
        ErrorCode.BOOKING_EXPIRED,
        'Booking reservation has expired',
        HttpStatus.CONFLICT,
      );
    }

    const initiated = await this.paymentAdapter.initiate({
      bookingId: booking.id,
      bookingReference: booking.bookingReference,
      amountMinor: booking.totalMinor,
      currency: booking.currency,
    });

    return this.prisma.payment.create({
      data: {
        bookingId: booking.id,
        provider: this.paymentAdapter.providerName,
        providerReference: initiated.providerReference,
        amountMinor: booking.totalMinor,
        currency: booking.currency,
        status: PaymentStatus.PENDING,
        idempotencyKey: key,
        metadataJson: {
          ...(initiated.instructions ? { instructions: initiated.instructions } : {}),
          ...(initiated.checkoutUrl ? { checkoutUrl: initiated.checkoutUrl } : {}),
        },
      },
    });
  }

  async getPayment(user: AuthenticatedUser, paymentId: string) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
    });

    if (!payment) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Payment not found', HttpStatus.NOT_FOUND);
    }

    await this.policyService.assertBookingOwnerOrAdmin(user, payment.bookingId);
    return payment;
  }

  /**
   * Authorized manual reconciliation for MVP (organizers for owned events or platform admins).
   * Records actor, evidenceReference, timestamp, and reason in AuditLog.
   */
  async confirmManualPayment(
    actor: AuthenticatedUser,
    paymentId: string,
    dto: ManualConfirmPaymentDto,
  ) {
    const payment = await this.prisma.payment.findUnique({
      where: { id: paymentId },
      include: {
        booking: {
          include: {
            event: { select: { id: true, title: true } },
            items: true,
          },
        },
      },
    });

    if (!payment) {
      throw new AppException(ErrorCode.NOT_FOUND, 'Payment not found', HttpStatus.NOT_FOUND);
    }

    await this.policyService.assertEventOwnerOrAdmin(actor, payment.booking.eventId);

    const now = new Date();
    const confirmed = await this.confirmPaymentAndIssueTickets({
      paymentId: payment.id,
      bookingId: payment.bookingId,
      attendeeId: payment.booking.attendeeId,
      eventTitle: payment.booking.event.title,
      bookingReference: payment.booking.bookingReference,
      items: payment.booking.items.map((i) => ({
        ticketTypeId: i.ticketTypeId,
        quantity: i.quantity,
      })),
      actorUserId: actor.id,
      auditAction: 'PAYMENT_MANUALLY_CONFIRMED',
      auditMetadata: {
        evidenceReference: dto.evidenceReference.trim(),
        reason: dto.reason.trim(),
        verifiedAt: now.toISOString(),
      },
      paymentUpdateData: {
        status: PaymentStatus.SUCCEEDED,
        verifiedAt: now,
        metadataJson: {
          manualReconciliation: {
            confirmedBy: actor.id,
            evidenceReference: dto.evidenceReference.trim(),
            reason: dto.reason.trim(),
            verifiedAt: now.toISOString(),
          },
        },
      },
    });

    return confirmed;
  }

  /**
   * Provider callback webhook handler.
   * Verifies HMAC signature, enforces providerEventId idempotency, validates amount/currency,
   * and atomically confirms or fails the booking.
   */
  async handleWebhook(
    provider: string,
    dto: PaymentWebhookDto,
    rawBody: string,
    signatureHeader?: string,
  ) {
    if (provider !== this.paymentAdapter.providerName) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        `Unsupported payment provider "${provider}"`,
        HttpStatus.BAD_REQUEST,
      );
    }

    if (!this.paymentAdapter.verifyWebhookSignature(rawBody, signatureHeader)) {
      throw new AppException(
        ErrorCode.UNAUTHORIZED,
        'Invalid payment webhook signature',
        HttpStatus.UNAUTHORIZED,
      );
    }

    // Replay / duplicate event protection
    const duplicateEvent = await this.prisma.payment.findFirst({
      where: {
        provider,
        providerEventId: dto.eventId,
      },
      select: { id: true, status: true },
    });

    if (duplicateEvent) {
      return { received: true, duplicate: true, paymentId: duplicateEvent.id };
    }

    const payment = await this.prisma.payment.findFirst({
      where: {
        provider,
        providerReference: dto.providerReference,
      },
      include: {
        booking: {
          include: {
            event: { select: { id: true, title: true } },
            items: true,
          },
        },
      },
    });

    if (!payment || payment.booking.bookingReference !== dto.bookingReference) {
      throw new AppException(
        ErrorCode.NOT_FOUND,
        'Matching payment/booking record not found',
        HttpStatus.NOT_FOUND,
      );
    }

    if (
      payment.amountMinor !== dto.amountMinor ||
      payment.currency.toUpperCase() !== dto.currency.toUpperCase()
    ) {
      throw new AppException(
        ErrorCode.VALIDATION_ERROR,
        'Webhook payment amount or currency does not match booking record',
        HttpStatus.BAD_REQUEST,
      );
    }

    const now = new Date();

    if (dto.status === 'SUCCEEDED') {
      const result = await this.confirmPaymentAndIssueTickets({
        paymentId: payment.id,
        bookingId: payment.bookingId,
        attendeeId: payment.booking.attendeeId,
        eventTitle: payment.booking.event.title,
        bookingReference: payment.booking.bookingReference,
        items: payment.booking.items.map((i) => ({
          ticketTypeId: i.ticketTypeId,
          quantity: i.quantity,
        })),
        actorUserId: null,
        auditAction: 'PAYMENT_WEBHOOK_CONFIRMED',
        auditMetadata: {
          provider,
          providerEventId: dto.eventId,
          providerReference: dto.providerReference,
        },
        paymentUpdateData: {
          status: PaymentStatus.SUCCEEDED,
          providerEventId: dto.eventId,
          verifiedAt: now,
        },
      });

      return { received: true, duplicate: result.alreadyConfirmed, paymentId: payment.id };
    }

    // Payment FAILED: release reservation once
    await this.prisma.$transaction(async (tx) => {
      await tx.payment.update({
        where: { id: payment.id },
        data: {
          status: PaymentStatus.FAILED,
          providerEventId: dto.eventId,
        },
      });

      const updated = await tx.booking.updateMany({
        where: { id: payment.bookingId, status: PrismaBookingStatus.PENDING_PAYMENT },
        data: { status: PrismaBookingStatus.PAYMENT_FAILED },
      });

      if (updated.count === 1) {
        for (const item of payment.booking.items) {
          await tx.ticketType.update({
            where: { id: item.ticketTypeId },
            data: { quantityReserved: { decrement: item.quantity } },
          });
        }

        await this.auditService.log(
          {
            actorUserId: null,
            action: 'PAYMENT_WEBHOOK_FAILED',
            entityType: 'Booking',
            entityId: payment.bookingId,
            metadata: { provider, providerEventId: dto.eventId },
          },
          tx,
        );
      }
    });

    await this.notificationsService.notifyUser({
      userId: payment.booking.attendeeId,
      type: 'PAYMENT_FAILED',
      title: 'Payment failed',
      body: `Your payment for ${payment.booking.event.title} (${payment.booking.bookingReference}) was not completed.`,
    });

    return { received: true, duplicate: false, paymentId: payment.id };
  }

  private async confirmPaymentAndIssueTickets(params: {
    paymentId: string;
    bookingId: string;
    attendeeId: string;
    eventTitle: string;
    bookingReference: string;
    items: Array<{ ticketTypeId: string; quantity: number }>;
    actorUserId: string | null;
    auditAction: string;
    auditMetadata: Prisma.InputJsonValue;
    paymentUpdateData: Prisma.PaymentUpdateInput;
  }) {
    const now = new Date();

    const txResult = await this.prisma.$transaction(async (tx) => {
      // Guarded transition guarantees reserved->sold move and ticket issuance happen at most once.
      const transitioned = await tx.booking.updateMany({
        where: {
          id: params.bookingId,
          status: PrismaBookingStatus.PENDING_PAYMENT,
        },
        data: {
          status: PrismaBookingStatus.CONFIRMED,
          confirmedAt: now,
        },
      });

      if (transitioned.count !== 1) {
        const current = await tx.booking.findUnique({
          where: { id: params.bookingId },
          select: { status: true },
        });
        if (current?.status === PrismaBookingStatus.CONFIRMED) {
          return { alreadyConfirmed: true, ticketIds: [] as string[] };
        }
        throw new AppException(
          ErrorCode.CONFLICT,
          `Booking cannot be confirmed from status ${current?.status ?? 'UNKNOWN'}`,
          HttpStatus.CONFLICT,
        );
      }

      await tx.payment.update({
        where: { id: params.paymentId },
        data: params.paymentUpdateData,
      });

      for (const item of params.items) {
        await tx.ticketType.update({
          where: { id: item.ticketTypeId },
          data: {
            quantityReserved: { decrement: item.quantity },
            quantitySold: { increment: item.quantity },
          },
        });
      }

      const ticketIds = await this.ticketsService.issueTicketsForBookingTx(tx, params.bookingId);

      await this.auditService.log(
        {
          actorUserId: params.actorUserId,
          action: params.auditAction,
          entityType: 'Booking',
          entityId: params.bookingId,
          metadata: params.auditMetadata,
        },
        tx,
      );

      return { alreadyConfirmed: false, ticketIds };
    });

    if (!txResult.alreadyConfirmed) {
      await this.notificationsService.notifyUser({
        userId: params.attendeeId,
        type: 'BOOKING_CONFIRMED',
        title: 'Tickets issued',
        body: `Your booking ${params.bookingReference} for ${params.eventTitle} is confirmed. Your QR tickets are ready in My Tickets.`,
      });
    }

    return {
      bookingId: params.bookingId,
      paymentId: params.paymentId,
      status: BookingStatus.CONFIRMED,
      alreadyConfirmed: txResult.alreadyConfirmed,
      issuedTicketCount: txResult.ticketIds.length,
    };
  }
}
