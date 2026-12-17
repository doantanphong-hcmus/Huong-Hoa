import {
  BadRequestException,
  ConflictException,
  Injectable,
  Logger,
  NotFoundException,
  Optional,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { SupabaseClient, User } from '@supabase/supabase-js';
import { randomUUID } from 'node:crypto';
import { SupabaseService } from '../supabase/supabase.service.js';
import {
  emailExists,
  findUserByEmail,
  tempPassword,
} from '../accounts/provisioning.js';
import {
  getConfiguredPaymentProviderName,
  MockPaymentProvider,
  type PaymentProviderName,
  type PaymentStatus,
} from './payment-provider.js';
import { PayOSPaymentProvider } from './payos.provider.js';

export type PlanId = 'small' | 'big' | 'payg';
export interface Plan {
  id: PlanId;
  name: string;
  tagline: string;
  /** VND mỗi năm; với payg là giá cho mỗi tài khoản mỗi năm. */
  price: number;
  price_unit: string;
  /** Số tài khoản tối đa (gồm cả Admin); null = không giới hạn. */
  member_limit: number | null;
  highlight?: boolean;
  features: string[];
}

const CORE = [
  'Cây gia phả nhiều đời, sửa trực tiếp',
  'Lịch giỗ âm lịch tự tính theo từng năm',
  'Chuẩn bị giỗ: mâm cúng, món ăn ưa thích',
  'Ảnh thờ lưu riêng tư trong gia đình',
  'Phân quyền Admin / Thành viên, khóa tài khoản',
];

export const PLANS: Plan[] = [
  {
    id: 'small',
    name: 'Gói gia đình nhỏ',
    tagline: 'Cho một nhà, vài thế hệ quây quần.',
    price: 99000,
    price_unit: 'năm',
    member_limit: 31,
    features: ['1 tài khoản Admin + mời tối đa 30 người thân', ...CORE],
  },
  {
    id: 'big',
    name: 'Gói đại gia đình',
    tagline: 'Cho cả dòng họ nội ngoại cùng tham gia.',
    price: 249000,
    price_unit: 'năm',
    member_limit: 100,
    highlight: true,
    features: ['Tối đa 100 tài khoản thành viên', ...CORE],
  },
  {
    id: 'payg',
    name: 'Pay as you go',
    tagline: 'Dùng bao nhiêu trả bấy nhiêu, không giới hạn.',
    price: 3500,
    price_unit: 'tài khoản / năm',
    member_limit: null,
    features: ['Không giới hạn số tài khoản', ...CORE],
  },
];

export interface CheckoutDto {
  plan_id: PlanId;
  family_name: string;
  email: string;
  full_name: string;
  idempotency_key?: string;
  seat_count?: number;
}

interface PaymentTransactionRow {
  id: string;
  order_code: number;
  idempotency_key: string;
  provider: PaymentProviderName | 'vnpay' | 'sepay';
  provider_tx_id: string | null;
  plan_id: PlanId;
  seat_count: number;
  amount_vnd: number;
  buyer_email: string;
  buyer_full_name: string;
  family_name: string;
  status: PaymentStatus;
  checkout_url: string | null;
  qr_code: string | null;
  webhook_verified: boolean;
  provisioned_family_id: string | null;
  provisioned_user_id: string | null;
  expires_at: string;
  paid_at: string | null;
}

interface CompletePaymentRow {
  family_id: string;
  user_id: string;
  already_provisioned: boolean;
  status: string;
}

const ORDER_TTL_MS = 15 * 60 * 1000;

@Injectable()
export class PlansService {
  private readonly logger = new Logger(PlansService.name);

  constructor(
    private readonly supabase: SupabaseService,
    @Optional()
    private readonly mockProvider: MockPaymentProvider = new MockPaymentProvider(),
    @Optional()
    private readonly payosProvider: PayOSPaymentProvider = new PayOSPaymentProvider(),
  ) {}

  list() {
    return PLANS;
  }

  private getAppBaseUrl(): string {
    return (process.env.APP_URL?.trim() || 'http://localhost:5173').replace(
      /\/+$/,
      '',
    );
  }

  protected async provisionBuyerUser(
    admin: SupabaseClient['auth']['admin'],
    email: string,
    fullName: string,
  ): Promise<{
    user: User;
    created: boolean;
    tempPassword: string | null;
    inviteEmailSent: boolean;
  }> {
    const temp = tempPassword();
    const { data, error } = await admin.createUser({
      email,
      password: temp,
      email_confirm: true,
      user_metadata: { full_name: fullName },
      app_metadata: { hh_must_change_password: true },
    });
    let user: User | null = data.user;
    const created = Boolean(user && !error);
    if (!created) {
      if (!emailExists(error)) {
        throw new BadRequestException(
          error?.message ?? 'Chưa tạo được tài khoản.',
        );
      }
      // Đã có tài khoản (ví dụ đang là thành viên bên nội): mua thêm gia đình, giữ mật khẩu cũ.
      user = await findUserByEmail(admin, email);
      if (!user) throw new BadRequestException('Chưa tạo được tài khoản.');
    }
    return {
      user: user!,
      created,
      tempPassword: created ? temp : null,
      inviteEmailSent: false,
    };
  }

  private async completeTransaction(
    admin: SupabaseClient,
    params: {
      orderCode: number;
      userId: string;
      memberLimit: number | null;
      providerTxId: string | null;
      rawWebhook: Record<string, unknown> | null;
      webhookVerified: boolean;
    },
  ): Promise<CompletePaymentRow> {
    const { data, error } = await admin.rpc('complete_payment_transaction', {
      p_order_code: params.orderCode,
      p_user_id: params.userId,
      p_member_limit: params.memberLimit,
      p_provider_tx_id: params.providerTxId,
      p_raw_webhook: params.rawWebhook,
      p_webhook_verified: params.webhookVerified,
    });
    const row = Array.isArray(data)
      ? (data[0] as CompletePaymentRow | undefined)
      : (data as CompletePaymentRow | null);
    if (error || !row?.family_id) {
      throw new ServiceUnavailableException(
        'Chưa tạo được gia đình. Bạn chưa bị trừ tiền, vui lòng thử lại.',
      );
    }
    return row;
  }

  async checkout(body: CheckoutDto) {
    const plan = PLANS.find((p) => p.id === body?.plan_id);
    if (
      !plan ||
      typeof body.family_name !== 'string' ||
      !body.family_name.trim() ||
      body.family_name.trim().length > 120 ||
      typeof body.full_name !== 'string' ||
      !body.full_name.trim() ||
      body.full_name.trim().length > 120 ||
      typeof body.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim())
    ) {
      throw new BadRequestException(
        'Chọn gói và nhập đúng tên gia đình, họ tên, email.',
      );
    }

    let idempotencyKey: string;
    if (body.idempotency_key !== undefined) {
      if (
        typeof body.idempotency_key !== 'string' ||
        !body.idempotency_key.trim() ||
        body.idempotency_key.trim().length > 128
      ) {
        throw new BadRequestException('idempotency_key không hợp lệ.');
      }
      idempotencyKey = body.idempotency_key.trim();
    } else {
      idempotencyKey = randomUUID();
    }

    let seatCount = 1;
    if (plan.id === 'payg' && body.seat_count !== undefined) {
      if (
        typeof body.seat_count !== 'number' ||
        !Number.isInteger(body.seat_count) ||
        body.seat_count < 1 ||
        body.seat_count > 10000
      ) {
        throw new BadRequestException(
          'Số lượng tài khoản khởi tạo phải là số nguyên từ 1 đến 10.000.',
        );
      }
      seatCount = body.seat_count;
    }

    const amountVnd = plan.id === 'payg' ? plan.price * seatCount : plan.price;
    const familyName = body.family_name.trim();
    const fullName = body.full_name.trim();
    const email = body.email.trim();
    const admin = this.supabase.createAdminClient();

    const { data: existingData, error: existingError } = await admin
      .from('payment_transactions')
      .select('*')
      .eq('idempotency_key', idempotencyKey)
      .maybeSingle();

    if (existingError) {
      throw new ServiceUnavailableException(
        'Chưa kiểm tra được trạng thái giao dịch. Vui lòng thử lại.',
      );
    }

    const existing = existingData as PaymentTransactionRow | null;
    if (existing) {
      if (
        existing.plan_id !== plan.id ||
        existing.seat_count !== seatCount ||
        existing.buyer_email.toLowerCase() !== email.toLowerCase()
      ) {
        throw new ConflictException(
          'Khóa giao dịch đã được sử dụng cho một đơn hàng khác.',
        );
      }

      const isExpired =
        existing.status === 'pending' &&
        new Date(existing.expires_at).getTime() <= Date.now();
      if (existing.status === 'pending' && !isExpired) {
        return {
          order_code: existing.order_code,
          provider: existing.provider,
          status: 'pending' as const,
          family_id: null,
          family_name: existing.family_name,
          plan: existing.plan_id,
          amount: existing.amount_vnd,
          seat_count: existing.seat_count,
          email: existing.buyer_email,
          temp_password: null,
          checkout_url: existing.checkout_url,
          qr_code: existing.qr_code,
          expires_at: existing.expires_at,
          sandbox: existing.provider === 'mock',
        };
      }
      if (existing.status === 'paid') {
        return {
          order_code: existing.order_code,
          provider: existing.provider,
          status: 'paid' as const,
          family_id: existing.provisioned_family_id,
          family_name: existing.family_name,
          plan: existing.plan_id,
          amount: existing.amount_vnd,
          seat_count: existing.seat_count,
          email: existing.buyer_email,
          temp_password: null,
          checkout_url: existing.checkout_url,
          qr_code: existing.qr_code,
          expires_at: existing.expires_at,
          paid_at: existing.paid_at,
          sandbox: existing.provider === 'mock',
        };
      }
      throw new ConflictException(
        'Đơn thanh toán trước đó đã hết hạn hoặc thất bại. Vui lòng tạo đơn mới.',
      );
    }

    const providerName = getConfiguredPaymentProviderName();
    const provider =
      providerName === 'payos' ? this.payosProvider : this.mockProvider;
    const expiresAt = new Date(Date.now() + ORDER_TTL_MS).toISOString();

    const { data: insertedData, error: insertError } = await admin
      .from('payment_transactions')
      .insert({
        idempotency_key: idempotencyKey,
        provider: providerName,
        plan_id: plan.id,
        seat_count: seatCount,
        amount_vnd: amountVnd,
        buyer_email: email,
        buyer_full_name: fullName,
        family_name: familyName,
        status: 'pending',
        expires_at: expiresAt,
      })
      .select('*')
      .single();

    if (insertError || !insertedData) {
      throw new ServiceUnavailableException(
        'Chưa khởi tạo được giao dịch thanh toán. Vui lòng thử lại.',
      );
    }

    const tx = insertedData as PaymentTransactionRow;
    const appBase = this.getAppBaseUrl();
    let link;
    try {
      link = await provider.createPaymentLink({
        orderCode: tx.order_code,
        amountVnd,
        description: `HH ${tx.order_code}`,
        returnUrl: `${appBase}/purchase?order_code=${tx.order_code}&status=return`,
        cancelUrl: `${appBase}/purchase?order_code=${tx.order_code}&status=cancel`,
        buyerEmail: email,
        buyerName: fullName,
      });
    } catch (error) {
      await admin
        .from('payment_transactions')
        .update({ status: 'failed' })
        .eq('id', tx.id);
      throw error;
    }

    await admin
      .from('payment_transactions')
      .update({
        provider_tx_id: link.providerTxId,
        checkout_url: link.checkoutUrl,
        qr_code: link.qrCode,
      })
      .eq('id', tx.id);

    if (!link.instantPaid) {
      return {
        order_code: tx.order_code,
        provider: link.provider,
        status: 'pending' as const,
        family_id: null,
        family_name: familyName,
        plan: plan.id,
        amount: amountVnd,
        seat_count: seatCount,
        email,
        temp_password: null,
        checkout_url: link.checkoutUrl,
        qr_code: link.qrCode,
        expires_at: expiresAt,
        sandbox: false,
      };
    }

    const provisioned = await this.provisionBuyerUser(
      admin.auth.admin,
      email,
      fullName,
    );

    try {
      const completed = await this.completeTransaction(admin, {
        orderCode: tx.order_code,
        userId: provisioned.user.id,
        memberLimit: plan.member_limit,
        providerTxId: link.providerTxId,
        rawWebhook: null,
        webhookVerified: false,
      });
      return {
        order_code: tx.order_code,
        provider: link.provider,
        status: 'paid' as const,
        family_id: completed.family_id,
        family_name: familyName,
        plan: plan.id,
        amount: amountVnd,
        seat_count: seatCount,
        email,
        temp_password: provisioned.tempPassword,
        checkout_url: null,
        qr_code: null,
        sandbox: true,
        ...(provisioned.inviteEmailSent ? { invite_sent: true } : {}),
      };
    } catch (error) {
      if (provisioned.created) {
        await admin.auth.admin.deleteUser(provisioned.user.id);
      }
      await admin
        .from('payment_transactions')
        .update({ status: 'failed' })
        .eq('id', tx.id);
      throw error;
    }
  }

  async handlePayOSWebhook(payload: unknown) {
    const event = this.payosProvider.verifyWebhook(payload);
    const admin = this.supabase.createAdminClient();

    const { data, error } = await admin
      .from('payment_transactions')
      .select('*')
      .eq('order_code', event.orderCode)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableException(
        'Chưa tra cứu được giao dịch để xử lý webhook.',
      );
    }
    const tx = data as PaymentTransactionRow | null;
    if (!tx) {
      throw new BadRequestException('Không tìm thấy đơn thanh toán.');
    }

    if (tx.status === 'paid' && tx.provisioned_family_id) {
      return {
        ok: true,
        idempotent: true,
        order_code: tx.order_code,
        status: 'paid' as const,
        family_id: tx.provisioned_family_id,
      };
    }

    if (!event.paid) {
      await admin
        .from('payment_transactions')
        .update({
          status: 'failed',
          provider_tx_id: event.providerTxId ?? tx.provider_tx_id,
          raw_webhook: event.raw,
        })
        .eq('id', tx.id)
        .eq('status', 'pending');

      return {
        ok: true,
        idempotent: false,
        order_code: tx.order_code,
        status: 'failed' as const,
      };
    }

    if (event.amountVnd < tx.amount_vnd) {
      this.logger.warn(
        `Webhook PayOS lệch số tiền cho đơn ${tx.order_code}: nhận ${event.amountVnd}, yêu cầu ${tx.amount_vnd}.`,
      );
      throw new BadRequestException('Số tiền thanh toán không khớp đơn hàng.');
    }

    const plan = PLANS.find((p) => p.id === tx.plan_id);
    const provisioned = await this.provisionBuyerUser(
      admin.auth.admin,
      tx.buyer_email,
      tx.buyer_full_name,
    );

    try {
      const completed = await this.completeTransaction(admin, {
        orderCode: tx.order_code,
        userId: provisioned.user.id,
        memberLimit: plan?.member_limit ?? null,
        providerTxId: event.providerTxId,
        rawWebhook: event.raw,
        webhookVerified: true,
      });
      return {
        ok: true,
        idempotent: Boolean(completed.already_provisioned),
        order_code: tx.order_code,
        status: 'paid' as const,
        family_id: completed.family_id,
      };
    } catch (err) {
      if (provisioned.created) {
        await admin.auth.admin.deleteUser(provisioned.user.id);
      }
      this.logger.error(
        `Lỗi cấp gia đình cho đơn PayOS ${tx.order_code}: ${err instanceof Error ? err.message : String(err)}`,
      );
      throw err;
    }
  }

  async getOrderStatus(orderCodeRaw: string) {
    const trimmed = orderCodeRaw?.trim() ?? '';
    if (!/^\d+$/.test(trimmed)) {
      throw new BadRequestException('Mã đơn hàng không hợp lệ.');
    }
    const orderCode = Number(trimmed);
    if (!Number.isSafeInteger(orderCode) || orderCode <= 0) {
      throw new BadRequestException('Mã đơn hàng không hợp lệ.');
    }

    const admin = this.supabase.createAdminClient();
    const { data, error } = await admin
      .from('payment_transactions')
      .select(
        'order_code,provider,status,plan_id,seat_count,amount_vnd,family_name,provisioned_family_id,expires_at,paid_at',
      )
      .eq('order_code', orderCode)
      .maybeSingle();

    if (error) {
      throw new ServiceUnavailableException(
        'Chưa tra cứu được trạng thái đơn hàng.',
      );
    }
    const tx = data as PaymentTransactionRow | null;
    if (!tx) {
      throw new NotFoundException('Không tìm thấy đơn hàng.');
    }

    let status = tx.status;
    if (
      status === 'pending' &&
      tx.expires_at &&
      new Date(tx.expires_at).getTime() <= Date.now()
    ) {
      status = 'expired';
      await admin
        .from('payment_transactions')
        .update({ status: 'expired' })
        .eq('order_code', orderCode)
        .eq('status', 'pending');
    }

    return {
      order_code: tx.order_code,
      provider: tx.provider,
      status,
      plan: tx.plan_id,
      seat_count: tx.seat_count,
      amount: tx.amount_vnd,
      family_name: tx.family_name,
      family_id: tx.provisioned_family_id,
      sandbox: tx.provider === 'mock',
      expires_at: tx.expires_at,
      paid_at: tx.paid_at,
    };
  }
}
