import {
  BadRequestException,
  Injectable,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
import type { Session, User } from '@supabase/supabase-js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type {
  AuthSessionResponse,
  AuthUser,
  ChangePasswordDto,
  FamilyAccess,
  LoginDto,
  RegisterDto,
} from './auth.dto.js';

@Injectable()
export class AuthService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private mapUser(user: User): AuthUser {
    const fullName =
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : null;
    return {
      id: user.id,
      email: user.email ?? null,
      full_name: fullName,
      must_change_password: user.app_metadata?.hh_must_change_password === true,
    };
  }

  private async user(accessToken: string): Promise<User> {
    const { data, error } = await this.supabaseService
      .createAnonClient()
      .auth.getUser(accessToken);
    if (error || !data.user)
      throw new UnauthorizedException(
        error?.message ?? 'Phiên đăng nhập không hợp lệ.',
      );
    return data.user;
  }

  private async access(
    token: string,
    familyId?: string,
  ): Promise<FamilyAccess> {
    const { data, error } = await this.supabaseService
      .createUserClient(token, familyId)
      .rpc('get_family_access');
    if (error?.code === 'PGRST202')
      throw new ServiceUnavailableException(
        'Cần cập nhật migration S2-02 cho cơ sở dữ liệu.',
      );
    if (error && error.code !== '42501')
      throw new ServiceUnavailableException(
        'Chưa kiểm tra được quyền gia đình. Vui lòng thử lại.',
      );
    if (error || !data)
      throw new ForbiddenException({
        message: error?.message ?? 'Tài khoản chưa được cấp quyền gia đình.',
        code: 'ACCESS_REVOKED',
      });
    return data as FamilyAccess;
  }

  /** Đăng nhập chưa có gia đình (người dùng chọn sau); refresh giữ gia đình đang chọn nếu có. */
  private async mapSession(
    session: Session,
    familyId?: string,
  ): Promise<AuthSessionResponse> {
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at ?? null,
      user: {
        ...this.mapUser(session.user),
        ...(familyId ? await this.access(session.access_token, familyId) : {}),
      },
    };
  }

  async register(
    _dto: RegisterDto,
  ): Promise<{ session: AuthSessionResponse | null; user: AuthUser | null }> {
    throw new ForbiddenException(
      'Tài khoản do Admin gia đình cấp. Vui lòng liên hệ Admin để được mời.',
    );
  }

  async login(dto: LoginDto): Promise<{ session: AuthSessionResponse }> {
    if (!dto.email?.trim() || !dto.password) {
      throw new BadRequestException('Email và mật khẩu là bắt buộc.');
    }

    const client = this.supabaseService.createAnonClient();
    const { data, error } = await client.auth.signInWithPassword({
      email: dto.email.trim(),
      password: dto.password,
    });

    if (error || !data.session) {
      throw new UnauthorizedException(error?.message ?? 'Đăng nhập thất bại.');
    }

    return { session: await this.mapSession(data.session) };
  }

  async refresh(
    refreshToken: string,
    familyId?: string,
  ): Promise<{ session: AuthSessionResponse }> {
    if (!refreshToken?.trim()) {
      throw new BadRequestException('Thiếu refresh_token.');
    }

    const client = this.supabaseService.createAnonClient();
    const { data, error } = await client.auth.refreshSession({
      refresh_token: refreshToken.trim(),
    });

    if (error || !data.session) {
      throw new UnauthorizedException(
        error?.message ?? 'Phiên đăng nhập đã hết hạn.',
      );
    }

    return { session: await this.mapSession(data.session, familyId) };
  }

  async getSessionUser(
    accessToken: string,
    familyId?: string,
  ): Promise<{ user: AuthUser }> {
    const user = await this.user(accessToken);
    return {
      user: {
        ...this.mapUser(user),
        ...(await this.access(accessToken, familyId)),
      },
    };
  }

  /** Màn hình chọn gia phả: mọi gia đình của người đăng nhập, kể cả gia đình đã khóa (hiện mờ). */
  async families(accessToken: string) {
    const user = await this.user(accessToken);
    if (user.app_metadata?.hh_must_change_password === true)
      throw new ForbiddenException({
        message: 'Vui lòng đặt mật khẩu mới trước khi tiếp tục.',
        code: 'PASSWORD_CHANGE_REQUIRED',
      });
    const { data, error } = await this.supabaseService
      .createUserClient(accessToken)
      .rpc('list_my_families');
    if (error?.code === 'PGRST202')
      throw new ServiceUnavailableException(
        'Cần chạy migration 202612120001_plan_multi_family.sql cho cơ sở dữ liệu.',
      );
    if (error)
      throw new ServiceUnavailableException(
        'Chưa tải được danh sách gia đình. Vui lòng thử lại.',
      );
    return data ?? [];
  }

  /** Lần đầu đăng nhập bằng mật khẩu tạm: đổi mật khẩu và gỡ cờ bắt buộc (chỉ Auth admin sửa được app_metadata). */
  async changePassword(
    accessToken: string,
    dto: ChangePasswordDto,
  ): Promise<{ session: AuthSessionResponse }> {
    if (
      typeof dto?.password !== 'string' ||
      dto.password.length < 8 ||
      dto.password.length > 128
    )
      throw new BadRequestException('Mật khẩu cần từ 8 đến 128 ký tự.');
    const user = await this.user(accessToken);
    const { data, error } = await this.supabaseService
      .createAdminClient()
      .auth.admin.updateUserById(user.id, {
        password: dto.password,
        app_metadata: { ...user.app_metadata, hh_must_change_password: false },
      });
    if (error || !data.user)
      throw new BadRequestException(
        error?.message ?? 'Chưa đổi được mật khẩu. Vui lòng thử lại.',
      );
    // Supabase thu hồi mọi phiên (kể cả phiên hiện tại) khi admin đổi mật khẩu, nên đăng nhập lại để trả phiên mới.
    const { data: signIn, error: signInError } = await this.supabaseService
      .createAnonClient()
      .auth.signInWithPassword({
        email: data.user.email ?? '',
        password: dto.password,
      });
    if (signInError || !signIn.session)
      throw new ServiceUnavailableException(
        'Đã đổi mật khẩu. Vui lòng đăng xuất rồi đăng nhập lại bằng mật khẩu mới.',
      );
    return { session: await this.mapSession(signIn.session) };
  }

  async logout(accessToken: string): Promise<{ ok: boolean }> {
    const client = this.supabaseService.createUserClient(accessToken);
    // The Auth client is stateless: pass the caller's JWT explicitly.
    const [database, auth] = await Promise.all([
      client.rpc('revoke_family_session'),
      client.auth.admin.signOut(accessToken, 'local'),
    ]);
    if (
      database.error ||
      (auth.error && ![401, 403, 404].includes(auth.error.status ?? 0))
    ) {
      throw new ServiceUnavailableException(
        'Chưa thu hồi được đầy đủ phiên đăng nhập. Vui lòng thử lại.',
      );
    }
    return { ok: true };
  }
}
