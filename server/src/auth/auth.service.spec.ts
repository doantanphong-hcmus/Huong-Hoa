import { UnauthorizedException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { AuthService } from './auth.service.js';

describe('AuthService', () => {
  it('maps session on successful login', async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: {
        session: {
          access_token: 'access-1',
          refresh_token: 'refresh-1',
          expires_at: 123456,
          user: {
            id: 'u1',
            email: 'test@example.com',
            user_metadata: { full_name: 'Tấn Phong' },
          },
        },
      },
      error: null,
    });

    const supabaseService = {
      createAnonClient: () => ({ auth: { signInWithPassword } }),
    } as unknown as SupabaseService;

    const service = new AuthService(supabaseService);
    const result = await service.login({
      email: 'test@example.com',
      password: 'secret',
    });

    expect(result.session).toEqual({
      access_token: 'access-1',
      refresh_token: 'refresh-1',
      expires_at: 123456,
      user: {
        id: 'u1',
        email: 'test@example.com',
        full_name: 'Tấn Phong',
      },
    });
  });

  it('throws UnauthorizedException when login fails', async () => {
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: { session: null },
      error: { message: 'Invalid login credentials' },
    });

    const supabaseService = {
      createAnonClient: () => ({ auth: { signInWithPassword } }),
    } as unknown as SupabaseService;

    const service = new AuthService(supabaseService);

    await expect(
      service.login({ email: 'bad@example.com', password: 'wrong' }),
    ).rejects.toBeInstanceOf(UnauthorizedException);
  });
});

