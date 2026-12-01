import {
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import type { Session, User } from '@supabase/supabase-js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type {
  AuthSessionResponse,
  AuthUser,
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
    };
  }

  private mapSession(session: Session): AuthSessionResponse {
    return {
      access_token: session.access_token,
      refresh_token: session.refresh_token,
      expires_at: session.expires_at ?? null,
      user: this.mapUser(session.user),
    };
  }

  async register(dto: RegisterDto): Promise<{
    session: AuthSessionResponse | null;
    user: AuthUser | null;
  }> {
    if (!dto.email?.trim() || !dto.password) {
      throw new BadRequestException('Email và mật khẩu là bắt buộc.');
    }

    const client = this.supabaseService.createAnonClient();
    const { data, error } = await client.auth.signUp({
      email: dto.email.trim(),
      password: dto.password,
      options: {
        data: {
          full_name: dto.name?.trim() ?? '',
        },
      },
    });

    if (error) {
      throw new BadRequestException(error.message);
    }

    return {
      session: data.session ? this.mapSession(data.session) : null,
      user: data.user ? this.mapUser(data.user) : null,
    };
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
      throw new UnauthorizedException(
        error?.message ?? 'Đăng nhập thất bại.',
      );
    }

    return { session: this.mapSession(data.session) };
  }

  async refresh(refreshToken: string): Promise<{ session: AuthSessionResponse }> {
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

    return { session: this.mapSession(data.session) };
  }

  async getSessionUser(accessToken: string): Promise<{ user: AuthUser }> {
    const client = this.supabaseService.createAnonClient();
    const { data, error } = await client.auth.getUser(accessToken);

    if (error || !data.user) {
      throw new UnauthorizedException(
        error?.message ?? 'Phiên đăng nhập không hợp lệ.',
      );
    }

    return { user: this.mapUser(data.user) };
  }

  async logout(accessToken: string): Promise<{ ok: boolean }> {
    const client = this.supabaseService.createUserClient(accessToken);
    const { error } = await client.auth.signOut();
    if (error) {
      throw new BadRequestException(error.message);
    }
    return { ok: true };
  }
}

