import { HttpStatus, Injectable } from '@nestjs/common';
import { createHmac, randomBytes, randomUUID, timingSafeEqual } from 'node:crypto';
import { LocalDbService } from '../../local-db/local-db.service.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { mapPgErrorToV2, throwV2Error } from '../common/v2-errors.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const MIN_PRORATED_CHARGE_VND = 10000;

export type V2OrderType =
  | 'upgrade'
  | 'renewal'
  | 'addon_seat'
  | 'addon_storage'
  | 'lifetime';

export interface PreviewOrCreateOrderDto {
  order_type?: V2OrderType;
  target_plan_code?: string;
  addon_code?: string;
  quantity?: number;
  idempotency_key?: string;
}

export interface CheckoutNewFamilyDto {
  name?: string;
  lineage_name?: string;
  hometown?: string;
  region_dialect?: 'north' | 'central' | 'south';
  ancestral_house_address?: string;
  target_plan_code?: string;
  idempotency_key?: string;
}

function slugifyNewFamily(input: string): string {
  const base = input
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  return `${base || 'gia-pha'}-${randomBytes(3).toString('hex')}`;
}

export interface PlanRow {
  code: string;
  name: string;
  billing_cycle: 'free' | 'monthly' | 'yearly' | 'lifetime';
  price_vnd: number;
  seat_limit: number | null;
  profile_limit: number | null;
  storage_mb_limit: number;
  features: Record<string, boolean>;
  sort_order: number;
  [key: string]: unknown;
}

export interface AddonRow {
  code: string;
  name: string;
  addon_type: 'seat' | 'storage';
  unit_amount: number;
  yearly_price_vnd: number;
  [key: string]: unknown;
}

export interface SubscriptionRow {
  family_id: string;
  plan_code: string;
  status: 'free' | 'active' | 'grace_period' | 'downgraded' | 'lifetime';
  current_period_start: string | null;
  current_period_end: string | null;
  grace_period_end: string | null;
  extra_seats: number;
  extra_storage_mb: number;
  [key: string]: unknown;
}

function buildSandboxQrSvg(orderCode: number, amount: number, familyName: string): string {
  const safeFamily = familyName.replace(/[<>&"]/g, '');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="240" height="240" viewBox="0 0 240 240">
    <rect width="240" height="240" rx="14" fill="#fffdf7" stroke="#c8b994" stroke-width="3"/>
    <rect x="24" y="24" width="52" height="52" fill="none" stroke="#344b24" stroke-width="8"/>
    <rect x="38" y="38" width="24" height="24" fill="#344b24"/>
    <rect x="164" y="24" width="52" height="52" fill="none" stroke="#344b24" stroke-width="8"/>
    <rect x="178" y="38" width="24" height="24" fill="#344b24"/>
    <rect x="24" y="164" width="52" height="52" fill="none" stroke="#344b24" stroke-width="8"/>
    <rect x="38" y="178" width="24" height="24" fill="#344b24"/>
    <rect x="96" y="40" width="48" height="16" fill="#a8894e"/>
    <rect x="92" y="88" width="56" height="56" rx="8" fill="#f1ead6" stroke="#344b24" stroke-width="2"/>
    <text x="120" y="114" text-anchor="middle" font-family="sans-serif" font-size="11" font-weight="700" fill="#344b24">VIETQR</text>
    <text x="120" y="130" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#7a5a22">#${orderCode}</text>
    <text x="120" y="182" text-anchor="middle" font-family="sans-serif" font-size="12" font-weight="700" fill="#344b24">${amount.toLocaleString('vi-VN')}d</text>
    <text x="120" y="202" text-anchor="middle" font-family="sans-serif" font-size="10" fill="#5b6650">${safeFamily.slice(0, 22)}</text>
  </svg>`;
  return `data:image/svg+xml;utf8,${encodeURIComponent(svg)}`;
}

@Injectable()
export class V2BillingService {
  constructor(private readonly db: LocalDbService) {}

  private async requireBillingAdmin(familyId: string, userId: string) {
    if (!UUID_RE.test(familyId)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Mã gia đình không hợp lệ.', {
        code: 'INVALID_FAMILY_ID',
      });
    }
    const row = (
      await this.db.query<{ role: string; status: string }>(
        'SELECT role, status FROM public.family_memberships WHERE family_id = $1 AND user_id = $2',
        [familyId, userId],
      )
    ).rows[0];
    if (!row || row.status !== 'active' || !['owner', 'admin'].includes(row.role)) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Chỉ Trưởng tộc (Owner) hoặc Admin gia đình mới được quản lý gói cước và thanh toán.',
        { code: 'BILLING_ADMIN_REQUIRED' },
      );
    }
  }

  async getCatalog() {
    const plans = (
      await this.db.query<PlanRow>(
        'SELECT * FROM public.plan_catalog WHERE is_active = true ORDER BY sort_order ASC',
      )
    ).rows;
    const addons = (
      await this.db.query<AddonRow>(
        'SELECT * FROM public.addon_catalog WHERE is_active = true ORDER BY yearly_price_vnd ASC',
      )
    ).rows;
    return { plans, addons };
  }

  async getFamilyBilling(familyId: string, userId: string) {
    await this.requireBillingAdmin(familyId, userId);
    const entitlements = (
      await this.db.query(
        'SELECT * FROM public.v_family_entitlements WHERE family_id = $1',
        [familyId],
      )
    ).rows[0];
    const subscription = (
      await this.db.query<SubscriptionRow>(
        'SELECT * FROM public.family_subscriptions WHERE family_id = $1',
        [familyId],
      )
    ).rows[0];
    const orders = (
      await this.db.query(
        `SELECT po.order_code, po.public_token, po.order_type, po.target_plan_code, po.addon_code,
                po.quantity, po.subtotal_vnd, po.proration_credit_vnd, po.total_vnd,
                po.provider, po.status, po.expires_at, po.paid_at, po.created_at
         FROM public.payment_orders po
         WHERE po.family_id = $1
         ORDER BY po.created_at DESC LIMIT 20`,
        [familyId],
      )
    ).rows;
    return { entitlements, subscription, orders };
  }

  async calculatePricing(familyId: string, dto: PreviewOrCreateOrderDto) {
    const sub = (
      await this.db.query<SubscriptionRow>(
        'SELECT * FROM public.family_subscriptions WHERE family_id = $1',
        [familyId],
      )
    ).rows[0];
    if (!sub) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy thông tin gói của gia đình.', {
        code: 'SUBSCRIPTION_NOT_FOUND',
      });
    }

    const currentPlan = (
      await this.db.query<PlanRow>(
        'SELECT * FROM public.plan_catalog WHERE code = $1',
        [sub.plan_code],
      )
    ).rows[0];

    const orderType = dto.order_type;
    if (!orderType) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Vui lòng chọn loại giao dịch gói cước.', {
        code: 'ORDER_TYPE_REQUIRED',
      });
    }

    const nowMs = Date.now();
    let remainingDays = 0;
    if (sub.current_period_end && sub.status === 'active') {
      remainingDays = Math.max(
        0,
        Math.floor((new Date(sub.current_period_end).getTime() - nowMs) / 86400000),
      );
    }

    if (orderType === 'addon_seat' || orderType === 'addon_storage') {
      if (sub.plan_code === 'FREE') {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Gói Gia Đình miễn phí chưa hỗ trợ mua thêm lẻ. Hãy nâng cấp lên Gói Gia Tộc hoặc Nhà Thờ Tổ.',
          { code: 'ADDON_REQUIRES_PAID_PLAN' },
        );
      }
      const addon = (
        await this.db.query<AddonRow>(
          'SELECT * FROM public.addon_catalog WHERE code = $1 AND is_active = true',
          [dto.addon_code ?? ''],
        )
      ).rows[0];
      if (!addon) {
        throwV2Error(HttpStatus.BAD_REQUEST, 'Gói bổ sung (Add-on) không hợp lệ.', {
          code: 'INVALID_ADDON',
        });
      }
      const qty = Math.max(1, Math.min(20, Math.floor(Number(dto.quantity ?? 1))));
      const basePrice = addon.yearly_price_vnd * qty;
      // Co-terming: nếu còn thời hạn dưới 365 ngày thì tính theo tỷ lệ ngày còn lại
      const ratio =
        sub.status === 'lifetime' || !sub.current_period_end
          ? 1
          : Math.max(0.1, Math.min(1, remainingDays / 365));
      const total = Math.max(MIN_PRORATED_CHARGE_VND, Math.round(basePrice * ratio));
      return {
        order_type: orderType,
        target_plan_code: null as string | null,
        addon_code: addon.code,
        target_name: `${addon.name} (x${qty})`,
        quantity: qty,
        subtotal_vnd: basePrice,
        proration_credit_vnd: Math.max(0, basePrice - total),
        total_vnd: total,
        note:
          sub.status === 'lifetime'
            ? 'Áp dụng cho gói Từ Đường Vĩnh Viễn.'
            : `Tính tỷ lệ đồng bộ theo ${remainingDays || 365} ngày còn lại của chu kỳ chính.`,
      };
    }

    const targetPlan = (
      await this.db.query<PlanRow>(
        'SELECT * FROM public.plan_catalog WHERE code = $1 AND is_active = true',
        [dto.target_plan_code ?? ''],
      )
    ).rows[0];
    if (!targetPlan || targetPlan.code === 'FREE') {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Gói cước mục tiêu không hợp lệ.', {
        code: 'INVALID_PLAN',
      });
    }

    if (orderType === 'upgrade' && targetPlan.sort_order <= currentPlan.sort_order && sub.status === 'active') {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        `Gia đình đang ở gói ${currentPlan.name}. Bạn chỉ có thể nâng cấp lên gói cao hơn hoặc gia hạn gói hiện tại.`,
        { code: 'INVALID_UPGRADE_DIRECTION' },
      );
    }

    const subtotal = targetPlan.price_vnd;
    let credit = 0;
    if (
      (orderType === 'upgrade' || orderType === 'lifetime') &&
      sub.status === 'active' &&
      currentPlan.price_vnd > 0 &&
      remainingDays > 0
    ) {
      credit = Math.floor((currentPlan.price_vnd * remainingDays) / 365);
    }
    const total = Math.max(MIN_PRORATED_CHARGE_VND, subtotal - credit);

    return {
      order_type: targetPlan.billing_cycle === 'lifetime' ? ('lifetime' as const) : orderType,
      target_plan_code: targetPlan.code,
      addon_code: null as string | null,
      target_name: targetPlan.name,
      quantity: 1,
      subtotal_vnd: subtotal,
      proration_credit_vnd: credit,
      total_vnd: total,
      note:
        credit > 0
          ? `Đã khấu trừ ${credit.toLocaleString('vi-VN')}đ cho ${remainingDays} ngày còn lại của ${currentPlan.name}.`
          : orderType === 'renewal'
            ? 'Gia hạn sớm sẽ cộng nối tiếp vào ngày hết hạn hiện tại, không mất ngày dư.'
            : 'Kích hoạt chu kỳ 1 năm mới ngay sau khi thanh toán.',
    };
  }

  async previewUpgrade(
    familyId: string,
    userId: string,
    dto: PreviewOrCreateOrderDto,
  ) {
    await this.requireBillingAdmin(familyId, userId);
    return this.calculatePricing(familyId, dto);
  }

  async createOrder(
    familyId: string,
    auth: V2AuthContext,
    dto: PreviewOrCreateOrderDto,
  ) {
    await this.requireBillingAdmin(familyId, auth.user.id);
    const idempotencyKey =
      dto.idempotency_key?.trim() && dto.idempotency_key.trim().length >= 8
        ? dto.idempotency_key.trim()
        : `hh-${randomBytes(12).toString('hex')}`;

    const existing = (
      await this.db.query<{
        order_code: number;
        public_token: string;
        order_type: string;
        target_plan_code: string | null;
        addon_code: string | null;
        quantity: number;
        subtotal_vnd: number;
        proration_credit_vnd: number;
        total_vnd: number;
        provider: string;
        status: string;
        qr_code: string | null;
        checkout_url: string | null;
        expires_at: string;
      }>('SELECT * FROM public.payment_orders WHERE idempotency_key = $1', [
        idempotencyKey,
      ])
    ).rows[0];

    if (existing) {
      return {
        ...existing,
        sandbox: existing.provider === 'mock',
        share_pay_path: `/pay/${existing.public_token}`,
      };
    }

    const pricing = await this.calculatePricing(familyId, dto);
    const family = (
      await this.db.query<{ name: string }>(
        'SELECT name FROM public.families WHERE id = $1',
        [familyId],
      )
    ).rows[0];

    const provider =
      process.env.PAYMENT_PROVIDER?.trim().toLowerCase() === 'payos'
        ? 'payos'
        : 'mock';
    const publicToken = randomBytes(24).toString('hex');

    try {
      const inserted = (
        await this.db.query<{
          id: string;
          order_code: number;
          public_token: string;
          expires_at: string;
        }>(
          `INSERT INTO public.payment_orders
             (public_token, idempotency_key, family_id, buyer_user_id, order_type, target_plan_code, addon_code, quantity, subtotal_vnd, proration_credit_vnd, total_vnd, provider, status, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, 'pending', now() + interval '30 minutes')
           RETURNING id, order_code, public_token, expires_at::text`,
          [
            publicToken,
            idempotencyKey,
            familyId,
            auth.user.id,
            pricing.order_type,
            pricing.target_plan_code,
            pricing.addon_code,
            pricing.quantity,
            pricing.subtotal_vnd,
            pricing.proration_credit_vnd,
            pricing.total_vnd,
            provider,
          ],
        )
      ).rows[0];

      const qrCode = buildSandboxQrSvg(
        Number(inserted.order_code),
        pricing.total_vnd,
        family?.name ?? 'Gia đình Hương Hỏa',
      );
      await this.db.query(
        'UPDATE public.payment_orders SET qr_code = $1 WHERE id = $2',
        [qrCode, inserted.id],
      );

      return {
        order_code: Number(inserted.order_code),
        public_token: inserted.public_token,
        order_type: pricing.order_type,
        target_plan_code: pricing.target_plan_code,
        addon_code: pricing.addon_code,
        target_name: pricing.target_name,
        quantity: pricing.quantity,
        subtotal_vnd: pricing.subtotal_vnd,
        proration_credit_vnd: pricing.proration_credit_vnd,
        total_vnd: pricing.total_vnd,
        provider,
        status: 'pending',
        qr_code: qrCode,
        checkout_url: null,
        expires_at: inserted.expires_at,
        sandbox: provider === 'mock',
        share_pay_path: `/pay/${inserted.public_token}`,
      };
    } catch (err) {
      mapPgErrorToV2(err, 'Không thể tạo đơn thanh toán.');
    }
  }

  async checkoutNewFamily(auth: V2AuthContext, dto: CheckoutNewFamilyDto) {
    const name = dto.name?.trim() ?? '';
    if (name.length < 2 || name.length > 120) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên gia đình / chi họ cần từ 2 đến 120 ký tự (ví dụ: Chi 2 Họ Nguyễn).',
        { code: 'INVALID_FAMILY_NAME', field: 'name' },
      );
    }

    const planCode = dto.target_plan_code?.trim().toUpperCase() ?? '';
    const plan = (
      await this.db.query<PlanRow>(
        'SELECT * FROM public.plan_catalog WHERE code = $1 AND is_active = true',
        [planCode],
      )
    ).rows[0];
    if (!plan || plan.price_vnd <= 0) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Vui lòng chọn gói dịch vụ trả phí hợp lệ để tiến hành thanh toán.',
        { code: 'INVALID_PLAN', field: 'target_plan_code' },
      );
    }

    const idempotencyKey =
      dto.idempotency_key?.trim() && dto.idempotency_key.trim().length >= 8
        ? dto.idempotency_key.trim()
        : `hh-newfam-${randomBytes(12).toString('hex')}`;

    const existing = (
      await this.db.query<{
        public_token: string;
      }>('SELECT public_token FROM public.payment_orders WHERE idempotency_key = $1', [
        idempotencyKey,
      ])
    ).rows[0];
    if (existing) {
      return this.getOrderByToken(existing.public_token);
    }

    const dialect =
      dto.region_dialect === 'north' ||
      dto.region_dialect === 'central' ||
      dto.region_dialect === 'south'
        ? dto.region_dialect
        : 'south';
    const familyId = randomUUID();
    const slug = slugifyNewFamily(name);
    const provider =
      process.env.PAYMENT_PROVIDER?.trim().toLowerCase() === 'payos'
        ? 'payos'
        : 'mock';
    const publicToken = randomBytes(24).toString('hex');
    const orderType: V2OrderType =
      plan.billing_cycle === 'lifetime' ? 'lifetime' : 'upgrade';

    try {
      // Đặt archived_at = now() cho đến khi đơn thanh toán thành công (không làm rác danh sách gia phả nếu bỏ dở)
      await this.db.query(
        `INSERT INTO public.families (id, slug, name, lineage_name, hometown, region_dialect, owner_user_id, archived_at)
         VALUES ($1, $2, $3, $4, $5, $6, $7, now())`,
        [
          familyId,
          slug,
          name,
          dto.lineage_name?.trim() || null,
          dto.hometown?.trim() || null,
          dialect,
          auth.user.id,
        ],
      );
      await this.db.query(
        `INSERT INTO public.family_subscriptions (family_id, plan_code, status)
         VALUES ($1, 'FREE', 'free')`,
        [familyId],
      );
      await this.db.query(
        `INSERT INTO public.family_memberships (family_id, user_id, role, status)
         VALUES ($1, $2, 'owner', 'active')`,
        [familyId, auth.user.id],
      );

      const inserted = (
        await this.db.query<{
          id: string;
          order_code: number;
          public_token: string;
          expires_at: string;
        }>(
          `INSERT INTO public.payment_orders
             (public_token, idempotency_key, family_id, buyer_user_id, order_type, target_plan_code, addon_code, quantity, subtotal_vnd, proration_credit_vnd, total_vnd, provider, status, expires_at)
           VALUES ($1, $2, $3, $4, $5, $6, NULL, 1, $7, 0, $7, $8, 'pending', now() + interval '30 minutes')
           RETURNING id, order_code, public_token, expires_at::text`,
          [
            publicToken,
            idempotencyKey,
            familyId,
            auth.user.id,
            orderType,
            plan.code,
            plan.price_vnd,
            provider,
          ],
        )
      ).rows[0];

      const qrCode = buildSandboxQrSvg(
        Number(inserted.order_code),
        plan.price_vnd,
        name,
      );
      await this.db.query(
        'UPDATE public.payment_orders SET qr_code = $1 WHERE id = $2',
        [qrCode, inserted.id],
      );

      return {
        order_code: Number(inserted.order_code),
        public_token: inserted.public_token,
        family_id: familyId,
        family_name: name,
        order_type: orderType,
        target_plan_code: plan.code,
        addon_code: null,
        target_name: plan.name,
        quantity: 1,
        subtotal_vnd: plan.price_vnd,
        proration_credit_vnd: 0,
        total_vnd: plan.price_vnd,
        provider,
        status: 'pending',
        qr_code: qrCode,
        checkout_url: null,
        expires_at: inserted.expires_at,
        sandbox: provider === 'mock',
        share_pay_path: `/pay/${inserted.public_token}`,
      };
    } catch (err) {
      mapPgErrorToV2(err, 'Không thể khởi tạo đơn thanh toán tạo gia phả mới.');
    }
  }

  async getOrderByToken(publicToken: string) {
    const order = (
      await this.db.query<{
        order_code: number;
        public_token: string;
        family_id: string;
        order_type: string;
        target_plan_code: string | null;
        addon_code: string | null;
        quantity: number;
        subtotal_vnd: number;
        proration_credit_vnd: number;
        total_vnd: number;
        provider: string;
        status: string;
        qr_code: string | null;
        checkout_url: string | null;
        expires_at: string;
        paid_at: string | null;
        family_name: string;
        family_hometown: string | null;
        buyer_name: string;
        buyer_email: string;
        plan_name: string | null;
        billing_cycle: string | null;
        seat_limit: number | null;
        addon_name: string | null;
      }>(
        `SELECT po.order_code, po.public_token, po.family_id, po.order_type, po.target_plan_code, po.addon_code,
                po.quantity, po.subtotal_vnd, po.proration_credit_vnd, po.total_vnd,
                po.provider, po.status, po.qr_code, po.checkout_url, po.expires_at::text, po.paid_at::text,
                f.name AS family_name, f.hometown AS family_hometown,
                up.full_name AS buyer_name, up.email AS buyer_email,
                pc.name AS plan_name, pc.billing_cycle, pc.seat_limit, ac.name AS addon_name
         FROM public.payment_orders po
         JOIN public.families f ON f.id = po.family_id
         JOIN public.user_profiles up ON up.id = po.buyer_user_id
         LEFT JOIN public.plan_catalog pc ON pc.code = po.target_plan_code
         LEFT JOIN public.addon_catalog ac ON ac.code = po.addon_code
         WHERE po.public_token = $1`,
        [publicToken],
      )
    ).rows[0];

    if (!order) {
      throwV2Error(
        HttpStatus.NOT_FOUND,
        'Không tìm thấy đơn thanh toán hoặc đường dẫn đã sai.',
        { code: 'ORDER_NOT_FOUND' },
      );
    }

    const [localPart, domainPart] = (order.buyer_email || '').split('@');
    const maskedEmail = localPart && domainPart
      ? `${localPart.slice(0, 2)}***@${domainPart}`
      : '';

    return {
      ...order,
      buyer_email: maskedEmail,
      order_code: Number(order.order_code),
      target_name: order.plan_name ?? order.addon_name ?? order.order_type,
      sandbox: order.provider === 'mock',
    };
  }

  async confirmSandboxOrder(publicToken: string) {
    if (process.env.NODE_ENV === 'production' && process.env.PAYMENT_PROVIDER === 'payos') {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Không thể giả lập thanh toán trên môi trường production.',
        { code: 'SANDBOX_DISABLED' },
      );
    }
    const order = (
      await this.db.query<{ order_code: number; total_vnd: number }>(
        'SELECT order_code, total_vnd FROM public.payment_orders WHERE public_token = $1',
        [publicToken],
      )
    ).rows[0];
    if (!order) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy đơn thanh toán.', {
        code: 'ORDER_NOT_FOUND',
      });
    }
    await this.db.query(
      'SELECT public.apply_paid_order($1, $2, $3)',
      [order.order_code, order.total_vnd, `SANDBOX-${Date.now()}`],
    );
    // Nếu là đơn tạo gia phả mới trả phí, mở khóa hiển thị gia phả ngay khi đã thanh toán
    await this.db.query(
      `UPDATE public.families
       SET archived_at = NULL, updated_at = now()
       WHERE id = (SELECT family_id FROM public.payment_orders WHERE order_code = $1)
         AND archived_at IS NOT NULL`,
      [order.order_code],
    );
    return this.getOrderByToken(publicToken);
  }

  async handlePayosWebhook(payload: {
    data?: { orderCode?: number; amount?: number; reference?: string; code?: string };
    signature?: string;
    code?: string;
  }) {
    const checksumKey = process.env.PAYOS_CHECKSUM_KEY?.trim() || '';
    const orderCode = Number(payload?.data?.orderCode);
    const amount = Number(payload?.data?.amount);
    const sig = String(payload?.signature ?? '');

    let signatureValid = false;
    if (checksumKey && payload?.data && sig) {
      const dataObj = payload.data as Record<string, unknown>;
      const sorted = Object.keys(dataObj)
        .sort()
        .map((k) => {
          const val = dataObj[k];
          const str =
            val === null || val === undefined
              ? ''
              : typeof val === 'object'
                ? JSON.stringify(val)
                : String(val as string | number | boolean);
          return `${k}=${str}`;
        })
        .join('&');
      const expected = createHmac('sha256', checksumKey).update(sorted).digest('hex');
      const a = Buffer.from(sig);
      const b = Buffer.from(expected);
      signatureValid = a.length === b.length && timingSafeEqual(a, b);
    }

    await this.db.query(
      `INSERT INTO public.payment_webhook_events (provider, order_code, signature_valid, payload, process_result)
       VALUES ('payos', $1, $2, $3, $4)`,
      [
        Number.isFinite(orderCode) ? orderCode : null,
        signatureValid,
        JSON.stringify(payload ?? {}),
        signatureValid ? 'verified' : 'invalid_signature',
      ],
    );

    if (!signatureValid) {
      throwV2Error(HttpStatus.UNAUTHORIZED, 'Chữ ký webhook PayOS không hợp lệ.', {
        code: 'INVALID_WEBHOOK_SIGNATURE',
      });
    }

    if (payload?.code === '00' && Number.isFinite(orderCode) && Number.isFinite(amount)) {
      await this.db.query('SELECT public.apply_paid_order($1, $2, $3)', [
        orderCode,
        amount,
        payload.data?.reference ?? null,
      ]);
      await this.db.query(
        `UPDATE public.families
         SET archived_at = NULL, updated_at = now()
         WHERE id = (SELECT family_id FROM public.payment_orders WHERE order_code = $1)
           AND archived_at IS NOT NULL`,
        [orderCode],
      );
    }
    return { ok: true };
  }
}
