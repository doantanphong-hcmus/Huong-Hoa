import {
  BadRequestException,
  ConflictException,
  ForbiddenException,
  ServiceUnavailableException,
} from '@nestjs/common';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { AccountsService } from './accounts.service.js';
import { tempPassword } from './provisioning.js';

const FAMILY = '11111111-1111-4111-8111-111111111111';
const existing = (over: Record<string, unknown> = {}) => ({
  id: 'existing-user',
  email: 'relative@example.com',
  last_sign_in_at: '2026-12-01',
  app_metadata: { hh_setup_family: 'other-family' },
  ...over,
});
function setup() {
  const createUser = vi.fn().mockResolvedValue({
    data: { user: { id: 'new-user', app_metadata: {} } },
    error: null,
  });
  const inviteUserByEmail = vi.fn().mockResolvedValue({
    data: { user: { id: 'invited-user', app_metadata: {} } },
    error: null,
  });
  const listUsers = vi
    .fn()
    .mockResolvedValue({ data: { users: [existing()] }, error: null });
  const grant = vi.fn().mockResolvedValue({ error: null });
  const access = vi.fn().mockResolvedValue({
    data: { role: 'Admin', family_owner_id: FAMILY },
    error: null,
  });
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  const updateUserById = vi.fn().mockResolvedValue({ error: null });
  const familyIds: (string | undefined)[] = [];
  const service = new AccountsService({
    createUserClient: (_token: string, familyId?: string) => {
      familyIds.push(familyId);
      return {
        rpc: (name: string, args: unknown) =>
          name === 'get_family_access' ? access() : grant(args),
      };
    },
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
  const body = { email: 'relative@example.com', full_name: 'Người thân' };
  const taken = () =>
    createUser.mockResolvedValue({
      data: { user: null },
      error: { code: 'email_exists', message: 'exists' },
    });
  return {
    service,
    body,
    createUser,
    inviteUserByEmail,
    listUsers,
    grant,
    access,
    deleteUser,
    updateUserById,
    familyIds,
    taken,
  };
}

describe('AccountsService invite', () => {
  const origInviteMode = process.env.AUTH_INVITE_MODE;
  const origAppUrl = process.env.APP_URL;

  afterEach(() => {
    if (origInviteMode === undefined) delete process.env.AUTH_INVITE_MODE;
    else process.env.AUTH_INVITE_MODE = origInviteMode;
    if (origAppUrl === undefined) delete process.env.APP_URL;
    else process.env.APP_URL = origAppUrl;
  });
  it('creates an account with a one-time temp password that must be changed, in the picked family', async () => {
    const s = setup();
    const result = await s.service.invite('admin', FAMILY, s.body);
    expect(result).toMatchObject({ ok: true, created: true });
    expect(result.temp_password).toMatch(/^[\w]{4}-[\w]{4}-[\w]{4}$/);
    expect(s.createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        password: result.temp_password,
        email_confirm: true,
        app_metadata: { hh_setup_family: FAMILY, hh_must_change_password: true },
      }),
    );
    expect(s.grant).toHaveBeenCalledWith({
      p_user_id: 'new-user',
      p_role: 'Member',
    });
    expect(s.familyIds).toEqual([FAMILY]);
  });

  it('adds a person who already has an account (other family) without touching their password', async () => {
    const s = setup();
    s.taken();
    await expect(s.service.invite('admin', FAMILY, s.body)).resolves.toEqual({
      ok: true,
      created: false,
      temp_password: null,
    });
    expect(s.updateUserById).not.toHaveBeenCalled();
    expect(s.grant).toHaveBeenCalledWith({
      p_user_id: 'existing-user',
      p_role: 'Member',
    });
  });

  it('re-issues a temp password only for an account this family created that never signed in', async () => {
    const s = setup();
    s.taken();
    s.listUsers.mockResolvedValue({
      data: {
        users: [
          existing({
            last_sign_in_at: null,
            app_metadata: { hh_setup_family: FAMILY },
          }),
        ],
      },
      error: null,
    });
    const result = await s.service.invite('admin', FAMILY, s.body);
    expect(result.temp_password).toBeTruthy();
    expect(s.updateUserById).toHaveBeenCalledWith('existing-user', {
      password: result.temp_password,
      app_metadata: { hh_setup_family: FAMILY, hh_must_change_password: true },
    });
  });

  it('deletes the new account when the plan has no seat left', async () => {
    const s = setup();
    s.grant.mockResolvedValue({
      error: { code: 'P0001', message: 'Gia đình đã dùng hết 31 tài khoản' },
    });
    await expect(
      s.service.invite('admin', FAMILY, s.body),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(s.deleteUser).toHaveBeenCalledWith('new-user');
  });

  it('never deletes an existing account when the grant fails', async () => {
    const s = setup();
    s.taken();
    s.grant.mockResolvedValue({ error: { code: 'P0001', message: 'full' } });
    await expect(s.service.invite('admin', FAMILY, s.body)).rejects.toThrow();
    expect(s.deleteUser).not.toHaveBeenCalled();
  });

  it('checks current Admin access before using the elevated Auth API', async () => {
    const s = setup();
    s.access.mockResolvedValue({
      data: { role: 'Member', family_owner_id: FAMILY },
      error: null,
    });
    await expect(
      s.service.invite('member', FAMILY, s.body),
    ).rejects.toBeInstanceOf(ForbiddenException);
    expect(s.createUser).not.toHaveBeenCalled();
  });

  it('sends an activation email via inviteUserByEmail when AUTH_INVITE_MODE=email', async () => {
    process.env.AUTH_INVITE_MODE = 'email';
    process.env.APP_URL = 'https://huonghoa.vn/';
    const s = setup();
    const result = await s.service.invite('admin', FAMILY, s.body);
    expect(result).toEqual({
      ok: true,
      created: true,
      temp_password: null,
      invite_sent: true,
    });
    expect(s.createUser).not.toHaveBeenCalled();
    expect(s.inviteUserByEmail).toHaveBeenCalledWith('relative@example.com', {
      data: { full_name: 'Người thân' },
      redirectTo: 'https://huonghoa.vn/activate',
    });
    expect(s.updateUserById).toHaveBeenCalledWith('invited-user', {
      app_metadata: {
        hh_must_change_password: true,
        hh_setup_family: FAMILY,
      },
    });
    expect(s.grant).toHaveBeenCalledWith({
      p_user_id: 'invited-user',
      p_role: 'Member',
    });
  });

  it('deletes newly invited user if updateUserById or add_family_account fails in email mode', async () => {
    process.env.AUTH_INVITE_MODE = 'email';
    const s1 = setup();
    s1.updateUserById.mockResolvedValue({ error: { message: 'update failed' } });
    await expect(
      s1.service.invite('admin', FAMILY, s1.body),
    ).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(s1.deleteUser).toHaveBeenCalledWith('invited-user');

    const s2 = setup();
    s2.grant.mockResolvedValue({ error: { code: 'P0001', message: 'full' } });
    await expect(
      s2.service.invite('admin', FAMILY, s2.body),
    ).rejects.toBeInstanceOf(ConflictException);
    expect(s2.deleteUser).toHaveBeenCalledWith('invited-user');
  });

  it('attaches existing user in email mode without overwriting password', async () => {
    process.env.AUTH_INVITE_MODE = 'email';
    const s = setup();
    s.inviteUserByEmail.mockResolvedValue({
      data: { user: null },
      error: { code: 'email_exists', message: 'exists' },
    });
    const result = await s.service.invite('admin', FAMILY, s.body);
    expect(result).toEqual({
      ok: true,
      created: false,
      temp_password: null,
    });
    expect(s.updateUserById).not.toHaveBeenCalled();
    expect(s.grant).toHaveBeenCalledWith({
      p_user_id: 'existing-user',
      p_role: 'Member',
    });
  });

  it('allows per-request invite_mode=temp_password override even when AUTH_INVITE_MODE=email', async () => {
    process.env.AUTH_INVITE_MODE = 'email';
    const s = setup();
    const result = await s.service.invite('admin', FAMILY, {
      ...s.body,
      invite_mode: 'temp_password',
    });
    expect(result.created).toBe(true);
    expect(result.temp_password).toBeTruthy();
    expect(s.inviteUserByEmail).not.toHaveBeenCalled();
    expect(s.createUser).toHaveBeenCalled();
  });

  it('rejects invalid invite_mode before touching Auth', async () => {
    const s = setup();
    await expect(
      s.service.invite('admin', FAMILY, {
        ...s.body,
        invite_mode: 'sms' as never,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(s.createUser).not.toHaveBeenCalled();
    expect(s.inviteUserByEmail).not.toHaveBeenCalled();
  });
});

describe('tempPassword', () => {
  it('always mixes lower, upper and digits without look-alike characters', () => {
    for (let i = 0; i < 200; i++) {
      const p = tempPassword();
      expect(p).toMatch(/^[^01lIoO]{4}-[^01lIoO]{4}-[^01lIoO]{4}$/);
      expect(p).toMatch(/[a-z]/);
      expect(p).toMatch(/[A-Z]/);
      expect(p).toMatch(/\d/);
    }
  });
});
