import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { createHmac, timingSafeEqual } from 'node:crypto';
import type {
  CreatePaymentLinkInput,
  CreatePaymentLinkResult,
  PaymentProvider,
  VerifiedWebhookEvent,
} from './payment-provider.js';

function sortValueDeep(value: unknown): unknown {
  if (Array.isArray(value)) {
    return value.map((item) =>
      item && typeof item === 'object' ? sortObjectKeys(item) : item,
    );
  }
  if (value && typeof value === 'object') {
    return sortObjectKeys(value);
  }
  return value;
}

function sortObjectKeys(input: unknown): Record<string, unknown> {
  if (!input || typeof input !== 'object' || Array.isArray(input)) {
    return {};
  }
  const source = input as Record<string, unknown>;
  const sorted: Record<string, unknown> = {};
  for (const key of Object.keys(source).sort()) {
    sorted[key] = sortValueDeep(source[key]);
  }
  return sorted;
}

export function canonicalizePayOSData(data: Record<string, unknown>): string {
  const sorted = sortObjectKeys(data);
  return Object.keys(sorted)
    .map((key) => {
      const value = sorted[key];
      let serialized = '';
      if (value === null || value === undefined) {
        serialized = '';
      } else if (
        typeof value === 'string' ||
        typeof value === 'number' ||
        typeof value === 'boolean' ||
        typeof value === 'bigint'
      ) {
        serialized = String(value);
      } else {
        serialized = JSON.stringify(value);
      }
      return `${key}=${serialized}`;
    })
    .join('&');
}

export function computePayOSSignature(
  data: Record<string, unknown>,
  checksumKey: string,
): string {
  return createHmac('sha256', checksumKey)
    .update(canonicalizePayOSData(data))
    .digest('hex');
}

export function verifyPayOSSignature(
  data: Record<string, unknown>,
  signature: string,
  checksumKey: string,
): boolean {
  const trimmed = signature.trim().toLowerCase();
  if (!/^[0-9a-f]{64}$/.test(trimmed)) return false;
  const expected = computePayOSSignature(data, checksumKey);
  const actualBuf = Buffer.from(trimmed, 'hex');
  const expectedBuf = Buffer.from(expected, 'hex');
  if (actualBuf.length !== expectedBuf.length) return false;
  return timingSafeEqual(actualBuf, expectedBuf);
}

interface PayOSCreateResponse {
  code?: string;
  desc?: string;
  data?: {
    paymentLinkId?: string;
    checkoutUrl?: string;
    qrCode?: string;
  };
}

@Injectable()
export class PayOSPaymentProvider implements PaymentProvider {
  readonly name = 'payos' as const;

  private getCredentials(): {
    clientId: string;
    apiKey: string;
    checksumKey: string;
    baseUrl: string;
  } {
    const clientId = process.env.PAYOS_CLIENT_ID?.trim();
    const apiKey = process.env.PAYOS_API_KEY?.trim();
    const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim();
    const baseUrl = (
      process.env.PAYOS_API_BASE_URL?.trim() || 'https://api-merchant.payos.vn'
    ).replace(/\/+$/, '');

    if (!clientId || !apiKey || !checksumKey) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình đầy đủ PAYOS_CLIENT_ID, PAYOS_API_KEY, PAYOS_CHECKSUM_KEY.',
      );
    }
    return { clientId, apiKey, checksumKey, baseUrl };
  }

  async createPaymentLink(
    input: CreatePaymentLinkInput,
  ): Promise<CreatePaymentLinkResult> {
    const { clientId, apiKey, checksumKey, baseUrl } = this.getCredentials();
    const signPayload = {
      amount: input.amountVnd,
      cancelUrl: input.cancelUrl,
      description: input.description,
      orderCode: input.orderCode,
      returnUrl: input.returnUrl,
    };
    const signature = computePayOSSignature(signPayload, checksumKey);

    let response: Response;
    try {
      response = await fetch(`${baseUrl}/v2/payment-requests`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-client-id': clientId,
          'x-api-key': apiKey,
        },
        body: JSON.stringify({
          ...signPayload,
          buyerName: input.buyerName,
          buyerEmail: input.buyerEmail,
          signature,
        }),
      });
    } catch {
      throw new ServiceUnavailableException(
        'Không kết nối được tới cổng thanh toán PayOS.',
      );
    }

    const payload = (await response.json().catch(() => ({}))) as PayOSCreateResponse;
    if (!response.ok || payload.code !== '00' || !payload.data?.checkoutUrl) {
      throw new ServiceUnavailableException(
        payload.desc || 'Không tạo được liên kết thanh toán PayOS.',
      );
    }

    return {
      provider: 'payos',
      providerTxId: payload.data.paymentLinkId ?? null,
      checkoutUrl: payload.data.checkoutUrl,
      qrCode: payload.data.qrCode ?? null,
      instantPaid: false,
      sandbox: false,
    };
  }

  verifyWebhook(payload: unknown): VerifiedWebhookEvent {
    if (!payload || typeof payload !== 'object' || Array.isArray(payload)) {
      throw new BadRequestException('Payload webhook PayOS không hợp lệ.');
    }
    const raw = payload as Record<string, unknown>;
    const signature = raw.signature;
    const data = raw.data;
    if (
      typeof signature !== 'string' ||
      !data ||
      typeof data !== 'object' ||
      Array.isArray(data)
    ) {
      throw new UnauthorizedException('Thiếu chữ ký hoặc dữ liệu webhook PayOS.');
    }

    const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim();
    if (!checksumKey) {
      throw new ServiceUnavailableException(
        'Chưa cấu hình PAYOS_CHECKSUM_KEY để xác thực webhook.',
      );
    }

    const dataObj = data as Record<string, unknown>;
    if (!verifyPayOSSignature(dataObj, signature, checksumKey)) {
      throw new UnauthorizedException('Chữ ký webhook PayOS không hợp lệ.');
    }

    const orderCode = Number(dataObj.orderCode);
    const amountVnd = Number(dataObj.amount);
    if (
      !Number.isSafeInteger(orderCode) ||
      orderCode <= 0 ||
      !Number.isFinite(amountVnd) ||
      amountVnd < 0
    ) {
      throw new BadRequestException('Thông tin đơn hàng trong webhook không hợp lệ.');
    }

    const paid =
      raw.code === '00' &&
      raw.success !== false &&
      (dataObj.code === undefined || dataObj.code === '00');

    const providerTxId =
      typeof dataObj.reference === 'string' && dataObj.reference.trim()
        ? dataObj.reference.trim()
        : typeof dataObj.paymentLinkId === 'string' && dataObj.paymentLinkId.trim()
          ? dataObj.paymentLinkId.trim()
          : null;

    return {
      orderCode,
      amountVnd,
      providerTxId,
      paid,
      raw,
    };
  }
}
