import { Injectable } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { createHmac, randomBytes, timingSafeEqual } from 'crypto';
import {
  PaymentAdapter,
  PaymentInitiationInput,
  PaymentInitiationResult,
  PayoutAccountDetails,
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

    const paymentAccount: PayoutAccountDetails = {
      channel:
        input.eventPayout?.channel?.trim() ||
        this.configService.get<string>(
          'MANUAL_PAYMENT_CHANNEL',
          'Commercial Bank of Ethiopia (CBE) / Telebirr',
        ),
      accountName:
        input.eventPayout?.accountName?.trim() ||
        this.configService.get<string>('MANUAL_PAYMENT_ACCOUNT_NAME', 'GatePass Events'),
      accountNumber:
        input.eventPayout?.accountNumber?.trim() ||
        this.configService.get<string>('MANUAL_PAYMENT_ACCOUNT_NUMBER', '1000123456789'),
    };

    return {
      providerReference,
      paymentAccount,
      instructions: `Send ${(input.amountMinor / 100).toLocaleString()} ${input.currency} to ${paymentAccount.channel} account ${paymentAccount.accountNumber} (${paymentAccount.accountName}), include reference ${input.bookingReference}, and upload your transfer screenshot below.`,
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
