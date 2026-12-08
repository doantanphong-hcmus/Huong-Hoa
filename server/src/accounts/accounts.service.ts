import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
  ServiceUnavailableException,
} from '@nestjs/common';
import type { User } from '@supabase/supabase-js';
import { SupabaseService } from '../supabase/supabase.service.js';
export interface InviteAccountDto {
  email: string;
  full_name: string;
  role?: 'Admin' | 'Member';
  password?: string;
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
  async list(token: string) {
    const { data, error } = await this.supabase
      .createUserClient(token)
      .rpc('list_family_accounts');
    if (error) this.fail(error);
    return data ?? [];
  }
  async invite(token: string, body: InviteAccountDto) {
    if (
      typeof body.email !== 'string' ||
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(body.email.trim()) ||
      typeof body.full_name !== 'string' ||
      !body.full_name.trim() ||
      body.full_name.trim().length > 120 ||
      !['Admin', 'Member'].includes(body.role ?? 'Member') ||
      (body.password !== undefined &&
        (typeof body.password !== 'string' ||
          body.password.length < 8 ||
          body.password.length > 128))
    )
      throw new BadRequestException(
        'Nhập đúng họ tên, email, vai trò và mật khẩu tối thiểu 8 ký tự nếu có.',
      );
    const client = this.supabase.createUserClient(token);
    // Re-check in SQL before using the elevated Auth client.
    const { data: access, error: accessError } =
      await client.rpc('get_family_access');
    if (accessError) this.fail(accessError);
    if (access?.role !== 'Admin')
      throw new ForbiddenException('Chỉ Admin được thêm tài khoản.');
    const admin = this.supabase.createAdminClient().auth.admin;
    const { data, error } = await admin.createUser({
      email: body.email.trim(),
      password: body.password,
      email_confirm: Boolean(body.password),
      user_metadata: { full_name: body.full_name.trim() },
      // Only the Auth admin can set this recovery marker. It grants no family role.
      app_metadata: {
        hh_setup_family: access.family_owner_id,
        hh_setup_mode: body.password ? 'password' : 'invite',
      },
    });
    let account: User | null = data.user;
    const recovered = Boolean(error || !account);
    if (recovered) {
      // Retry only accounts created by this app for this family; never reset a password.
      account = null;
      if (
        error?.code === 'email_exists' ||
        error?.code === 'user_already_exists'
      ) {
        for (let page = 1; ; page++) {
          const result = await admin.listUsers({ page, perPage: 100 });
          if (result.error)
            throw new ServiceUnavailableException(
              'Chưa kiểm tra được tài khoản đã tạo. Vui lòng thử lại.',
            );
          account =
            result.data.users.find(
              (user) =>
                user.email?.toLowerCase() === body.email.trim().toLowerCase() &&
                user.app_metadata.hh_setup_family === access.family_owner_id,
            ) ?? null;
          if (account || result.data.users.length < 100) break;
        }
      }
      if (!account)
        throw new BadRequestException(
          'Không tạo được tài khoản. Email có thể đã được sử dụng hoặc mật khẩu không đạt yêu cầu.',
        );
    }
    if (!account) throw new BadRequestException('Không tạo được tài khoản.');
    const { error: grantError } = await client.rpc('add_family_account', {
      p_user_id: account.id,
      p_role: body.role ?? 'Member',
    });
    if (grantError)
      throw new ServiceUnavailableException({
        code: 'ACCOUNT_SETUP_PENDING',
        message:
          'Tài khoản đã tạo nhưng chưa hoàn tất cấp quyền gia đình. Giữ nguyên thông tin và thử lại; hệ thống sẽ tiếp tục tài khoản này.',
      });
    const invited =
      account.app_metadata.hh_setup_mode === 'invite' &&
      !account.email_confirmed_at;
    if (invited) {
      // Grant membership before sending a link that may be opened immediately.
      const invitation = await admin.inviteUserByEmail(body.email.trim(), {
        redirectTo:
          process.env.APP_URL?.trim() ||
          process.env.CLIENT_ORIGIN?.split(',')[0]?.trim() ||
          'http://localhost:5173',
      });
      if (invitation.error)
        throw new ServiceUnavailableException({
          code: 'INVITATION_PENDING',
          message:
            'Tài khoản đã được cấp quyền nhưng chưa xác nhận gửi được lời mời. Giữ nguyên thông tin và thử lại để gửi lại lời mời.',
        });
    }
    return { ok: true, invited, recovered };
  }
  async change(token: string, id: string, body: ChangeAccountDto) {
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
      .createUserClient(token)
      .rpc('change_family_account', {
        p_user_id: id,
        p_role: body.role ?? null,
        p_locked: body.is_locked ?? null,
      });
    if (error) this.fail(error);
    return { ok: true };
  }
}
