import {
  BadRequestException,
  NotFoundException,
} from '@nestjs/common';
import { describe, expect, it, vi } from 'vitest';
import type { SupabaseService } from '../supabase/supabase.service.js';
import { MemoriesService } from './memories.service.js';

const FAMILY_ID = '00000000-0000-4000-8000-000000000011';
const OTHER_FAMILY_ID = '00000000-0000-4000-8000-000000000099';
const USER_ID = '00000000-0000-4000-8000-000000000002';
const MEMORY_ID = '00000000-0000-4000-8000-000000000301';

function createSupabaseMock(overrides?: {
  from?: (table: string) => unknown;
  storageFrom?: () => unknown;
}) {
  return {
    createAnonClient: () => ({
      auth: {
        getUser: async () => ({
          data: {
            user: {
              id: USER_ID,
              email: 'member@example.com',
              user_metadata: { full_name: 'Đoàn Minh Khang' },
            },
          },
          error: null,
        }),
      },
    }),
    createUserClient: () => ({
      rpc: vi.fn().mockResolvedValue({
        data: { family_owner_id: FAMILY_ID, role: 'Member' },
        error: null,
      }),
      from: overrides?.from ?? vi.fn(),
      storage: {
        from:
          overrides?.storageFrom ??
          (() => ({
            getPublicUrl: () => ({
              data: {
                publicUrl:
                  'https://project.supabase.co/storage/v1/object/public/memories/',
              },
            }),
            createSignedUrls: vi.fn().mockResolvedValue({ data: [], error: null }),
          })),
      },
    }),
  } as unknown as SupabaseService;
}

describe('MemoriesService', () => {
  it('enforces safe MIME whitelist and 5MB image / 25MB video size limits', async () => {
    const upload = vi.fn().mockResolvedValue({ error: null });
    const createSignedUrl = vi.fn().mockResolvedValue({
      data: {
        signedUrl:
          `https://project.supabase.co/storage/v1/object/sign/memories/${FAMILY_ID}/${USER_ID}/clip.mp4?token=sig`,
      },
      error: null,
    });
    const service = new MemoriesService(
      createSupabaseMock({
        storageFrom: () => ({
          upload,
          createSignedUrl,
          getPublicUrl: () => ({
            data: {
              publicUrl:
                'https://project.supabase.co/storage/v1/object/public/memories/',
            },
          }),
        }),
      }),
    );

    await expect(service.uploadMedia('token', undefined)).rejects.toBeInstanceOf(
      BadRequestException,
    );
    await expect(
      service.uploadMedia('token', {
        buffer: Buffer.from('<svg></svg>'),
        mimetype: 'image/svg+xml',
        originalname: 'xss.svg',
        size: 11,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.uploadMedia('token', {
        buffer: Buffer.alloc(10),
        mimetype: 'image/png',
        originalname: 'big.png',
        size: 5 * 1024 * 1024 + 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    await expect(
      service.uploadMedia('token', {
        buffer: Buffer.alloc(10),
        mimetype: 'video/mp4',
        originalname: 'huge.mp4',
        size: 25 * 1024 * 1024 + 1,
      }),
    ).rejects.toBeInstanceOf(BadRequestException);
    expect(upload).not.toHaveBeenCalled();

    const uploaded = await service.uploadMedia(
      'token',
      {
        buffer: Buffer.from('mp4-bytes'),
        mimetype: 'video/mp4',
        originalname: 'gio-to.mp4',
        size: 9,
      },
      FAMILY_ID,
    );
    expect(uploaded.kind).toBe('video');
    expect(uploaded.path).toMatch(
      new RegExp(`^${FAMILY_ID}/${USER_ID}/.+\\.mp4$`),
    );
    expect(uploaded.url).toContain('token=sig');
  });

  it('rejects cross-family or unsafe media paths and persists canonical storage paths', async () => {
    const insert = vi.fn().mockReturnValue({
      select: () => ({
        single: async () => ({
          data: {
            id: MEMORY_ID,
            family_owner_id: FAMILY_ID,
            author_id: USER_ID,
            author_name: 'Đoàn Minh Khang',
            occasion_key: 'Giỗ Đoàn Văn An',
            occasion_title: 'Giỗ Đoàn Văn An',
            title: 'Mâm cơm giỗ',
            content: 'Cả nhà sum họp.',
            media: [
              {
                id: 'm1',
                kind: 'image',
                path: `${FAMILY_ID}/${USER_ID}/photo.jpg`,
                name: 'photo.jpg',
              },
            ],
            created_at: '2026-12-13T10:00:00Z',
            updated_at: '2026-12-13T10:00:00Z',
          },
          error: null,
        }),
      }),
    });
    const service = new MemoriesService(
      createSupabaseMock({
        from: (table: string) => {
          if (table === 'family_memories') return { insert };
          return {
            select: () => ({
              in: async () => ({ data: [], error: null }),
            }),
          };
        },
        storageFrom: () => ({
          getPublicUrl: () => ({
            data: {
              publicUrl:
                'https://project.supabase.co/storage/v1/object/public/memories/',
            },
          }),
          createSignedUrls: vi.fn().mockResolvedValue({
            data: [
              {
                path: `${FAMILY_ID}/${USER_ID}/photo.jpg`,
                signedUrl: 'https://project.supabase.co/signed/photo.jpg',
                error: null,
              },
            ],
            error: null,
          }),
        }),
      }),
    );

    await expect(
      service.create('token', {
        occasionKey: 'Giỗ Đoàn Văn An',
        title: 'Test',
        content: 'Body',
        media: [
          {
            kind: 'image',
            name: 'foreign.jpg',
            path: `${OTHER_FAMILY_ID}/${USER_ID}/foreign.jpg`,
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    await expect(
      service.create('token', {
        occasionKey: 'Giỗ Đoàn Văn An',
        title: 'Test',
        content: 'Body',
        media: [
          {
            kind: 'image',
            name: 'xss.png',
            url: 'data:image/png;base64,AAAA',
          },
        ],
      }),
    ).rejects.toBeInstanceOf(BadRequestException);

    const created = await service.create(
      'token',
      {
        occasionKey: 'Giỗ Đoàn Văn An',
        title: 'Mâm cơm giỗ',
        content: 'Cả nhà sum họp.',
        media: [
          {
            id: 'm1',
            kind: 'image',
            name: 'photo.jpg',
            url: `https://project.supabase.co/storage/v1/object/sign/memories/${FAMILY_ID}/${USER_ID}/photo.jpg?token=temp`,
          },
        ],
      },
      FAMILY_ID,
    );

    expect(insert).toHaveBeenCalledWith(
      expect.objectContaining({
        family_owner_id: FAMILY_ID,
        author_id: USER_ID,
        media: [
          {
            id: 'm1',
            kind: 'image',
            path: `${FAMILY_ID}/${USER_ID}/photo.jpg`,
            name: 'photo.jpg',
          },
        ],
      }),
    );
    expect(created.createdAt).toBe('2026-12-13');
    expect(created.media[0].url).toBe('https://project.supabase.co/signed/photo.jpg');
  });

  it('lists memories with likes and handles missing memory on update/remove', async () => {
    const chain: Record<string, unknown> = {
      data: [
        {
          id: MEMORY_ID,
          family_owner_id: FAMILY_ID,
          author_id: USER_ID,
          author_name: 'Đoàn Minh Khang',
          occasion_key: 'Giỗ Tổ',
          occasion_title: 'Giỗ Tổ',
          title: 'Kỷ niệm',
          content: 'Nội dung',
          media: [],
          created_at: '2026-12-10T00:00:00Z',
          updated_at: '2026-12-10T00:00:00Z',
        },
      ],
      count: 1,
      error: null,
      order: () => chain,
      eq: () => chain,
      range: () => chain,
    };

    const service = new MemoriesService(
      createSupabaseMock({
        from: (table: string) => {
          if (table === 'family_memories') {
            return {
              select: () => chain,
              update: () => ({
                eq: () => ({
                  select: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                }),
              }),
              delete: () => ({
                eq: () => ({
                  select: () => ({
                    maybeSingle: async () => ({ data: null, error: null }),
                  }),
                }),
              }),
            };
          }
          return {
            select: () => ({
              in: async () => ({
                data: [{ memory_id: MEMORY_ID, user_id: USER_ID }],
                error: null,
              }),
            }),
          };
        },
      }),
    );

    const listed = await service.list('token', { page: '1', limit: '4' });
    expect(listed.total).toBe(1);
    expect(listed.memories[0]).toMatchObject({
      id: MEMORY_ID,
      likes: 1,
      liked: true,
      createdAt: '2026-12-10',
    });

    await expect(
      service.update('token', MEMORY_ID, { title: 'Updated' }),
    ).rejects.toBeInstanceOf(NotFoundException);
    await expect(service.remove('token', MEMORY_ID)).rejects.toBeInstanceOf(
      NotFoundException,
    );
  });
});
