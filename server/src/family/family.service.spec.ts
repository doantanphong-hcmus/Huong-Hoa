import { BadRequestException, Logger } from '@nestjs/common';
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

  it('loads and maps family members with deceased profiles and favorite foods', async () => {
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
          select: async () => ({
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
              },
            ],
            error: null,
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
  });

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

  it('throws BadRequestException when save_family_member RPC fails', async () => {
    const rpc = vi
      .fn()
      .mockResolvedValue({ data: null, error: { message: 'Invalid name' } });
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
    ).rejects.toBeInstanceOf(BadRequestException);
  });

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
    const rpc = vi.fn().mockResolvedValue({ data: 'm1', error: null });
    const service = new FamilyService({
      createUserClient: () => ({
        rpc,
        storage: { from: () => bucket },
        auth: {
          getUser: async () => ({
            data: { user: { id: 'admin' } },
            error: null,
          }),
        },
      }),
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
});
