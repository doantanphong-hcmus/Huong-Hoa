import {
  BadRequestException,
  ForbiddenException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { PreparationsService } from './preparations.service.js';

const FAMILY_ID = '00000000-0000-4000-8000-000000000011';
const TASK_ID = '00000000-0000-4000-8000-000000000101';
const HOUSEHOLD_ID = '00000000-0000-4000-8000-000000000201';

describe('PreparationsService', () => {
  it('lists tasks and households filtered by occasion_key', async () => {
    const eqCalls: Array<[string, string]> = [];
    const makeChain = (rows: unknown[]) => {
      const chain: Record<string, unknown> = {
        data: rows,
        error: null,
        order: () => chain,
        eq: (col: string, val: string) => {
          eqCalls.push([col, val]);
          return chain;
        },
      };
      return chain;
    };
    const from = vi.fn((table: string) => ({
      select: () =>
        makeChain(
          table === 'memorial_tasks'
            ? [
                {
                  id: TASK_ID,
                  occasion_key: 'm1:2026:regular',
                  title: 'Mua hoa huệ',
                  due: '12/12/2026',
                  done: false,
                  assigned_to: null,
                  created_by: null,
                  created_at: '2026-12-01T00:00:00Z',
                  updated_at: '2026-12-01T00:00:00Z',
                },
              ]
            : [
                {
                  id: HOUSEHOLD_ID,
                  occasion_key: 'm1:2026:regular',
                  name: 'Nhà cô Sáu',
                  invited: true,
                  response: 'Có về',
                  people: 4,
                  created_by: null,
                  created_at: '2026-12-01T00:00:00Z',
                  updated_at: '2026-12-01T00:00:00Z',
                },
              ],
        ),
    }));

    const service = new PreparationsService({
      createUserClient: () => ({ from }),
    } as unknown as SupabaseService);

    const result = await service.list('token', 'm1:2026:regular', FAMILY_ID);
    expect(eqCalls).toEqual([
      ['occasion_key', 'm1:2026:regular'],
      ['occasion_key', 'm1:2026:regular'],
    ]);
    expect(result.tasks).toHaveLength(1);
    expect(result.tasks[0].title).toBe('Mua hoa huệ');
    expect(result.households[0]).toMatchObject({
      name: 'Nhà cô Sáu',
      invited: true,
      response: 'Có về',
      people: 4,
    });
  });

  it('validates task creation and checks Admin access', async () => {
    const insert = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({
          data: {
            id: TASK_ID,
            occasion_key: 'm1:2026:regular',
            title: 'Đặt bánh tét',
            due: '',
            done: false,
            assigned_to: null,
            created_by: null,
            created_at: '2026-12-01T00:00:00Z',
            updated_at: '2026-12-01T00:00:00Z',
          },
          error: null,
        }),
      }),
    });
    const rpc = vi.fn().mockResolvedValue({
      data: { family_owner_id: FAMILY_ID, role: 'Admin' },
      error: null,
    });
    const service = new PreparationsService({
      createUserClient: () => ({
        rpc,
        from: () => ({ insert }),
      }),
    } as unknown as SupabaseService);

    await expect(
      service.createTask('token', { occasion_key: ' ', title: 'Test' }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.createTask('token', {
        occasion_key: 'm1:2026:regular',
        title: '   ',
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const created = await service.createTask(
      'token',
      { occasion_key: 'm1:2026:regular', title: '  Đặt bánh tét  ' },
      FAMILY_ID,
    );
    expect(created.title).toBe('Đặt bánh tét');
    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        family_owner_id: FAMILY_ID,
        occasion_key: 'm1:2026:regular',
        title: 'Đặt bánh tét',
      }),
    );

    rpc.mockResolvedValueOnce({
      data: { family_owner_id: FAMILY_ID, role: 'Member' },
      error: null,
    });
    await expect(
      service.createTask('token', {
        occasion_key: 'm1:2026:regular',
        title: 'Blocked',
      }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('allows Member task-status toggle and surfaces 404/403 appropriately', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: TASK_ID,
        occasion_key: 'm1:2026:regular',
        title: 'Mua hoa',
        due: '',
        done: true,
        assigned_to: null,
        created_by: null,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
      error: null,
    });
    const update = vi.fn().mockReturnValue({
      eq: () => ({ select: () => ({ maybeSingle }) }),
    });
    const service = new PreparationsService({
      createUserClient: () => ({ from: () => ({ update }) }),
    } as unknown as SupabaseService);

    const updated = await service.updateTaskStatus('member', TASK_ID, {
      done: true,
    });
    expect(updated.done).toBe(true);
    expect(update).toHaveBeenCalledWith({ done: true });

    maybeSingle.mockResolvedValueOnce({ data: null, error: null });
    await expect(
      service.updateTaskStatus('member', TASK_ID, { done: false }),
    ).rejects.toBeInstanceOf(NotFoundException);

    maybeSingle.mockResolvedValueOnce({
      data: null,
      error: { code: '42501', message: 'Denied' },
    });
    await expect(
      service.updateTaskStatus('member', TASK_ID, { done: false }),
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('validates household people count when response is Có về and clears when Không về', async () => {
    const maybeSingle = vi.fn().mockResolvedValue({
      data: {
        id: HOUSEHOLD_ID,
        occasion_key: 'm1:2026:regular',
        name: 'Nhà chú Tư',
        invited: true,
        response: 'Không về',
        people: null,
        created_by: null,
        created_at: '2026-12-01T00:00:00Z',
        updated_at: '2026-12-01T00:00:00Z',
      },
      error: null,
    });
    const update = vi.fn().mockReturnValue({
      eq: () => ({ select: () => ({ maybeSingle }) }),
    });
    const service = new PreparationsService({
      createUserClient: () => ({ from: () => ({ update }) }),
    } as unknown as SupabaseService);

    await expect(
      service.updateHousehold('admin', HOUSEHOLD_ID, {
        response: 'Có về',
        people: 0,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const updated = await service.updateHousehold('admin', HOUSEHOLD_ID, {
      invited: true,
      response: 'Không về',
      people: 3,
    });
    expect(update).toHaveBeenCalledWith({
      invited: true,
      response: 'Không về',
      people: null,
    });
    expect(updated.people).toBe('');
  });

  it('lists active family assignees sorted alphabetically without exposing raw emails and resolves assigned_to_name', async () => {
    const USER_A = '00000000-0000-4000-8000-000000000001';
    const USER_B = '00000000-0000-4000-8000-000000000002';

    const makeListChain = (rows: unknown[]) => {
      const chain: Record<string, unknown> = {
        data: rows,
        error: null,
        order: () => chain,
        eq: () => chain,
      };
      return chain;
    };

    const getUserById = vi.fn(async (uid: string) => ({
      data: {
        user:
          uid === USER_A
            ? {
                id: USER_A,
                email: 'secret-admin@example.com',
                user_metadata: { full_name: 'Trần Minh Tâm' },
              }
            : {
                id: USER_B,
                email: 'an.nguyen@example.com',
                user_metadata: {},
              },
      },
      error: null,
    }));

    const service = new PreparationsService({
      createUserClient: () => ({
        rpc: vi.fn().mockResolvedValue({
          data: { family_owner_id: FAMILY_ID, role: 'Member' },
          error: null,
        }),
        from: (table: string) => ({
          select: () =>
            makeListChain(
              table === 'memorial_tasks'
                ? [
                    {
                      id: TASK_ID,
                      occasion_key: 'm1:2026:regular',
                      title: 'Chuẩn bị mâm cơm',
                      due: '',
                      done: false,
                      assigned_to: USER_A,
                      created_by: null,
                      created_at: '2026-12-01T00:00:00Z',
                      updated_at: '2026-12-01T00:00:00Z',
                    },
                  ]
                : [],
            ),
        }),
      }),
      createAdminClient: () => ({
        from: () => ({
          select: () =>
            makeListChain([
              { user_id: USER_A, role: 'Admin', is_locked: false },
              { user_id: USER_B, role: 'Member', is_locked: false },
            ]),
        }),
        auth: { admin: { getUserById } },
      }),
    } as unknown as SupabaseService);

    const assignees = await service.listAssignees('member-token', FAMILY_ID);
    expect(assignees).toEqual([
      { user_id: USER_B, full_name: 'an.nguyen', role: 'Member' },
      { user_id: USER_A, full_name: 'Trần Minh Tâm', role: 'Admin' },
    ]);
    expect(JSON.stringify(assignees)).not.toContain('secret-admin@example.com');

    const listed = await service.list('member-token', 'm1:2026:regular', FAMILY_ID);
    expect(listed.tasks[0].assigned_to_name).toBe('Trần Minh Tâm');
  });
});
