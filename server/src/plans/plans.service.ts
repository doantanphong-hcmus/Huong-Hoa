import {
  BadRequestException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { SupabaseService } from '../supabase/supabase.service.js';
import {
  emailExists,
  findUserByEmail,
  tempPassword,
} from '../accounts/provisioning.js';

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
}

@Injectable()
export class PlansService {
  constructor(private readonly supabase: SupabaseService) {}

  list() {
    return PLANS;
  }

  // shortcut: thanh toán mô phỏng, chưa có cổng thanh toán, giới hạn tần suất hay xác minh email; nối VNPay/MoMo và xác minh email trước khi bán thật.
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
    )
      throw new BadRequestException(
        'Chọn gói và nhập đúng tên gia đình, họ tên, email.',
      );
    const admin = this.supabase.createAdminClient();
    const email = body.email.trim();
    const temp = tempPassword();
    const { data, error } = await admin.auth.admin.createUser({
      email,
      password: temp,
      email_confirm: true,
      user_metadata: { full_name: body.full_name.trim() },
      app_metadata: { hh_must_change_password: true },
    });
    let user: User | null = data.user;
    const created = Boolean(user && !error);
    if (!created) {
      if (!emailExists(error))
        throw new BadRequestException(
          error?.message ?? 'Chưa tạo được tài khoản.',
        );
      // Đã có tài khoản (ví dụ đang là thành viên bên nội): mua thêm gia đình, giữ mật khẩu cũ.
      user = await findUserByEmail(admin.auth.admin, email);
      if (!user) throw new BadRequestException('Chưa tạo được tài khoản.');
    }
    const { data: familyId, error: provisionError } = await admin.rpc(
      'provision_family',
      {
        p_user_id: user!.id,
        p_name: body.family_name.trim(),
        p_plan: plan.id,
        p_member_limit: plan.member_limit,
      },
    );
    if (provisionError || !familyId) {
      if (created) await admin.auth.admin.deleteUser(user!.id);
      throw new ServiceUnavailableException(
        'Chưa tạo được gia đình. Bạn chưa bị trừ tiền, vui lòng thử lại.',
      );
    }
    return {
      family_id: familyId as string,
      family_name: body.family_name.trim(),
      plan: plan.id,
      amount: plan.price,
      email,
      temp_password: created ? temp : null,
    };
  }
}
