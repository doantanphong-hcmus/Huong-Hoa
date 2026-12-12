import {
  BadRequestException,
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
        must_change_password: false,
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

  it('lets a user sign in before choosing a family and reports a pending password change', async () => {
    const rpc = vi.fn();
    const service = new AuthService({
      createAnonClient: () => ({
        auth: {
          signInWithPassword: async () => ({
            data: {
              session: {
                access_token: 'a',
                refresh_token: 'r',
                expires_at: 1,
                user: {
                  id: 'u',
                  email: 'e@x.vn',
                  user_metadata: {},
                  app_metadata: { hh_must_change_password: true },
                },
              },
            },
            error: null,
          }),
        },
      }),
      createUserClient: () => ({ rpc }),
    } as unknown as SupabaseService);
    const { session } = await service.login({ email: 'e@x.vn', password: 'p' });
    expect(session.user).toEqual({
      id: 'u',
      email: 'e@x.vn',
      full_name: null,
      must_change_password: true,
    });
    expect(rpc).not.toHaveBeenCalled();
  });

  it('changes the first password and clears only the must-change flag', async () => {
    const updateUserById = vi.fn().mockResolvedValue({
      data: { user: { id: 'u', email: 'e@x.vn', app_metadata: {} } },
      error: null,
    });
    const signInWithPassword = vi.fn().mockResolvedValue({
      data: {
        session: {
          access_token: 'new-a',
          refresh_token: 'new-r',
          expires_at: 1,
          user: { id: 'u', email: 'e@x.vn', app_metadata: {} },
        },
      },
      error: null,
    });
    const service = new AuthService({
      createAnonClient: () => ({
        auth: {
          signInWithPassword,
          getUser: async () => ({
            data: {
              user: {
                id: 'u',
                app_metadata: { provider: 'email', hh_must_change_password: true },
              },
            },
            error: null,
          }),
        },
      }),
      createAdminClient: () => ({ auth: { admin: { updateUserById } } }),
    } as unknown as SupabaseService);
    await expect(
      service.changePassword('jwt', { password: 'short' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    const { session } = await service.changePassword('jwt', {
      password: 'mat-khau-moi',
    });
    expect(updateUserById).toHaveBeenCalledWith('u', {
      password: 'mat-khau-moi',
      app_metadata: { provider: 'email', hh_must_change_password: false },
    });
    // Phiên cũ bị Supabase thu hồi khi đổi mật khẩu: phải trả phiên mới.
    expect(signInWithPassword).toHaveBeenCalledWith({
      email: 'e@x.vn',
      password: 'mat-khau-moi',
    });
    expect(session).toMatchObject({
      access_token: 'new-a',
      refresh_token: 'new-r',
      user: { must_change_password: false },
    });
  });

  it('hides the family list until the temp password is changed', async () => {
    const service = new AuthService({
      createAnonClient: () => ({
        auth: {
          getUser: async () => ({
            data: { user: { id: 'u', app_metadata: { hh_must_change_password: true } } },
            error: null,
          }),
        },
      }),
    } as unknown as SupabaseService);
    await expect(service.families('jwt')).rejects.toMatchObject({
      response: { code: 'PASSWORD_CHANGE_REQUIRED' },
    });
  });

  it('asks the database for the picked family', async () => {
    const createUserClient = vi.fn().mockReturnValue({
      rpc: async () => ({
        data: { role: 'Member', family_owner_id: 'f2' },
        error: null,
      }),
    });
    const service = new AuthService({
      createAnonClient: () => ({
        auth: {
          getUser: async () => ({
            data: { user: { id: 'u', app_metadata: {} } },
            error: null,
          }),
        },
      }),
      createUserClient,
    } as unknown as SupabaseService);
    const { user } = await service.getSessionUser('jwt', 'f2');
    expect(createUserClient).toHaveBeenCalledWith('jwt', 'f2');
    expect(user).toMatchObject({ role: 'Member', family_owner_id: 'f2' });
  });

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
