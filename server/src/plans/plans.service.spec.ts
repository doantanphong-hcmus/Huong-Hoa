import {
  BadRequestException,
  ConflictException,
  NotFoundException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { computePayOSSignature, PayOSPaymentProvider } from './payos.provider.js';
import { PlansService } from './plans.service.js';

interface StoredTx {
  id: string;
  order_code: number;
  idempotency_key: string;
  provider: string;
  provider_tx_id: string | null;
  plan_id: 'small' | 'big' | 'payg';
  seat_count: number;
  amount_vnd: number;
  buyer_email: string;
  buyer_full_name: string;
  family_name: string;
  status: string;
  checkout_url: string | null;
  qr_code: string | null;
  webhook_verified: boolean;
  raw_webhook: Record<string, unknown> | null;
  provisioned_family_id: string | null;
  provisioned_user_id: string | null;
  expires_at: string;
  paid_at: string | null;
}

function setup(initialRows: StoredTx[] = []) {
  let nextOrderCode = 100001 + initialRows.length;
  const rows: StoredTx[] = initialRows.map((row) => ({ ...row }));

  const inviteUserByEmail = vi.fn().mockResolvedValue({
    data: { user: { id: 'invited-admin', app_metadata: {} } },
    error: null,
  });
  const updateUserById = vi.fn().mockResolvedValue({ error: null });
  const createUser = vi.fn().mockResolvedValue({
    data: { user: { id: 'new-admin' } },
    error: null,
  });
  const listUsers = vi.fn().mockResolvedValue({
    data: { users: [{ id: 'old-user', email: 'buyer@example.com' }] },
    error: null,
  });
  const deleteUser = vi.fn().mockResolvedValue({ error: null });

  const rpc = vi.fn(
    async (
      name: string,
      params: {
        p_order_code: number;
        p_user_id: string;
        p_provider_tx_id: string | null;
        p_raw_webhook: Record<string, unknown> | null;
        p_webhook_verified: boolean;
      },
    ) => {
      if (name !== 'complete_payment_transaction') {
        return { data: null, error: { message: 'unknown rpc' } };
      }
      const tx = rows.find((r) => r.order_code === params.p_order_code);
      if (!tx) return { data: null, error: { message: 'not found' } };
      if (tx.status === 'paid' && tx.provisioned_family_id) {
        return {
          data: [
            {
              family_id: tx.provisioned_family_id,
              user_id: tx.provisioned_user_id,
              already_provisioned: true,
              status: 'paid',
            },
          ],
          error: null,
        };
      }
      tx.status = 'paid';
      tx.provisioned_family_id = 'family-1';
      tx.provisioned_user_id = params.p_user_id;
      tx.provider_tx_id = params.p_provider_tx_id ?? tx.provider_tx_id;
      tx.raw_webhook = params.p_raw_webhook;
      tx.webhook_verified = params.p_webhook_verified;
      tx.paid_at = '2026-12-17T10:00:00.000Z';
      return {
        data: [
          {
            family_id: 'family-1',
            user_id: params.p_user_id,
            already_provisioned: false,
            status: 'paid',
          },
        ],
        error: null,
      };
    },
  );

  const from = vi.fn((table: string) => {
    if (table !== 'payment_transactions') {
      throw new Error(`Unexpected table ${table}`);
    }
    return {
      select: () => ({
        eq: (col: string, val: unknown) => ({
          maybeSingle: async () => {
            const found = rows.find(
              (r) => r[col as keyof StoredTx] === val,
            );
            return { data: found ? { ...found } : null, error: null };
          },
        }),
      }),
      insert: (payload: Partial<StoredTx>) => ({
        select: () => ({
          single: async () => {
            const created: StoredTx = {
              id: `tx-${rows.length + 1}`,
              order_code: nextOrderCode++,
              idempotency_key: payload.idempotency_key!,
              provider: payload.provider!,
              provider_tx_id: null,
              plan_id: payload.plan_id!,
              seat_count: payload.seat_count ?? 1,
              amount_vnd: payload.amount_vnd!,
              buyer_email: payload.buyer_email!,
              buyer_full_name: payload.buyer_full_name!,
              family_name: payload.family_name!,
              status: payload.status ?? 'pending',
              checkout_url: null,
              qr_code: null,
              webhook_verified: false,
              raw_webhook: null,
              provisioned_family_id: null,
              provisioned_user_id: null,
              expires_at: payload.expires_at!,
              paid_at: null,
            };
            rows.push(created);
            return { data: { ...created }, error: null };
          },
        }),
      }),
      update: (patch: Partial<StoredTx>) => ({
        eq: (col1: string, val1: unknown) => {
          const promise = Promise.resolve().then(() => {
            for (const row of rows) {
              if (row[col1 as keyof StoredTx] === val1) {
                Object.assign(row, patch);
              }
            }
            return { error: null };
          });
          return Object.assign(promise, {
            eq: async (col2: string, val2: unknown) => {
              for (const row of rows) {
                if (
                  row[col1 as keyof StoredTx] === val1 &&
                  row[col2 as keyof StoredTx] === val2
                ) {
                  Object.assign(row, patch);
                }
              }
              return { error: null };
            },
          });
        },
      }),
    };
  });

  const service = new PlansService({
    createAdminClient: () => ({
      from,
      rpc,
      auth: {
        admin: {
          createUser,
          inviteUserByEmail,
          updateUserById,
          listUsers,
          deleteUser,
        },
      },
    }),
  } as unknown as SupabaseService);

  const body = {
    plan_id: 'small' as const,
    family_name: 'Họ Nguyễn',
    email: 'buyer@example.com',
    full_name: 'Nguyễn Văn A',
    idempotency_key: 'idem-1',
  };

  return {
    service,
    body,
    rows,
    createUser,
    inviteUserByEmail,
    updateUserById,
    listUsers,
    deleteUser,
    rpc,
  };
}

describe('PlansService checkout, PayOS provider, webhook, and order status', () => {
  const origProvider = process.env.PAYMENT_PROVIDER;
  const origClientId = process.env.PAYOS_CLIENT_ID;
  const origApiKey = process.env.PAYOS_API_KEY;
  const origChecksum = process.env.PAYOS_CHECKSUM_KEY;
  const origInviteMode = process.env.AUTH_INVITE_MODE;
  const origFetch = globalThis.fetch;

  afterEach(() => {
    if (origProvider === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = origProvider;
    if (origClientId === undefined) delete process.env.PAYOS_CLIENT_ID;
    else process.env.PAYOS_CLIENT_ID = origClientId;
    if (origApiKey === undefined) delete process.env.PAYOS_API_KEY;
    else process.env.PAYOS_API_KEY = origApiKey;
    if (origChecksum === undefined) delete process.env.PAYOS_CHECKSUM_KEY;
    else process.env.PAYOS_CHECKSUM_KEY = origChecksum;
    if (origInviteMode === undefined) delete process.env.AUTH_INVITE_MODE;
    else process.env.AUTH_INVITE_MODE = origInviteMode;
    globalThis.fetch = origFetch;
  });

  it('creates Admin in mock mode and ignores client-supplied amount', async () => {
    delete process.env.PAYMENT_PROVIDER;
    const s = setup();
    const result = await s.service.checkout({ ...s.body, amount: 1 } as never);
    expect(result).toMatchObject({
      order_code: 100001,
      provider: 'mock',
      status: 'paid',
      family_id: 'family-1',
      plan: 'small',
      amount: 99000,
      sandbox: true,
    });
    expect(result.temp_password).toBeTruthy();
    expect(s.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        app_metadata: { hh_must_change_password: true },
      }),
    );
    expect(s.rpc).toHaveBeenCalledWith(
      'complete_payment_transaction',
      expect.objectContaining({
        p_order_code: 100001,
        p_user_id: 'new-admin',
        p_member_limit: 31,
      }),
    );
  });

  it('calculates payg amount server-side from seat_count', async () => {
    delete process.env.PAYMENT_PROVIDER;
    const s = setup();
    const result = await s.service.checkout({
      ...s.body,
      plan_id: 'payg',
      seat_count: 10,
      idempotency_key: 'idem-payg',
    });
    expect(result.amount).toBe(35000);
    expect(result.seat_count).toBe(10);
    expect(s.rpc).toHaveBeenCalledWith(
      'complete_payment_transaction',
      expect.objectContaining({ p_member_limit: null }),
    );
  });

  it('adds a new family to an existing account without issuing a password', async () => {
    delete process.env.PAYMENT_PROVIDER;
    const s = setup();
    s.createUser.mockResolvedValue({
      data: { user: null },
      error: { code: 'email_exists' },
    });
    const result = await s.service.checkout(s.body);
    expect(result.temp_password).toBeNull();
    expect(s.rpc).toHaveBeenCalledWith(
      'complete_payment_transaction',
      expect.objectContaining({ p_user_id: 'old-user' }),
    );
  });

  it('removes the new account and marks transaction failed if completion RPC fails', async () => {
    delete process.env.PAYMENT_PROVIDER;
    const s = setup();
    s.rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    await expect(s.service.checkout(s.body)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    expect(s.deleteUser).toHaveBeenCalledWith('new-admin');
    expect(s.rows[0].status).toBe('failed');
  });

  it('rejects unknown plan or invalid seat_count before touching Auth', async () => {
    const s = setup();
    await expect(
      s.service.checkout({ ...s.body, plan_id: 'free' as never }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      s.service.checkout({ ...s.body, plan_id: 'payg', seat_count: 0 }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(s.createUser).not.toHaveBeenCalled();
  });

  it('reuses existing pending order on duplicate idempotency_key and rejects mismatched payload', async () => {
    process.env.PAYMENT_PROVIDER = 'payos';
    process.env.PAYOS_CLIENT_ID = 'cid';
    process.env.PAYOS_API_KEY = 'apikey';
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-secret';
    globalThis.fetch = vi.fn().mockResolvedValue(
      Response.json({
        code: '00',
        data: {
          paymentLinkId: 'pl-1',
          checkoutUrl: 'https://pay.payos.vn/web/pl-1',
          qrCode: '000201010212...',
        },
      }),
    ) as typeof fetch;

    const s = setup();
    const first = await s.service.checkout(s.body);
    expect(first).toMatchObject({
      order_code: 100001,
      provider: 'payos',
      status: 'pending',
      family_id: null,
      checkout_url: 'https://pay.payos.vn/web/pl-1',
      qr_code: '000201010212...',
      sandbox: false,
    });
    expect(s.createUser).not.toHaveBeenCalled();

    const second = await s.service.checkout(s.body);
    expect(second.order_code).toBe(100001);
    expect(globalThis.fetch).toHaveBeenCalledTimes(1);

    await expect(
      s.service.checkout({ ...s.body, plan_id: 'big' }),
    ).rejects.toBeInstanceOf(ConflictException);
  });

  it('verifies PayOS HMAC webhook, rejects invalid signature or underpayment, and stays idempotent on retries', async () => {
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-secret';
    const s = setup([
      {
        id: 'tx-1',
        order_code: 100001,
        idempotency_key: 'idem-payos',
        provider: 'payos',
        provider_tx_id: 'pl-1',
        plan_id: 'small',
        seat_count: 1,
        amount_vnd: 99000,
        buyer_email: 'buyer@example.com',
        buyer_full_name: 'Nguyễn Văn A',
        family_name: 'Họ Nguyễn',
        status: 'pending',
        checkout_url: 'https://pay.payos.vn/web/pl-1',
        qr_code: 'qr-1',
        webhook_verified: false,
        raw_webhook: null,
        provisioned_family_id: null,
        provisioned_user_id: null,
        expires_at: new Date(Date.now() + 600000).toISOString(),
        paid_at: null,
      },
    ]);

    const webhookData = {
      orderCode: 100001,
      amount: 99000,
      reference: 'FT2635100001',
      code: '00',
    };
    const validSignature = computePayOSSignature(
      webhookData,
      'checksum-secret',
    );

    await expect(
      s.service.handlePayOSWebhook({
        code: '00',
        success: true,
        data: webhookData,
        signature: '0'.repeat(64),
      }),
    ).rejects.toBeInstanceOf(UnauthorizedException);

    const underpaidData = { ...webhookData, amount: 50000 };
    await expect(
      s.service.handlePayOSWebhook({
        code: '00',
        success: true,
        data: underpaidData,
        signature: computePayOSSignature(underpaidData, 'checksum-secret'),
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const firstWebhook = await s.service.handlePayOSWebhook({
      code: '00',
      success: true,
      data: webhookData,
      signature: validSignature,
    });
    expect(firstWebhook).toEqual({
      ok: true,
      idempotent: false,
      order_code: 100001,
      status: 'paid',
      family_id: 'family-1',
    });
    expect(s.createUser).toHaveBeenCalledTimes(1);

    const retryWebhook = await s.service.handlePayOSWebhook({
      code: '00',
      success: true,
      data: webhookData,
      signature: validSignature,
    });
    expect(retryWebhook).toEqual({
      ok: true,
      idempotent: true,
      order_code: 100001,
      status: 'paid',
      family_id: 'family-1',
    });
    expect(s.createUser).toHaveBeenCalledTimes(1);
  });

  it('returns public order status without leaking temp_password or raw_webhook', async () => {
    const s = setup([
      {
        id: 'tx-1',
        order_code: 100001,
        idempotency_key: 'idem-1',
        provider: 'payos',
        provider_tx_id: 'pl-1',
        plan_id: 'small',
        seat_count: 1,
        amount_vnd: 99000,
        buyer_email: 'buyer@example.com',
        buyer_full_name: 'Nguyễn Văn A',
        family_name: 'Họ Nguyễn',
        status: 'paid',
        checkout_url: 'https://pay.payos.vn/web/pl-1',
        qr_code: 'qr-1',
        webhook_verified: true,
        raw_webhook: { secret: 'webhook-payload' },
        provisioned_family_id: 'family-1',
        provisioned_user_id: 'new-admin',
        expires_at: new Date(Date.now() + 600000).toISOString(),
        paid_at: '2026-12-17T10:00:00.000Z',
      },
    ]);

    const status = await s.service.getOrderStatus('100001');
    expect(status).toEqual({
      order_code: 100001,
      provider: 'payos',
      status: 'paid',
      plan: 'small',
      seat_count: 1,
      amount: 99000,
      family_name: 'Họ Nguyễn',
      family_id: 'family-1',
      sandbox: false,
      expires_at: expect.any(String),
      paid_at: '2026-12-17T10:00:00.000Z',
    });
    expect('temp_password' in status).toBe(false);
    expect('raw_webhook' in status).toBe(false);

    await expect(s.service.getOrderStatus('abc')).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(s.service.getOrderStatus('999999')).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });

  it('rejects malformed PayOS webhook payloads at provider level', () => {
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-secret';
    const provider = new PayOSPaymentProvider();
    expect(() => provider.verifyWebhook('bad')).toThrow(BadRequestException);
    expect(() => provider.verifyWebhook({})).toThrow(UnauthorizedException);
  });

  it('uses inviteUserByEmail without email_confirm when AUTH_INVITE_MODE=email on paid webhook', async () => {
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-secret';
    process.env.AUTH_INVITE_MODE = 'email';
    const s = setup([
      {
        id: 'tx-email-1',
        order_code: 100001,
        idempotency_key: 'idem-email-1',
        provider: 'payos',
        provider_tx_id: 'pl-email-1',
        plan_id: 'small',
        seat_count: 1,
        amount_vnd: 99000,
        buyer_email: 'verify@example.com',
        buyer_full_name: 'Người Mua Email',
        family_name: 'Họ Phạm',
        status: 'pending',
        checkout_url: 'https://pay.payos.vn/web/pl-email-1',
        qr_code: 'qr-email',
        webhook_verified: false,
        raw_webhook: null,
        provisioned_family_id: null,
        provisioned_user_id: null,
        expires_at: new Date(Date.now() + 600000).toISOString(),
        paid_at: null,
      },
    ]);

    const data = { orderCode: 100001, amount: 99000, code: '00' };
    const result = await s.service.handlePayOSWebhook({
      code: '00',
      success: true,
      data,
      signature: computePayOSSignature(data, 'checksum-secret'),
    });

    expect(result).toMatchObject({ ok: true, status: 'paid', family_id: 'family-1' });
    expect(s.inviteUserByEmail).toHaveBeenCalledWith(
      'verify@example.com',
      expect.objectContaining({
        data: { full_name: 'Người Mua Email' },
      }),
    );
    expect(s.createUser).not.toHaveBeenCalled();
  });
});
