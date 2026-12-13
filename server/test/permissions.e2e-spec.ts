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
import { AuthController } from '../src/auth/auth.controller.js';
import { AuthService } from '../src/auth/auth.service.js';
import { FamilyAccessGuard } from '../src/auth/family-access.guard.js';
import { AccountsController } from '../src/accounts/accounts.controller.js';
import { AccountsService } from '../src/accounts/accounts.service.js';
import { FamilyController } from '../src/family/family.controller.js';
import { FamilyService } from '../src/family/family.service.js';
import { SupabaseService } from '../src/supabase/supabase.service.js';

describe('S2-02 HTTP permissions (Supabase mocked, SQL tested separately)', () => {
  let app: INestApplication;
  const memberId = '00000000-0000-4000-8000-000000000002';
  const validFamilyId = '00000000-0000-4000-8000-000000000011';
  const foreignFamilyId = '00000000-0000-4000-8000-000000000099';
  let locked = false,
    role = 'Member',
    revoked = false;
  const createUser = vi.fn().mockResolvedValue({
    data: { user: { id: memberId, app_metadata: {} } },
    error: null,
  });
  const rpc = vi.fn(async (name: string, token: string, familyId?: string) => {
    if (name === 'revoke_family_session') {
      revoked = true;
      return { data: null, error: null };
    }
    if ((token === 'member' && locked) || revoked)
      return {
        data: null,
        error: {
          code: '42501',
          message: 'Tài khoản đã bị khóa hoặc phiên đã kết thúc.',
        },
      };
    if (name === 'get_family_access') {
      if (familyId === foreignFamilyId) {
        return {
          data: null,
          error: {
            code: '42501',
            message: 'Tài khoản chưa được cấp quyền vào gia đình.',
          },
        };
      }
      return {
        data: {
          role: token === 'admin' ? 'Admin' : role,
          family_owner_id: familyId ?? 'family',
        },
        error: null,
      };
    }
    if (token !== 'admin')
      return {
        data: null,
        error: {
          code: '42501',
          message: 'Chỉ Admin được thực hiện thao tác này.',
        },
      };
    return { data: [], error: null };
  });
  const writes = {
    saveMember: vi.fn().mockResolvedValue({ id: 'saved' }),
    setDeceasedHidden: vi.fn().mockResolvedValue({ ok: true }),
    loadFamily: vi.fn().mockResolvedValue([{ id: 'same-family' }]),
    loadMemorials: vi.fn().mockResolvedValue({ events: [], warnings: [] }),
    loadMemorialCalendars: vi.fn().mockResolvedValue({ members: [], calendars: [] }),
    uploadPortrait: vi.fn(),
  };
  beforeAll(async () => {
    const supabase = {
      createAnonClient: () => ({
        auth: {
          getUser: async (token: string) => ({
            data: {
              user:
                token === 'bad'
                  ? null
                  : {
                      id: token,
                      email: token + '@example.com',
                      user_metadata: {},
                      app_metadata: { hh_must_change_password: token === 'fresh' },
                    },
            },
            error: token === 'bad' ? { message: 'Invalid token' } : null,
          }),
        },
      }),
      createUserClient: (token: string, familyId?: string) => ({
        rpc: (name: string) => rpc(name, token, familyId),
        auth: {
          admin: { signOut: vi.fn().mockResolvedValue({ error: null }) },
        },
      }),
      createAdminClient: () => ({
        auth: { admin: { createUser } },
      }),
    };
    const module = await Test.createTestingModule({
      controllers: [
        FamilyController,
        AccountsController,
        AuthController,
      ],
      providers: [
        AuthService,
        FamilyAccessGuard,
        Reflector,
        AccountsService,
        { provide: SupabaseService, useValue: supabase },
        { provide: FamilyService, useValue: writes },
      ],
    }).compile();
    app = module.createNestApplication();
    await app.init();
  });
  afterAll(async () => {
    await app.close();
  });
  beforeEach(() => {
    locked = false;
    role = 'Member';
    revoked = false;
    vi.clearAllMocks();
  });
  it('requires a valid bearer token', async () => {
    await request(app.getHttpServer()).get('/api/family').expect(401);
    await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer bad')
      .expect(401);
  });
  it('allows Member to read but denies every original-data write and administration', async () => {
    await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer member')
      .expect(200);
    for (const [method, path] of [
      ['post', '/api/family/members'],
      ['patch', '/api/family/members/id/visibility'],
      ['post', '/api/family/portraits'],
      ['get', '/api/accounts'],
    ]) {
      await request(app.getHttpServer())
        [method as 'get'](path)
        .set('Authorization', 'Bearer member')
        .send({ role: 'Admin', hidden: true })
        .expect(403);
    }
    expect(writes.saveMember).not.toHaveBeenCalled();
    expect(writes.setDeceasedHidden).not.toHaveBeenCalled();
  });
  it.each(['year=2026', 'years=2026,2027'])('protects the memorial GET with the family controller guard (%s)', async (query) => {
    await request(app.getHttpServer())
      .get('/api/family/memorials?' + query)
      .expect(401);
    await request(app.getHttpServer())
      .get('/api/family/memorials?' + query)
      .set('Authorization', 'Bearer member')
      .expect(200);
    locked = true;
    await request(app.getHttpServer())
      .get('/api/family/memorials?' + query)
      .set('Authorization', 'Bearer member')
      .expect(403);
  });

  it('allows Admin writes and account list', async () => {
    await request(app.getHttpServer())
      .post('/api/family/members')
      .set('Authorization', 'Bearer admin')
      .send({ name: 'Test' })
      .expect(201);
    await request(app.getHttpServer())
      .get('/api/accounts')
      .set('Authorization', 'Bearer admin')
      .expect(200);
    expect(writes.saveMember).toHaveBeenCalledWith(
      'admin',
      { name: 'Test' },
      undefined,
    );
  });
  it('forwards valid x-family-id and rejects invalid or unauthorized x-family-id headers', async () => {
    await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', validFamilyId)
      .expect(200);
    expect(writes.loadFamily).toHaveBeenCalledWith('member', validFamilyId);

    await request(app.getHttpServer())
      .post('/api/family/members')
      .set('Authorization', 'Bearer admin')
      .set('x-family-id', validFamilyId)
      .send({ name: 'Scoped' })
      .expect(201);
    expect(writes.saveMember).toHaveBeenCalledWith(
      'admin',
      { name: 'Scoped' },
      validFamilyId,
    );

    await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', foreignFamilyId)
      .expect(403);

    await request(app.getHttpServer())
      .post('/api/family/members')
      .set('Authorization', 'Bearer admin')
      .set('x-family-id', 'not-a-uuid')
      .send({ name: 'Bad' })
      .expect(400);
  });
  it('checks current role and lock status even for an existing token', async () => {
    role = 'Admin';
    await request(app.getHttpServer())
      .post('/api/family/members')
      .set('Authorization', 'Bearer member')
      .send({})
      .expect(201);
    role = 'Member';
    await request(app.getHttpServer())
      .post('/api/family/members')
      .set('Authorization', 'Bearer member')
      .send({})
      .expect(403);
    locked = true;
    const result = await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer member')
      .expect(403);
    expect(result.body.code).toBe('ACCESS_REVOKED');
  });
  it('revokes the app session on logout', async () => {
    await request(app.getHttpServer())
      .post('/api/auth/logout')
      .set('Authorization', 'Bearer member')
      .expect(201);
    await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer member')
      .expect(403);
  });
  it('creates a Member with a temp password shown once to the Admin', async () => {
    const result = await request(app.getHttpServer())
      .post('/api/accounts')
      .set('Authorization', 'Bearer admin')
      .send({ full_name: 'Member', email: 'member@example.com' })
      .expect(201);
    expect(createUser).toHaveBeenCalledWith(
      expect.objectContaining({
        email_confirm: true,
        app_metadata: { hh_setup_family: 'family', hh_must_change_password: true },
      }),
    );
    expect(result.body).toMatchObject({ ok: true, created: true });
    expect(result.body.temp_password).toMatch(/^.{4}-.{4}-.{4}$/);
  });
  it('blocks Member from creating an Auth user', async () => {
    await request(app.getHttpServer())
      .post('/api/accounts')
      .set('Authorization', 'Bearer member')
      .send({ full_name: 'Member', email: 'member@example.com' })
      .expect(403);
    expect(createUser).not.toHaveBeenCalled();
  });
  it('blocks family data until the temp password is changed, and rejects a malformed family id', async () => {
    const blocked = await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer fresh')
      .expect(403);
    expect(blocked.body.code).toBe('PASSWORD_CHANGE_REQUIRED');
    await request(app.getHttpServer())
      .get('/api/family')
      .set('Authorization', 'Bearer member')
      .set('x-family-id', "x' or 1=1")
      .expect(400);
  });
  it('rejects invalid role, password and account identifiers', async () => {
    await request(app.getHttpServer())
      .post('/api/accounts')
      .set('Authorization', 'Bearer admin')
      .send({
        full_name: 'Member',
        email: 'member@example.com',
        role: 'Owner',
      })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/api/accounts/not-a-uuid')
      .set('Authorization', 'Bearer admin')
      .send({ role: 'Admin' })
      .expect(400);
    await request(app.getHttpServer())
      .patch('/api/accounts/' + memberId)
      .set('Authorization', 'Bearer admin')
      .send({ role: 'owner' })
      .expect(400);
    expect(createUser).not.toHaveBeenCalled();
  });
});
