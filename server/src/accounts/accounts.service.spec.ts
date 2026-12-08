import {
  BadRequestException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { AccountsService } from './accounts.service.js';

const user = (mode = 'password') => ({
  id: 'new-user',
  email: 'relative@example.com',
  email_confirmed_at: mode === 'password' ? '2026-12-08' : null,
  app_metadata: { hh_setup_family: 'family', hh_setup_mode: mode },
});
function setup(mode = 'password') {
  const events: string[] = [];
  const createUser = vi.fn().mockImplementation(async () => {
    events.push('create');
    return { data: { user: user(mode) }, error: null };
  });
  const inviteUserByEmail = vi.fn().mockImplementation(async () => {
    events.push('invite');
    return { data: { user: user(mode) }, error: null };
  });
  const listUsers = vi
    .fn()
    .mockResolvedValue({ data: { users: [user(mode)] }, error: null });
  const grant = vi.fn().mockImplementation(async () => {
    events.push('grant');
    return { error: null };
  });
  const access = vi
    .fn()
    .mockResolvedValue({
      data: { role: 'Admin', family_owner_id: 'family' },
      error: null,
    });
  const deleteUser = vi.fn(),
    updateUserById = vi.fn();
  const service = new AccountsService({
    createUserClient: () => ({
      rpc: (name: string) =>
        name === 'get_family_access' ? access() : grant(),
    }),
    createAdminClient: () => ({
      auth: {
        admin: {
          createUser,
          inviteUserByEmail,
          listUsers,
          deleteUser,
          updateUserById,
        },
      },
    }),
  } as unknown as SupabaseService);
  const body = {
    email: 'relative@example.com',
    full_name: 'Người thân',
    ...(mode === 'password' ? { password: 'initial-password' } : {}),
  };
  return {
    service,
    body,
    events,
    createUser,
    inviteUserByEmail,
    listUsers,
    grant,
    access,
    deleteUser,
    updateUserById,
  };
}
describe('AccountsService provisioning recovery', () => {
  it('creates a marked Auth account, grants access, then sends its invitation', async () => {
    const s = setup('invite');
    await expect(s.service.invite('admin', s.body)).resolves.toEqual({
      ok: true,
      invited: true,
      recovered: false,
    });
    expect(s.events).toEqual(['create', 'grant', 'invite']);
    expect(s.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email_confirm: false,
        app_metadata: { hh_setup_family: 'family', hh_setup_mode: 'invite' },
      }),
    );
  });

  it('recovers a failed/uncertain grant without deleting an account or changing its password', async () => {
    const s = setup();
    s.grant.mockResolvedValueOnce({
      error: { message: 'Connection lost after commit' },
    });
    await expect(s.service.invite('admin', s.body)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    s.createUser.mockResolvedValueOnce({
      data: { user: null },
      error: { code: 'email_exists' },
    });
    await expect(s.service.invite('admin', s.body)).resolves.toEqual({
      ok: true,
      invited: false,
      recovered: true,
    });
    expect(s.grant).toHaveBeenCalledTimes(2);
    expect(s.deleteUser).not.toHaveBeenCalled();
    expect(s.updateUserById).not.toHaveBeenCalled();
  });

  it.each(['unmarked', 'other-family', 'forged-user-metadata'])(
    'never recovers, deletes or grants an existing %s user',
    async (kind) => {
      const s = setup('invite');
      s.createUser.mockResolvedValue({
        data: { user: null },
        error: { code: 'email_exists' },
      });
      s.listUsers.mockResolvedValue({
        data: {
          users: [
            {
              ...user('invite'),
              app_metadata:
                kind === 'other-family'
                  ? { hh_setup_family: 'other-family' }
                  : {},
              user_metadata: { hh_setup_family: 'family' },
            },
          ],
        },
        error: null,
      });
      await expect(s.service.invite('admin', s.body)).rejects.toBeInstanceOf(
        BadRequestException,
      );
      expect(s.grant).not.toHaveBeenCalled();
      expect(s.deleteUser).not.toHaveBeenCalled();
      expect(s.inviteUserByEmail).not.toHaveBeenCalled();
    },
  );

  it('allows retry after a mail error and does not resend an already-accepted invite', async () => {
    const s = setup('invite');
    s.inviteUserByEmail.mockResolvedValueOnce({
      error: { message: 'SMTP unavailable' },
    });
    await expect(s.service.invite('admin', s.body)).rejects.toBeInstanceOf(
      ServiceUnavailableException,
    );
    s.createUser.mockResolvedValue({
      data: { user: null },
      error: { code: 'email_exists' },
    });
    await expect(s.service.invite('admin', s.body)).resolves.toEqual({
      ok: true,
      invited: true,
      recovered: true,
    });
    s.listUsers.mockResolvedValue({
      data: {
        users: [{ ...user('invite'), email_confirmed_at: '2026-12-08' }],
      },
      error: null,
    });
    await expect(s.service.invite('admin', s.body)).resolves.toEqual({
      ok: true,
      invited: false,
      recovered: true,
    });
    expect(s.inviteUserByEmail).toHaveBeenCalledTimes(2);
  });

  it('checks current Admin access before using the elevated Auth API', async () => {
    const s = setup();
    s.access.mockResolvedValue({
      data: { role: 'Member', family_owner_id: 'family' },
      error: null,
    });
    await expect(s.service.invite('member', s.body)).rejects.toBeInstanceOf(
      ForbiddenException,
    );
    expect(s.createUser).not.toHaveBeenCalled();
  });
});
