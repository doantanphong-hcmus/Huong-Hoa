import { ForbiddenException, UnauthorizedException } from '@nestjs/common';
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
      createUserClient: () => ({
        rpc: async () => ({
          data: { role: 'Admin', family_owner_id: 'u1' },
          error: null,
        }),
      }),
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
        role: 'Admin',
        family_owner_id: 'u1',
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
  it('activates an invitation only after checking family access', async () => {
    const session = {
      access_token: 'invite-access',
      refresh_token: 'invite-refresh',
      user: { id: 'member', email: 'member@example.com', user_metadata: {} },
    };
    const auth = {
      verifyOtp: vi.fn().mockResolvedValue({ data: { session }, error: null }),
      updateUser: vi.fn().mockResolvedValue({ error: null }),
    };
    const rpc = vi
      .fn()
      .mockResolvedValue({
        data: { role: 'Member', family_owner_id: 'admin' },
        error: null,
      });
    const service = new AuthService({
      createAnonClient: () => ({ auth }),
      createUserClient: () => ({ rpc }),
    } as unknown as SupabaseService);
    const result = await service.activate({
      token_hash: 'invite-hash',
      password: 'invited-password',
    });
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'invite-hash',
      type: 'invite',
    });
    expect(auth.updateUser).toHaveBeenCalledWith({
      password: 'invited-password',
    });
    expect(result.session.user.role).toBe('Member');
    auth.updateUser.mockClear();
    rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Tài khoản đã bị khóa.' },
    });
    await expect(
      service.activate({
        token_hash: 'invite-hash',
        password: 'invited-password',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(auth.updateUser).not.toHaveBeenCalled();
  });
});
