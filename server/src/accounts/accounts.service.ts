import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { SupabaseService } from '../supabase/supabase.service.js';
import { emailExists, findUserByEmail, tempPassword } from './provisioning.js';
export interface InviteAccountDto {
  email: string;
  full_name: string;
  role?: 'Admin' | 'Member';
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
  /** Admin mời người thân: tạo tài khoản với mật khẩu tạm (hiện một lần cho Admin gửi), hoặc thêm tài khoản sẵn có (người đã ở gia đình khác). */
  async invite(token: string, familyId: string | undefined, body: InviteAccountDto) {
    if (
      typeof body.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
      typeof body.full_name !== 'string' ||
      !body.full_name.trim() ||
      body.full_name.trim().length > 120 ||
      !['Admin', 'Member'].includes(body.role ?? 'Member')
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
    const email = body.email.trim();
    let password: string | null = tempPassword();
    const { data, error } = await admin.createUser({
      email,
      password,
      email_confirm: true,
      user_metadata: { full_name: body.full_name.trim() },
      // Only the Auth admin can set these markers. They grant no family role.
      app_metadata: { hh_setup_family: family, hh_must_change_password: true },
    });
    let account: User | null = data.user;
    const created = Boolean(account && !error);
    if (!created) {
      if (!emailExists(error))
        throw new BadRequestException(
          error?.message ?? 'Không tạo được tài khoản.',
        );
      account = await findUserByEmail(admin, email);
      if (!account) throw new BadRequestException('Không tạo được tài khoản.');
      if (
        !account.last_sign_in_at &&
        account.app_metadata?.hh_setup_family === family
      ) {
        // Mời lại người do chính gia đình này tạo mà chưa từng đăng nhập: cấp mật khẩu tạm mới.
        const reset = await admin.updateUserById(account.id, {
          password,
          app_metadata: { ...account.app_metadata, hh_must_change_password: true },
        });
        if (reset.error)
          throw new ServiceUnavailableException(
            'Chưa cấp lại được mật khẩu tạm. Vui lòng thử lại.',
          );
      } else {
        // Người đã có tài khoản (ví dụ Admin bên nội): giữ nguyên mật khẩu của họ.
        password = null;
      }
    }
    const { error: grantError } = await client.rpc('add_family_account', {
      p_user_id: account!.id,
      p_role: body.role ?? 'Member',
    });
    if (grantError) {
      // Không để lại tài khoản mồ côi khi hết chỗ trong gói hoặc mất quyền giữa chừng.
      if (created) await admin.deleteUser(account!.id);
      this.fail(grantError);
    }
    return { ok: true, created, temp_password: password };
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
