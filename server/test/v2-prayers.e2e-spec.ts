import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LocalDbService } from '../src/local-db/local-db.service.js';

const FAMILY = '00000000-0000-4000-8000-000000000201';
const SYSTEM = '20000000-0000-4000-8000-000000000001';

describe('S4-02 prayer templates', () => {
  let app: INestApplication, db: LocalDbService, eventId: string;
  const tokens: Record<string, string> = {};
  const oldDb = process.env.LOCAL_DB_DIR,
    oldThrottle = process.env.THROTTLE_DISABLED;
  const base = `/api/v2/families/${FAMILY}`;
  const input = {
    ritual_kind: 'cat_ky',
    region_dialect: 'south',
    title: 'Bài của nhà',
    body_template: 'Gia đình {{family_name}}',
  };
  const call = (
    method: 'get' | 'post' | 'patch' | 'delete',
    path: string,
    role = 'owner',
  ) =>
    request(app.getHttpServer())
      [method](base + path)
      .set('Authorization', `Bearer ${tokens[role]}`);

  beforeAll(async () => {
    process.env.LOCAL_DB_DIR = 'memory';
    process.env.THROTTLE_DISABLED = 'true';
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    await app.init();
    db = module.get(LocalDbService);
    for (const [role, email] of Object.entries({
      owner: 'truongho',
      editor: 'bientap',
      member: 'conchau',
    })) {
      const login = await request(app.getHttpServer())
        .post('/api/v2/auth/login')
        .send({ email: `${email}@huonghoa.local`, password: 'HuongHoa@2026' })
        .expect(201);
      tokens[role] = login.body.session.access_token;
    }
    eventId = (
      await db.query<{ id: string }>(
        'SELECT id FROM public.memorial_events WHERE family_id=$1 ORDER BY id LIMIT 1',
        [FAMILY],
      )
    ).rows[0].id;
  });
  afterAll(async () => {
    await app?.close();
    if (oldDb === undefined) delete process.env.LOCAL_DB_DIR;
    else process.env.LOCAL_DB_DIR = oldDb;
    if (oldThrottle === undefined) delete process.env.THROTTLE_DISABLED;
    else process.env.THROTTLE_DISABLED = oldThrottle;
  });

  it('member chỉ được đọc và điền mẫu', async () => {
    await call('get', '/prayer-templates', 'member').expect(200);
    await call('post', '/prayer-templates', 'member').send(input).expect(403);
    const res = await call(
      'get',
      `/events/${eventId}/prayers/${SYSTEM}`,
      'member',
    ).expect(200);
    expect(res.body.text).not.toContain('{{');
  });

  it('editor thêm, sửa, xóa mẫu riêng', async () => {
    const created = await call('post', '/prayer-templates', 'editor')
      .send(input)
      .expect(201);
    const path = `/prayer-templates/${created.body.template.id}`;
    await call('patch', path, 'editor')
      .send({ ...input, title: 'Đã sửa' })
      .expect(200);
    await call('delete', path, 'editor').expect(200);
  });

  it('không sửa được mẫu hệ thống và mẫu gia đình khác', async () => {
    await call('delete', `/prayer-templates/${SYSTEM}`).expect(404);
    const other = '30000000-0000-4000-8000-000000000001';
    await db.query(
      `INSERT INTO public.families (id,slug,name,owner_user_id)
       VALUES ($1,'gia-dinh-khac','Gia đình khác','00000000-0000-4000-8000-000000000101')`,
      [other],
    );
    const foreign = (
      await db.query<{ id: string }>(
        `INSERT INTO public.ritual_prayer_templates (family_id,ritual_kind,title,body_template)
         VALUES ($1,'cat_ky','Riêng','x') RETURNING id`,
        [other],
      )
    ).rows[0].id;
    await call('get', `/events/${eventId}/prayers/${foreign}`).expect(404);
    await call('patch', `/prayer-templates/${foreign}`).send(input).expect(404);
    const list = await call('get', '/prayer-templates').expect(200);
    expect(list.body.templates.map((t: { id: string }) => t.id)).not.toContain(
      foreign,
    );
  });

  it('lọc theo loại lễ, vùng miền và từ chối bộ lọc sai', async () => {
    const filtered = await call(
      'get',
      '/prayer-templates?ritual_kind=tien_thuong&region_dialect=south',
      'member',
    ).expect(200);
    const ids = filtered.body.templates.map((t: { id: string }) => t.id);
    expect(ids).toContain('20000000-0000-4000-8000-000000000002');
    expect(ids).not.toContain(SYSTEM);

    const invalid = await call(
      'get',
      '/prayer-templates?ritual_kind=invalid',
      'member',
    ).expect(400);
    expect(invalid.body.code).toBe('INVALID_FILTER');
  });

  it('điền mẫu tiên thường và chặn sự kiện không thuộc gia đình', async () => {
    const eve = await call(
      'get',
      `/events/${eventId}/prayers/20000000-0000-4000-8000-000000000002`,
      'member',
    ).expect(200);
    expect(eve.body.text).not.toContain('{{');

    const missing = await call(
      'get',
      `/events/99999999-9999-4999-8999-999999999999/prayers/${SYSTEM}`,
      'member',
    ).expect(404);
    expect(missing.body.code).toBe('EVENT_NOT_FOUND');
  });

  it('gói FREE bị chặn', async () => {
    await db.query(
      "UPDATE public.family_subscriptions SET plan_code='FREE' WHERE family_id=$1",
      [FAMILY],
    );
    const res = await call('get', '/prayer-templates').expect(403);
    expect(res.body.code).toBe('FEATURE_REQUIRED');
  });
});
