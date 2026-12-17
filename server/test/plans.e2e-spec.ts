import type { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { computePayOSSignature } from '../src/plans/payos.provider.js';
import { PlansModule } from '../src/plans/plans.module.js';
import { SupabaseModule } from '../src/supabase/supabase.module.js';
import { SupabaseService } from '../src/supabase/supabase.service.js';

interface TxRow {
  id: string;
  order_code: number;
  idempotency_key: string;
  provider: string;
  provider_tx_id: string | null;
  plan_id: string;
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

function createE2ESupabase() {
  const rows: TxRow[] = [];
  let seq = 100001;
  const createUser = vi.fn().mockResolvedValue({
    data: { user: { id: 'user-e2e-1' } },
    error: null,
  });

  const adminClient = {
    auth: {
      admin: {
        createUser,
        listUsers: vi.fn().mockResolvedValue({ data: { users: [] }, error: null }),
        deleteUser: vi.fn().mockResolvedValue({ error: null }),
      },
    },
    rpc: vi.fn(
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
        if (!tx) return { data: null, error: { message: 'missing tx' } };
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
        tx.provisioned_family_id = 'family-e2e-1';
        tx.provisioned_user_id = params.p_user_id;
        tx.provider_tx_id = params.p_provider_tx_id ?? tx.provider_tx_id;
        tx.raw_webhook = params.p_raw_webhook;
        tx.webhook_verified = params.p_webhook_verified;
        tx.paid_at = new Date().toISOString();
        return {
          data: [
            {
              family_id: 'family-e2e-1',
              user_id: params.p_user_id,
              already_provisioned: false,
              status: 'paid',
            },
          ],
          error: null,
        };
      },
    ),
    from: () => ({
      select: () => ({
        eq: (col: string, val: unknown) => ({
          maybeSingle: async () => {
            const found = rows.find((r) => r[col as keyof TxRow] === val);
            return { data: found ? { ...found } : null, error: null };
          },
        }),
      }),
      insert: (payload: Partial<TxRow>) => ({
        select: () => ({
          single: async () => {
            const created: TxRow = {
              id: `tx-${rows.length + 1}`,
              order_code: seq++,
              idempotency_key: payload.idempotency_key!,
              provider: payload.provider!,
              provider_tx_id: null,
              plan_id: payload.plan_id!,
              seat_count: payload.seat_count ?? 1,
              amount_vnd: payload.amount_vnd!,
              buyer_email: payload.buyer_email!,
              buyer_full_name: payload.buyer_full_name!,
              family_name: payload.family_name!,
              status: 'pending',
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
      update: (patch: Partial<TxRow>) => ({
        eq: (col1: string, val1: unknown) => {
          const promise = Promise.resolve().then(() => {
            for (const row of rows) {
              if (row[col1 as keyof TxRow] === val1) Object.assign(row, patch);
            }
            return { error: null };
          });
          return Object.assign(promise, {
            eq: async (col2: string, val2: unknown) => {
              for (const row of rows) {
                if (
                  row[col1 as keyof TxRow] === val1 &&
                  row[col2 as keyof TxRow] === val2
                ) {
                  Object.assign(row, patch);
                }
              }
              return { error: null };
            },
          });
        },
      }),
    }),
  };

  return {
    createUser,
    supabase: {
      createAdminClient: () => adminClient,
      createAnonClient: () => ({}),
      createUserClient: () => ({}),
    },
  };
}

describe('Plans & PayOS Webhook API (e2e)', () => {
  const origProvider = process.env.PAYMENT_PROVIDER;
  const origClientId = process.env.PAYOS_CLIENT_ID;
  const origApiKey = process.env.PAYOS_API_KEY;
  const origChecksum = process.env.PAYOS_CHECKSUM_KEY;
  const origFetch = globalThis.fetch;
  let app: INestApplication | null = null;

  afterEach(async () => {
    if (origProvider === undefined) delete process.env.PAYMENT_PROVIDER;
    else process.env.PAYMENT_PROVIDER = origProvider;
    if (origClientId === undefined) delete process.env.PAYOS_CLIENT_ID;
    else process.env.PAYOS_CLIENT_ID = origClientId;
    if (origApiKey === undefined) delete process.env.PAYOS_API_KEY;
    else process.env.PAYOS_API_KEY = origApiKey;
    if (origChecksum === undefined) delete process.env.PAYOS_CHECKSUM_KEY;
    else process.env.PAYOS_CHECKSUM_KEY = origChecksum;
    globalThis.fetch = origFetch;
    if (app) {
      await app.close();
      app = null;
    }
  });

  it('supports PayOS checkout -> pending order polling -> HMAC webhook verification -> idempotent retry', async () => {
    process.env.PAYMENT_PROVIDER = 'payos';
    process.env.PAYOS_CLIENT_ID = 'client-id';
    process.env.PAYOS_API_KEY = 'api-key';
    process.env.PAYOS_CHECKSUM_KEY = 'checksum-e2e-key';

    globalThis.fetch = vi.fn().mockResolvedValue(
      Response.json({
        code: '00',
        data: {
          paymentLinkId: 'pl-e2e-1',
          checkoutUrl: 'https://pay.payos.vn/web/pl-e2e-1',
          qrCode: '000201010212...',
        },
      }),
    ) as typeof fetch;

    const mock = createE2ESupabase();
    const moduleFixture = await Test.createTestingModule({
      imports: [SupabaseModule, PlansModule],
    })
      .overrideProvider(SupabaseService)
      .useValue(mock.supabase)
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();

    const checkoutRes = await request(app.getHttpServer())
      .post('/api/plans/checkout')
      .send({
        plan_id: 'payg',
        seat_count: 5,
        family_name: 'Họ Trần',
        full_name: 'Trần Văn B',
        email: 'tran@example.com',
        idempotency_key: 'e2e-idem-1',
      })
      .expect(201);

    expect(checkoutRes.body).toMatchObject({
      order_code: 100001,
      provider: 'payos',
      status: 'pending',
      amount: 17500,
      seat_count: 5,
      sandbox: false,
      checkout_url: 'https://pay.payos.vn/web/pl-e2e-1',
    });
    expect(mock.createUser).not.toHaveBeenCalled();

    const pendingOrder = await request(app.getHttpServer())
      .get('/api/plans/orders/100001')
      .expect(200);
    expect(pendingOrder.body).toMatchObject({
      order_code: 100001,
      status: 'pending',
      amount: 17500,
      family_name: 'Họ Trần',
    });
    expect(pendingOrder.body.temp_password).toBeUndefined();

    const badWebhookData = { orderCode: 100001, amount: 17500, code: '00' };
    await request(app.getHttpServer())
      .post('/api/payments/webhook/payos')
      .send({
        code: '00',
        success: true,
        data: badWebhookData,
        signature: 'deadbeef'.repeat(8),
      })
      .expect(401);

    const underpaidData = { orderCode: 100001, amount: 1000, code: '00' };
    await request(app.getHttpServer())
      .post('/api/payments/webhook/payos')
      .send({
        code: '00',
        success: true,
        data: underpaidData,
        signature: computePayOSSignature(underpaidData, 'checksum-e2e-key'),
      })
      .expect(400);

    const validData = {
      orderCode: 100001,
      amount: 17500,
      reference: 'FT-100001',
      code: '00',
    };
    const validSignature = computePayOSSignature(validData, 'checksum-e2e-key');

    const firstConfirm = await request(app.getHttpServer())
      .post('/api/payments/webhook/payos')
      .send({
        code: '00',
        success: true,
        data: validData,
        signature: validSignature,
      })
      .expect(200);
    expect(firstConfirm.body).toEqual({
      ok: true,
      idempotent: false,
      order_code: 100001,
      status: 'paid',
      family_id: 'family-e2e-1',
    });
    expect(mock.createUser).toHaveBeenCalledTimes(1);

    const retryConfirm = await request(app.getHttpServer())
      .post('/api/payments/webhook/payos')
      .send({
        code: '00',
        success: true,
        data: validData,
        signature: validSignature,
      })
      .expect(200);
    expect(retryConfirm.body).toEqual({
      ok: true,
      idempotent: true,
      order_code: 100001,
      status: 'paid',
      family_id: 'family-e2e-1',
    });
    expect(mock.createUser).toHaveBeenCalledTimes(1);

    const paidOrder = await request(app.getHttpServer())
      .get('/api/plans/orders/100001')
      .expect(200);
    expect(paidOrder.body).toMatchObject({
      order_code: 100001,
      status: 'paid',
      family_id: 'family-e2e-1',
      family_name: 'Họ Trần',
    });
  });
});
