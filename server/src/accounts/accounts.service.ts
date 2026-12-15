import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
import { SupabaseService } from '../supabase/supabase.service.js';
import {
  provisionAuthUser,
  type AuthInviteMode,
} from './provisioning.js';
export interface InviteAccountDto {
  email: string;
  full_name: string;
  role?: 'Admin' | 'Member';
  invite_mode?: AuthInviteMode;
}
export interface ChangeAccountDto {
  role?: 'Admin' | 'Member';
  is_locked?: boolean;
}
@Injectable()
export class AccountsService {
  constructor(private readonly supabase: SupabaseService) {}
  private fail(error: { code?: string; message: string }): never {
    if (error.code === '42501') throw new ForbiddenException(error.message);
    if (error.code === 'P0001' || error.code === '23505')
      throw new ConflictException(error.message);
    throw new BadRequestException(error.message);
  }
  async list(token: string, familyId?: string) {
    const { data, error } = await this.supabase
      .createUserClient(token, familyId)
      .rpc('list_family_accounts');
    if (error) this.fail(error);
    return data ?? [];
  }
  /** Admin mời người thân: gửi email kích hoạt (`inviteUserByEmail`) hoặc cấp mật khẩu tạm dùng 1 lần, hoặc gắn tài khoản sẵn có. */
  async invite(token: string, familyId: string | undefined, body: InviteAccountDto) {
    if (
      typeof body.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
      typeof body.full_name !== 'string' ||
      !body.full_name.trim() ||
      body.full_name.trim().length > 120 ||
      !['Admin', 'Member'].includes(body.role ?? 'Member') ||
      (body.invite_mode !== undefined &&
        !['email', 'temp_password'].includes(body.invite_mode))
    )
      throw new BadRequestException('Nhập đúng họ tên, email và vai trò.');
    const client = this.supabase.createUserClient(token, familyId);
    // Re-check in SQL before using the elevated Auth client.
    const { data: access, error: accessError } =
      await client.rpc('get_family_access');
    if (accessError) this.fail(accessError);
    if (access?.role !== 'Admin')
      throw new ForbiddenException('Chỉ Admin được thêm tài khoản.');
    const family = access.family_owner_id as string;
    const admin = this.supabase.createAdminClient().auth.admin;
    const provisioned = await provisionAuthUser({
      admin,
      email: body.email,
      fullName: body.full_name,
      mode: body.invite_mode,
      setupFamilyId: family,
    });
    const { error: grantError } = await client.rpc('add_family_account', {
      p_user_id: provisioned.user.id,
      p_role: body.role ?? 'Member',
    });
    if (grantError) {
      // Không để lại tài khoản mồ côi khi hết chỗ trong gói hoặc mất quyền giữa chừng.
      if (provisioned.created) await admin.deleteUser(provisioned.user.id);
      this.fail(grantError);
    }
    return {
      ok: true,
      created: provisioned.created,
      temp_password: provisioned.tempPassword,
      ...(provisioned.inviteEmailSent ? { invite_sent: true } : {}),
    };
  }
  async change(
    token: string,
    familyId: string | undefined,
    id: string,
    body: ChangeAccountDto,
  ) {
    if (
      !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
        id,
      ) ||
      (body.role === undefined && body.is_locked === undefined) ||
      (body.role !== undefined && !['Admin', 'Member'].includes(body.role)) ||
      (body.is_locked !== undefined && typeof body.is_locked !== 'boolean')
    )
      throw new BadRequestException('Thay đổi tài khoản không hợp lệ.');
    const { error } = await this.supabase
      .createUserClient(token, familyId)
      .rpc('change_family_account', {
        p_user_id: id,
        p_role: body.role ?? null,
        p_locked: body.is_locked ?? null,
      });
    if (error) this.fail(error);
    return { ok: true };
  }
}
