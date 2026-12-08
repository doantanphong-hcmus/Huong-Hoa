import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
  UnauthorizedException,
} from '@nestjs/common';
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
  it('exchanges an invite once and retries a rejected password using the activation session', async () => {
    const session = {
      access_token: 'invite-access',
      refresh_token: 'invite-refresh',
      user: { id: 'member', email: 'member@example.com', user_metadata: {} },
    };
    const auth = {
      verifyOtp: vi.fn().mockResolvedValue({ data: { session }, error: null }),
      setSession: vi.fn().mockResolvedValue({ data: { session }, error: null }),
      updateUser: vi
        .fn()
        .mockResolvedValueOnce({ error: { message: 'Weak password' } })
        .mockResolvedValue({ error: null }),
      getSession: vi
        .fn()
        .mockResolvedValue({
          data: {
            session: {
              ...session,
              user: {
                ...session.user,
                user_metadata: { full_name: 'Updated member' },
              },
            },
          },
          error: null,
        }),
    };
    const rpc = vi.fn().mockResolvedValue({
      data: { role: 'Member', family_owner_id: 'admin' },
      error: null,
    });
    const service = new AuthService({
      createAnonClient: () => ({ auth }),
      createUserClient: () => ({ rpc }),
    } as unknown as SupabaseService);
    const invitation = await service.openInvitation({
      token_hash: 'invite-hash',
    });
    expect(auth.verifyOtp).toHaveBeenCalledWith({
      token_hash: 'invite-hash',
      type: 'invite',
    });
    const dto = {
      access_token: invitation.session.access_token,
      refresh_token: invitation.session.refresh_token,
      password: 'invited-password',
    };
    await expect(service.activate(dto)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    const result = await service.activate(dto);
    expect(auth.verifyOtp).toHaveBeenCalledTimes(1);
    expect(auth.setSession).toHaveBeenCalledTimes(2);
    expect(result.session.user.role).toBe('Member');
    expect(result.session.user.full_name).toBe('Updated member');
    auth.updateUser.mockClear();
    rpc.mockResolvedValue({
      data: null,
      error: { code: '42501', message: 'Tài khoản đã bị khóa.' },
    });
    await expect(service.activate(dto)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(auth.updateUser).not.toHaveBeenCalled();
  });

  it.each([null, { status: 404 }])(
    'revokes the database and the caller Auth session, tolerating an already-closed session (%j)',
    async (authError) => {
      const rpc = vi.fn().mockResolvedValue({ error: null });
      const signOut = vi.fn().mockResolvedValue({ error: authError });
      const service = new AuthService({
        createUserClient: () => ({ rpc, auth: { admin: { signOut } } }),
      } as unknown as SupabaseService);
      await expect(service.logout('caller-jwt')).resolves.toEqual({ ok: true });
      expect(rpc).toHaveBeenCalledWith('revoke_family_session');
      expect(signOut).toHaveBeenCalledWith('caller-jwt', 'local');
    },
  );

  it.each(['database', 'auth'])(
    'reports partial logout failure but attempts both revocations (%s)',
    async (failure) => {
      const rpc = vi
        .fn()
        .mockResolvedValue({
          error: failure === 'database' ? { message: 'offline' } : null,
        });
      const signOut = vi
        .fn()
        .mockResolvedValue({
          error: failure === 'auth' ? { status: 503 } : null,
        });
      const service = new AuthService({
        createUserClient: () => ({ rpc, auth: { admin: { signOut } } }),
      } as unknown as SupabaseService);
      await expect(service.logout('caller-jwt')).rejects.toBeInstanceOf(
        ServiceUnavailableException,
      );
      expect(rpc).toHaveBeenCalledTimes(1);
      expect(signOut).toHaveBeenCalledTimes(1);
    },
  );

  it('does not report a temporary database failure as revoked access', async () => {
    const service = new AuthService({
      createAnonClient: () => ({
        auth: {
          getUser: async () => ({ data: { user: { id: 'u' } }, error: null }),
        },
      }),
      createUserClient: () => ({
        rpc: async () => ({ error: { code: 'PGRST000', message: 'Offline' } }),
      }),
    } as unknown as SupabaseService);
    await expect(service.getSessionUser('jwt')).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
  });
});
