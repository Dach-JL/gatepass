export interface PaymentInitiationInput {
  bookingId: string;
  bookingReference: string;
  amountMinor: number;
  currency: string;
}

export interface PaymentInitiationResult {
  providerReference: string;
  instructions?: string;
  checkoutUrl?: string;
}

export interface VerifiedWebhookEvent {
  providerEventId: string;
  providerReference: string;
  bookingReference: string;
  amountMinor: number;
  currency: string;
  outcome: 'SUCCEEDED' | 'FAILED';
}

export interface PaymentAdapter {
  readonly providerName: string;
  initiate(input: PaymentInitiationInput): Promise<PaymentInitiationResult>;
  verifyWebhookSignature(rawBody: string, signatureHeader?: string): boolean;
}

export const PAYMENT_ADAPTER = Symbol('PAYMENT_ADAPTER');
