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
  ActivateDto,
  LoginDto,
  RegisterDto,
} from './auth.dto.js';

@Injectable()
export class AuthService {
  constructor(private readonly supabaseService: SupabaseService) {}

  private mapUser(user: User): Omit<AuthUser, 'role' | 'family_owner_id'> {
    const fullName =
      typeof user.user_metadata?.full_name === 'string'
        ? user.user_metadata.full_name
        : null;
    return {
      id: user.id,
      email: user.email ?? null,
      full_name: fullName,
    };
  }

  private async access(
    token: string,
  ): Promise<Pick<AuthUser, 'role' | 'family_owner_id'>> {
    const { data, error } = await this.supabaseService
      .createUserClient(token)
      .rpc('get_family_access');
    if (error?.code === 'PGRST202')
      throw new ServiceUnavailableException(
        'Cần cập nhật migration S2-02 cho cơ sở dữ liệu.',
      );
    if (error || !data)
      throw new ForbiddenException({
        message: error?.message ?? 'Tài khoản chưa được cấp quyền gia đình.',
        code: 'ACCESS_REVOKED',
      });
    return data as Pick<AuthUser, 'role' | 'family_owner_id'>;
  }

  private async mapSession(session: Session): Promise<AuthSessionResponse> {
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at ?? null,
      user: {
        ...this.mapUser(session.user),
        ...(await this.access(session.access_token)),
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

    return { session: await this.mapSession(data.session) };
  }

  async getSessionUser(accessToken: string): Promise<{ user: AuthUser }> {
    const client = this.supabaseService.createAnonClient();
    const { data, error } = await client.auth.getUser(accessToken);

    if (error || !data.user) {
      throw new UnauthorizedException(
        error?.message ?? 'Phiên đăng nhập không hợp lệ.',
      );
    }

    return {
      user: { ...this.mapUser(data.user), ...(await this.access(accessToken)) },
    };
  }

  async activate(dto: ActivateDto): Promise<{ session: AuthSessionResponse }> {
    if (
      typeof dto.password !== 'string' ||
      dto.password.length < 8 ||
      dto.password.length > 128
    )
      throw new BadRequestException('Mật khẩu cần từ 8 đến 128 ký tự.');
    const client = this.supabaseService.createAnonClient();
    const result = dto.token_hash
      ? await client.auth.verifyOtp({
          token_hash: dto.token_hash,
          type: 'invite',
        })
      : await client.auth.setSession({
          access_token: dto.access_token ?? '',
          refresh_token: dto.refresh_token ?? '',
        });
    if (result.error || !result.data.session)
      throw new UnauthorizedException(
        'Lời mời hết hạn hoặc không hợp lệ. Vui lòng liên hệ Admin.',
      );
    await this.access(result.data.session.access_token);
    const { error } = await client.auth.updateUser({ password: dto.password });
    if (error) throw new BadRequestException(error.message);
    return { session: await this.mapSession(result.data.session) };
  }

  async logout(accessToken: string): Promise<{ ok: boolean }> {
    const client = this.supabaseService.createUserClient(accessToken);
    const { error } = await client.rpc('revoke_family_session');
    if (error) throw new BadRequestException(error.message);
    return { ok: true };
  }
}
