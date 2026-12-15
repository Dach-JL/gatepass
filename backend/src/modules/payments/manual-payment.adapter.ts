import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import {
  PaymentAdapter,
  PaymentInitiationInput,
  PaymentInitiationResult,
} from './payment-adapter.interface';

@Injectable()
export class ManualPaymentAdapter implements PaymentAdapter {
  readonly providerName: string;

  constructor(private readonly configService: ConfigService) {
    this.providerName = this.configService.get<string>('PAYMENT_PROVIDER', 'manual');
  }

  async initiate(input: PaymentInitiationInput): Promise<PaymentInitiationResult> {
    const suffix = randomBytes(4).toString('hex').toUpperCase();
    const providerReference = `MAN-${input.bookingReference}-${suffix}`;

    return {
      providerReference,
      instructions:
        'Complete payment using the organizer-approved manual channel and quote your booking reference. Tickets are issued only after verified confirmation.',
    };
  }

  verifyWebhookSignature(rawBody: string, signatureHeader?: string): boolean {
    const secret = this.configService.get<string>('PAYMENT_WEBHOOK_SECRET');
    if (!secret || !signatureHeader) {
      return false;
    }

    const expectedHex = createHmac('sha256', secret).update(rawBody).digest('hex');
    const providedHex = signatureHeader.replace(/^sha256=/i, '').trim();

    if (expectedHex.length !== providedHex.length) {
      return false;
    }

    try {
      return timingSafeEqual(Buffer.from(expectedHex, 'hex'), Buffer.from(providedHex, 'hex'));
    } catch {
      return false;
    }
  }
}
