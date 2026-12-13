import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { FamilyService } from './family.service.js';

describe('FamilyService', () => {
  it.each(['batch-error', 'missing-object', 'network-error'])(
    'keeps family data and external photos when signing private portraits fails (%s)',
    async (failure) => {
      const base =
        'https://project.supabase.co/storage/v1/object/public/portraits/';
      const members = ['private', 'external'].map((id) => ({
        id,
        name: id,
        generation: 1,
      }));
      const profiles = [
        { member_id: 'private', portrait_url: base + 'owner/photo.png' },
        {
          member_id: 'external',
          portrait_url: 'https://example.com/photo.png',
        },
      ];
      const rows = (table: string) =>
        table === 'family_members'
          ? members
          : table === 'deceased_profiles'
            ? profiles
            : [];
      const createSignedUrls = vi
        .fn()
        .mockResolvedValue(
          failure === 'batch-error'
            ? { error: { message: 'Unavailable' }, data: null }
            : {
                error: null,
                data: [
                  {
                    path: 'owner/photo.png',
                    signedUrl: null,
                    error: 'Not found',
                  },
                ],
              },
        );
      if (failure === 'network-error')
        createSignedUrls.mockRejectedValue(new Error('Offline'));
      const from = (table: string) => {
        const response = { data: rows(table), error: null };
        const chain = { ...response, order: () => chain };
        return { select: () => chain };
      };
      const warning = vi
        .spyOn(Logger.prototype, 'warn')
        .mockImplementation(() => {});
      try {
        const service = new FamilyService({
          createUserClient: () => ({
            from,
            storage: {
              from: () => ({
                getPublicUrl: () => ({ data: { publicUrl: base } }),
                createSignedUrls,
              }),
            },
          }),
        } as unknown as SupabaseService);
        const result = await service.loadFamily('member');
        expect(result).toHaveLength(2);
        expect(result[0].portrait_url).toBeNull();
        expect(result[1].portrait_url).toBe('https://example.com/photo.png');
        expect(warning).toHaveBeenCalled();
      } finally {
        warning.mockRestore();
      }
    },
  );


  it('rejects invalid lunar settings before writing and passes valid settings to RPC', async () => {
    const rpc = vi.fn().mockResolvedValue({ data: 'saved', error: null });
    const service = new FamilyService({
      createUserClient: () => ({ rpc }),
    } as unknown as SupabaseService);
    const member = {
      name: 'Test',
      role: 'Member',
      generation: 1,
      birth_year: 1950,
      death_year: 2025,
      southern_rank: null,
      father_id: null,
      mother_id: null,
      spouse_id: null,
      lunar_day: 1,
      lunar_month: 6,
      default_worship_time: '09:30',
      favorite_foods: [],
      honorific: null,
      portrait_url: null,
      biography: '',
      grave_location: '',
      grave_map_url: null,
      death_lunar_year: 2025,
      death_lunar_leap: true,
      leap_policy: 'both' as const,
      eve_worship_time: '16:15',
    };
    for (const invalid of [
      { lunar_day: 30 }, // 2025 leap month 6 has 29 days
      { lunar_month: 8 },
      { death_year: 2024 },
      { eve_worship_time: '25:00' },
      { default_worship_time: '24:00' },
      { default_worship_time: '09:60' },
      {
        death_year: null,
        lunar_day: null,
        lunar_month: null,
        death_lunar_leap: false,
      },
      { lunar_day: null },
      { death_lunar_year: null },
    ])
      await expect(
        service.saveMember('token', { ...member, ...invalid }),
      ).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
    await expect(service.saveMember('token', member)).resolves.toEqual({
      id: 'saved',
    });
    expect(rpc).toHaveBeenCalledWith(
      'save_family_member',
      expect.objectContaining({
        p_death_lunar_year: 2025,
        p_death_lunar_leap: true,
        p_leap_policy: 'both',
        p_eve_worship_time: '16:15',
      }),
    );
  });

  it('validates the viewing year before loading data', async () => {
    const service = new FamilyService({} as SupabaseService);
    const load = vi.spyOn(service, 'loadFamily').mockResolvedValue([]);
    await expect(service.loadMemorials('token', 2025.5)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    expect(load).not.toHaveBeenCalled();
    await expect(service.loadMemorials('token', 2025)).resolves.toEqual({
      events: [],
      warnings: [],
    });
    expect(load).toHaveBeenCalledWith('token', undefined);
  });

  it.each([false, true])(
    'reads profiles without requiring S2-03 columns (upgraded=%s)',
    async (upgraded) => {
      const rpc = vi.fn().mockResolvedValue({ error: null });
      const from = vi.fn((table: string) => {
        if (table === 'family_members') {
          return {
            select: () => ({
              order: () => ({
                order: async () => ({
                  data: [
                    {
                      id: 'm1',
                      name: 'Đoàn Văn An',
                      role: 'Thủy tổ',
                      generation: 1,
                      birth_year: 1918,
                      death_year: 1996,
                      southern_rank: null,
                      father_id: null,
                      mother_id: null,
                      spouse_id: null,
                    },
                  ],
                  error: null,
                }),
              }),
            }),
          };
        }
        if (table === 'deceased_profiles') {
          return {
            select: async (columns: string) => ({
              data: [
                {
                  member_id: 'm1',
                  lunar_day: 12,
                  lunar_month: 5,
                  default_worship_time: '10:00:00',
                  honorific: 'Ông Cố',
                  portrait_url: 'https://example.com/an.jpg',
                  biography: 'Người lập nghiệp tại đất phương Nam.',
                  grave_location: 'Nghĩa trang Bình Hưng Hòa',
                  grave_map_url: 'https://maps.google.com/?q=10.79,106.60',
                  is_hidden: false,
                  ...(upgraded
                    ? {
                        death_lunar_year: 1996,
                        death_lunar_leap: false,
                        leap_policy: 'both',
                        eve_worship_time: '16:15',
                      }
                    : {}),
                },
              ],
              error:
                !upgraded && columns.includes('death_lunar_year')
                  ? {
                      code: '42703',
                      message:
                        'column deceased_profiles.death_lunar_year does not exist',
                    }
                  : null,
            }),
          };
        }
        return {
          select: () => ({
            order: async () => ({
              data: [{ member_id: 'm1', name: 'Bánh tét' }],
              error: null,
            }),
          }),
        };
      });

      const supabaseService = {
        createUserClient: () => ({ rpc, from }),
      } as unknown as SupabaseService;

      const service = new FamilyService(supabaseService);
      const result = await service.loadFamily('token-123');

      expect(rpc).not.toHaveBeenCalled();
      expect(result).toEqual([
        {
          id: 'm1',
          name: 'Đoàn Văn An',
          role: 'Thủy tổ',
          generation: 1,
          birth_year: 1918,
          death_year: 1996,
          southern_rank: null,
          father_id: null,
          mother_id: null,
          spouse_id: null,
          lunar_day: 12,
          lunar_month: 5,
          death_lunar_year: upgraded ? 1996 : null,
          death_lunar_leap: false,
          leap_policy: upgraded ? 'both' : 'regular',
          eve_worship_time: upgraded ? '16:15' : '17:00',
          default_worship_time: '10:00:00',
          honorific: 'Ông Cố',
          portrait_url: 'https://example.com/an.jpg',
          biography: 'Người lập nghiệp tại đất phương Nam.',
          grave_location: 'Nghĩa trang Bình Hưng Hòa',
          grave_map_url: 'https://maps.google.com/?q=10.79,106.60',
          is_hidden: false,
          favorite_foods: ['Bánh tét'],
        },
      ]);
    },
  );

  it('rejects save when death_year is earlier than birth_year', async () => {
    const rpc = vi.fn();
    const supabaseService = {
      createUserClient: () => ({ rpc }),
    } as unknown as SupabaseService;

    const service = new FamilyService(supabaseService);

    await expect(
      service.saveMember('token-123', {
        name: 'Đoàn Văn Hải',
        role: 'Trưởng nam',
        generation: 2,
        birth_year: 1960,
        death_year: 1950,
        southern_rank: 'Hai',
        father_id: null,
        mother_id: null,
        spouse_id: null,
        lunar_day: 1,
        lunar_month: 2,
        default_worship_time: '10:00',
        favorite_foods: [],
        honorific: 'Ông Hai',
        portrait_url: null,
        biography: '',
        grave_location: '',
        grave_map_url: null,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(rpc).not.toHaveBeenCalled();
  });

  it.each([
    { code: 'P0001', expected: BadRequestException },
    { code: 'PGRST202', expected: ServiceUnavailableException },
  ])(
    'reports save RPC errors without losing existing data ($code)',
    async ({ code, expected }) => {
      const rpc = vi
        .fn()
        .mockResolvedValue({
          data: null,
          error: { code, message: 'RPC error' },
        });
      const supabaseService = {
        createUserClient: () => ({ rpc }),
      } as unknown as SupabaseService;

      const service = new FamilyService(supabaseService);

      await expect(
        service.saveMember('token-123', {
          name: '',
          role: 'Thành viên',
          generation: 1,
          birth_year: null,
          death_year: null,
          southern_rank: null,
          father_id: null,
          mother_id: null,
          spouse_id: null,
          lunar_day: null,
          lunar_month: null,
          default_worship_time: '10:00',
          favorite_foods: [],
          honorific: null,
          portrait_url: null,
          biography: '',
          grave_location: '',
          grave_map_url: null,
        }),
      ).rejects.toBeInstanceOf(expected);
    },
  );

  it('toggles deceased profile visibility via set_deceased_hidden RPC', async () => {
    const rpc = vi.fn().mockResolvedValue({ error: null });
    const supabaseService = {
      createUserClient: () => ({ rpc }),
    } as unknown as SupabaseService;

    const service = new FamilyService(supabaseService);
    const result = await service.setDeceasedHidden('token-123', 'm1', true);

    expect(rpc).toHaveBeenCalledWith('set_deceased_hidden', {
      p_member_id: 'm1',
      p_hidden: true,
    });
    expect(result).toEqual({ ok: true });
  });
  it('previews a private upload and saves its stable object URL without the signature', async () => {
    const base =
      'https://project.supabase.co/storage/v1/object/public/portraits/';
    const signedUrl =
      'https://project.supabase.co/storage/v1/object/sign/portraits/admin/photo.png?token=temporary';
    const bucket = {
      upload: vi.fn().mockResolvedValue({ error: null }),
      createSignedUrl: vi
        .fn()
        .mockResolvedValue({ data: { signedUrl }, error: null }),
      getPublicUrl: () => ({ data: { publicUrl: base } }),
    };
    const rpc = vi.fn(async (name: string) =>
      name === 'get_family_access'
        ? { data: { family_owner_id: 'admin', role: 'Admin' }, error: null }
        : { data: 'm1', error: null },
    );
    const service = new FamilyService({
      createUserClient: () => ({ rpc, storage: { from: () => bucket } }),
    } as unknown as SupabaseService);
    const result = await service.uploadPortrait('token', {
      buffer: Buffer.from('fixture'),
      mimetype: 'image/png',
      originalname: 'photo.png',
      size: 7,
    });
    expect(result.url).toBe(signedUrl);
    expect(bucket.createSignedUrl).toHaveBeenCalledWith(
      expect.stringMatching(/^admin\/.+\.png$/),
      300,
    );
    await service.saveMember('token', {
      name: 'Existing member',
      role: 'Member',
      generation: 1,
      birth_year: null,
      death_year: 2000,
      southern_rank: null,
      father_id: null,
      mother_id: null,
      spouse_id: null,
      lunar_day: null,
      lunar_month: null,
      default_worship_time: '10:00',
      favorite_foods: [],
      portrait_url: result.url,
    });
    expect(rpc).toHaveBeenCalledWith(
      'save_family_member',
      expect.objectContaining({ p_portrait_url: base + 'admin/photo.png' }),
    );
  });

  it('attaches persisted tasks and households to matching memorial occasions', async () => {
    const taskRow = {
      id: '00000000-0000-4000-8000-000000000101',
      occasion_key: 'a:2025:regular',
      title: 'Mua nhang đèn',
      due: '23/07/2025',
      done: false,
      assigned_to: null,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const householdRow = {
      id: '00000000-0000-4000-8000-000000000201',
      occasion_key: 'a:2025:leap',
      name: 'Nhà bác Hai',
      invited: true,
      response: 'Có về',
      people: 3,
      created_by: null,
      created_at: '2026-01-01T00:00:00Z',
      updated_at: '2026-01-01T00:00:00Z',
    };
    const makePrepChain = (rows: unknown[]) => {
      const chain: Record<string, unknown> = {
        data: rows,
        error: null,
        in: () => chain,
        order: () => chain,
      };
      return chain;
    };
    const service = new FamilyService({
      createUserClient: () => ({
        from: (table: string) => ({
          select: () =>
            makePrepChain(
              table === 'memorial_tasks'
                ? [taskRow]
                : table === 'memorial_households'
                  ? [householdRow]
                  : [],
            ),
        }),
      }),
    } as unknown as SupabaseService);
    vi.spyOn(service, 'loadFamily').mockResolvedValue([
      {
        id: 'a',
        name: 'Đoàn Văn An',
        death_year: 2022,
        death_lunar_year: 2022,
        lunar_day: 30,
        lunar_month: 6,
        leap_policy: 'both',
        is_hidden: false,
      } as never,
    ]);

    const { events } = await service.loadMemorials('token', 2025);
    expect(events).toHaveLength(2);
    expect(events[0].id).toBe('a:2025:regular');
    expect(events[0].tasks).toHaveLength(1);
    expect(events[0].tasks[0].title).toBe('Mua nhang đèn');
    expect(events[0].households).toEqual([]);
    expect(events[1].id).toBe('a:2025:leap');
    expect(events[1].tasks).toEqual([]);
    expect(events[1].households).toHaveLength(1);
    expect(events[1].households[0]).toMatchObject({
      name: 'Nhà bác Hai',
      people: 3,
    });
  });
});
