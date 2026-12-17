import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import request from 'supertest';
import {
  afterAll,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from 'vitest';
import { AuthService } from '../src/auth/auth.service.js';
import { FamilyAccessGuard } from '../src/auth/family-access.guard.js';
import { MemoriesController } from '../src/memories/memories.controller.js';
import { MemoriesService } from '../src/memories/memories.service.js';
import { PreparationsController } from '../src/preparations/preparations.controller.js';
import { PreparationsService } from '../src/preparations/preparations.service.js';
import { SupabaseService } from '../src/supabase/supabase.service.js';

const FAMILY_ID = '00000000-0000-4000-8000-000000000011';
const TASK_ID = '00000000-0000-4000-8000-000000000101';
const MEMORY_ID = '00000000-0000-4000-8000-000000000301';

describe('S3-07 & S3-08 HTTP guard & controller contracts', () => {
  let app: INestApplication;

  const preparationsService = {
    list: vi.fn().mockResolvedValue({ tasks: [], households: [] }),
    listAssignees: vi.fn().mockResolvedValue([
      { user_id: 'u-1', full_name: 'Nguyễn Văn A', role: 'Admin' },
      { user_id: 'u-2', full_name: 'Nguyễn Thị B', role: 'Member' },
    ]),
    createTask: vi.fn().mockResolvedValue({ id: TASK_ID, title: 'Đặt hoa' }),
    updateTask: vi.fn().mockResolvedValue({ id: TASK_ID, title: 'Sửa' }),
    updateTaskStatus: vi.fn().mockResolvedValue({ id: TASK_ID, done: true }),
    deleteTask: vi.fn().mockResolvedValue({ ok: true, id: TASK_ID }),
    createHousehold: vi.fn().mockResolvedValue({ id: 'h1', name: 'Nhà chú' }),
    updateHousehold: vi.fn().mockResolvedValue({ id: 'h1', invited: true }),
    deleteHousehold: vi.fn().mockResolvedValue({ ok: true, id: 'h1' }),
  };

  const memoriesService = {
    list: vi
      .fn()
      .mockResolvedValue({ memories: [], total: 0, page: 1, limit: 20 }),
    uploadMedia: vi.fn().mockResolvedValue({ id: 'm1', kind: 'image' }),
    getSignedMediaUrl: vi
      .fn()
      .mockResolvedValue({ path: 'p', url: 'https://signed' }),
    create: vi.fn().mockResolvedValue({ id: MEMORY_ID, title: 'Ký ức' }),
    update: vi.fn().mockResolvedValue({ id: MEMORY_ID, title: 'Đã sửa' }),
    remove: vi.fn().mockResolvedValue({ ok: true, id: MEMORY_ID }),
    toggleLike: vi
      .fn()
      .mockResolvedValue({ id: MEMORY_ID, liked: true, likes: 1 }),
  };

  beforeAll(async () => {
    const supabase = {
      createAnonClient: () => ({
        auth: {
          getUser: async (token: string) => ({
            data: {
              user: {
                id: token,
                email: `${token}@example.com`,
                user_metadata: {},
                app_metadata: {},
              },
            },
            error: null,
          }),
        },
      }),
      createUserClient: (token: string) => ({
        rpc: async () => ({
          data: {
            role: token === 'admin' ? 'Admin' : 'Member',
            family_owner_id: FAMILY_ID,
          },
          error: null,
        }),
      }),
    };

    const module = await Test.createTestingModule({
      controllers: [PreparationsController, MemoriesController],
      providers: [
        AuthService,
        FamilyAccessGuard,
        Reflector,
        { provide: SupabaseService, useValue: supabase },
        { provide: PreparationsService, useValue: preparationsService },
        { provide: MemoriesService, useValue: memoriesService },
      ],
    }).compile();

    app = module.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('enforces Admin on preparation writes except Member task-status toggle', async () => {
    await request(app.getHttpServer())
      .get('/api/preparations?occasion_key=m1:2026:regular')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', FAMILY_ID)
      .expect(200);
    expect(preparationsService.list).toHaveBeenCalledWith(
      'member',
      'm1:2026:regular',
      FAMILY_ID,
    );

    const assigneesRes = await request(app.getHttpServer())
      .get('/api/preparations/assignees')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', FAMILY_ID)
      .expect(200);
    expect(assigneesRes.body).toHaveLength(2);
    expect(preparationsService.listAssignees).toHaveBeenCalledWith(
      'member',
      FAMILY_ID,
    );

    await request(app.getHttpServer())
      .patch(`/api/preparations/tasks/${TASK_ID}/status`)
      .set('Authorization', 'Bearer member')
      .set('x-family-id', FAMILY_ID)
      .send({ done: true })
      .expect(200);
    expect(preparationsService.updateTaskStatus).toHaveBeenCalledWith(
      'member',
      TASK_ID,
      { done: true },
      FAMILY_ID,
    );

    for (const [method, path] of [
      ['post', '/api/preparations/tasks'],
      ['patch', `/api/preparations/tasks/${TASK_ID}`],
      ['delete', `/api/preparations/tasks/${TASK_ID}`],
      ['post', '/api/preparations/households'],
      ['patch', '/api/preparations/households/h1'],
      ['delete', '/api/preparations/households/h1'],
    ]) {
      await request(app.getHttpServer())
        [method as 'post'](path)
        .set('Authorization', 'Bearer member')
        .send({ title: 'Blocked' })
        .expect(403);
    }

    await request(app.getHttpServer())
      .post('/api/preparations/tasks')
      .set('Authorization', 'Bearer admin')
      .set('x-family-id', FAMILY_ID)
      .send({ occasion_key: 'm1:2026:regular', title: 'Đặt hoa' })
      .expect(201);
    expect(preparationsService.createTask).toHaveBeenCalledWith(
      'admin',
      { occasion_key: 'm1:2026:regular', title: 'Đặt hoa' },
      FAMILY_ID,
    );
  });

  it('allows family Members to create/update/delete/like memories and forwards x-family-id', async () => {
    await request(app.getHttpServer())
      .get('/api/memories?occasion_key=Giỗ%20Tổ&page=1&limit=4')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', FAMILY_ID)
      .expect(200);
    expect(memoriesService.list).toHaveBeenCalledWith(
      'member',
      { occasionKey: 'Giỗ Tổ', page: '1', limit: '4' },
      FAMILY_ID,
    );

    await request(app.getHttpServer())
      .post('/api/memories')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', FAMILY_ID)
      .send({ occasionKey: 'Giỗ Tổ', title: 'Ký ức', content: 'Sum họp' })
      .expect(201);
    expect(memoriesService.create).toHaveBeenCalledWith(
      'member',
      { occasionKey: 'Giỗ Tổ', title: 'Ký ức', content: 'Sum họp' },
      FAMILY_ID,
    );

    await request(app.getHttpServer())
      .post(`/api/memories/${MEMORY_ID}/like`)
      .set('Authorization', 'Bearer member')
      .set('x-family-id', FAMILY_ID)
      .expect(201);
    expect(memoriesService.toggleLike).toHaveBeenCalledWith(
      'member',
      MEMORY_ID,
      FAMILY_ID,
    );

    await request(app.getHttpServer())
      .get('/api/memories')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', 'invalid')
      .expect(400);
  });
});
