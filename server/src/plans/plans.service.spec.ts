import { BadRequestException, ServiceUnavailableException } from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { PlansService } from './plans.service.js';

function setup() {
  const createUser = vi.fn().mockResolvedValue({
    data: { user: { id: 'new-admin' } },
    error: null,
  });
  const listUsers = vi.fn().mockResolvedValue({
    data: { users: [{ id: 'old-user', email: 'buyer@example.com' }] },
    error: null,
  });
  const deleteUser = vi.fn().mockResolvedValue({ error: null });
  const rpc = vi.fn().mockResolvedValue({ data: 'family-1', error: null });
  const service = new PlansService({
    createAdminClient: () => ({
      rpc,
      auth: { admin: { createUser, listUsers, deleteUser } },
    }),
  } as unknown as SupabaseService);
  const body = {
    plan_id: 'small' as const,
    family_name: 'Họ Nguyễn',
    email: 'buyer@example.com',
    full_name: 'Nguyễn Văn A',
  };
  return { service, body, createUser, listUsers, deleteUser, rpc };
}

describe('PlansService checkout', () => {
  it('creates the Admin with a temp password and provisions the plan limit from the server catalog', async () => {
    const s = setup();
    const result = await s.service.checkout({ ...s.body, amount: 1 } as never);
    expect(result).toMatchObject({ family_id: 'family-1', plan: 'small', amount: 99000 });
    expect(result.temp_password).toBeTruthy();
    expect(s.createUser).toHaveBeenCalledWith(
      expect.objectContaining({ app_metadata: { hh_must_change_password: true } }),
    );
    expect(s.rpc).toHaveBeenCalledWith('provision_family', {
      p_user_id: 'new-admin',
      p_name: 'Họ Nguyễn',
      p_plan: 'small',
      p_member_limit: 31,
    });
  });

  it('adds a new family to an existing account without issuing a password', async () => {
    const s = setup();
    s.createUser.mockResolvedValue({ data: { user: null }, error: { code: 'email_exists' } });
    const result = await s.service.checkout(s.body);
    expect(result.temp_password).toBeNull();
    expect(s.rpc).toHaveBeenCalledWith('provision_family', expect.objectContaining({ p_user_id: 'old-user' }));
  });

  it('removes the new account if the family cannot be created', async () => {
    const s = setup();
    s.rpc.mockResolvedValue({ data: null, error: { message: 'down' } });
    await expect(s.service.checkout(s.body)).rejects.toBeInstanceOf(ServiceUnavailableException);
    expect(s.deleteUser).toHaveBeenCalledWith('new-admin');
  });

  it('rejects an unknown plan before touching Auth', async () => {
    const s = setup();
    await expect(
      s.service.checkout({ ...s.body, plan_id: 'free' as never }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(s.createUser).not.toHaveBeenCalled();
  });
});
