import { Injectable } from '@nestjs/common';

export type PaymentProviderName = 'mock' | 'payos';
export type PaymentStatus =
  | 'pending'
  | 'paid'
  | 'failed'
  | 'expired'
  | 'refunded';

export interface CreatePaymentLinkInput {
  orderCode: number;
  amountVnd: number;
  description: string;
  returnUrl: string;
  cancelUrl: string;
  buyerEmail: string;
  buyerName: string;
}

export interface CreatePaymentLinkResult {
  provider: PaymentProviderName;
  providerTxId: string | null;
  checkoutUrl: string | null;
  qrCode: string | null;
  instantPaid: boolean;
  sandbox: boolean;
}

export interface VerifiedWebhookEvent {
  orderCode: number;
  amountVnd: number;
  providerTxId: string | null;
  paid: boolean;
  raw: Record<string, unknown>;
}

export interface PaymentProvider {
  readonly name: PaymentProviderName;
  createPaymentLink(
    input: CreatePaymentLinkInput,
  ): Promise<CreatePaymentLinkResult>;
}

export function getConfiguredPaymentProviderName(
  env: NodeJS.ProcessEnv = process.env,
): PaymentProviderName {
  return env.PAYMENT_PROVIDER?.trim().toLowerCase() === 'payos'
    ? 'payos'
    : 'mock';
}

@Injectable()
export class MockPaymentProvider implements PaymentProvider {
  readonly name = 'mock' as const;

  createPaymentLink(
    input: CreatePaymentLinkInput,
  ): Promise<CreatePaymentLinkResult> {
    return Promise.resolve({
      provider: 'mock',
      providerTxId: `mock_${input.orderCode}`,
      checkoutUrl: null,
      qrCode: null,
      instantPaid: true,
      sandbox: true,
    });
  }
}
