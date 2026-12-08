import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  Injectable,
} from '@nestjs/common';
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
    const { error: accessError } = await client.rpc('list_family_accounts');
    if (accessError) this.fail(accessError);
    const admin = this.supabase.createAdminClient().auth.admin;
    const { data, error } = body.password
      ? await admin.createUser({
          email: body.email.trim(),
          password: body.password,
          email_confirm: true,
          user_metadata: { full_name: body.full_name.trim() },
        })
      : await admin.inviteUserByEmail(body.email.trim(), {
          data: { full_name: body.full_name.trim() },
          redirectTo:
            process.env.APP_URL?.trim() ||
            process.env.CLIENT_ORIGIN?.split(',')[0]?.trim() ||
            'http://localhost:5173',
        });
    if (error || !data.user)
      throw new BadRequestException(
        'Không gửi được lời mời. Kiểm tra email đã được sử dụng hoặc cấu hình gửi thư Supabase.',
      );
    const { error: grantError } = await client.rpc('add_family_account', {
      p_user_id: data.user.id,
      p_role: body.role ?? 'Member',
    });
    if (grantError) this.fail(grantError);
    return { ok: true, invited: !body.password };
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
