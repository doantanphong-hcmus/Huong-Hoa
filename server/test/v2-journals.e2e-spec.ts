import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LocalDbService } from '../src/local-db/local-db.service.js';

const FAMILY = '00000000-0000-4000-8000-000000000201';

describe('S4-04 memorial journals', () => {
  let app: INestApplication, db: LocalDbService, eventId: string;
  const tokens: Record<string, string> = {};
  const oldDb = process.env.LOCAL_DB_DIR,
    oldThrottle = process.env.THROTTLE_DISABLED;
  const base = `/api/v2/families/${FAMILY}`;
  const input = { summary: 'Đủ mâm', recommended_trays_next_year: 5 };
  const get = (path: string, role = 'owner') =>
    request(app.getHttpServer())
      .get(base + path)
      .set('Authorization', `Bearer ${tokens[role]}`);
  const put = (body: object, role = 'owner') =>
    request(app.getHttpServer())
      .put(`${base}/events/${eventId}/journal`)
      .set('Authorization', `Bearer ${tokens[role]}`)
      .send(body);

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
        'SELECT id FROM public.memorial_events WHERE family_id=$1 AND is_locked_history=false ORDER BY id LIMIT 1',
        [FAMILY],
      )
    ).rows[0].id;
    await db.query('DELETE FROM public.memorial_journals WHERE event_id=$1', [
      eventId,
    ]);
    await db.query(
      "UPDATE public.memorial_events SET status='completed' WHERE id=$1",
      [eventId],
    );
  });
  afterAll(async () => {
    await app?.close();
    if (oldDb === undefined) delete process.env.LOCAL_DB_DIR;
    else process.env.LOCAL_DB_DIR = oldDb;
    if (oldThrottle === undefined) delete process.env.THROTTLE_DISABLED;
    else process.env.THROTTLE_DISABLED = oldThrottle;
  });

  it('phân quyền, niêm phong và gợi ý', async () => {
    await put(input, 'member').expect(403);
    await put(input, 'editor').expect(200);
    await put({ ...input, is_sealed: true }, 'editor').expect(200);
    const sealed = await put(input, 'editor').expect(403);
    expect(sealed.body.code).toBe('JOURNAL_SEALED');
    const res = await get(
      `/journal-suggestion?source_event_id=${eventId}`,
      'member',
    ).expect(200);
    expect(res.body.suggestion.recommended_trays_next_year).toBe(5);
    await put(input, 'owner').expect(200);
  });
});
