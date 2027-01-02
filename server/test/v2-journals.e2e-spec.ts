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

  it('phân quyền, niêm phong, giữ nguyên trạng thái niêm phong và gợi ý', async () => {
    const memberDenied = await put(input, 'member').expect(403);
    expect(memberDenied.body.code).toBe('INSUFFICIENT_ROLE');

    await put(input, 'editor').expect(200);
    await put({ ...input, is_sealed: true }, 'editor').expect(200);
    const sealed = await put(input, 'editor').expect(403);
    expect(sealed.body.code).toBe('JOURNAL_SEALED');

    const res = await get(
      `/journal-suggestion?source_event_id=${eventId}`,
      'member',
    ).expect(200);
    expect(res.body.suggestion.recommended_trays_next_year).toBe(5);

    const emptySuggestion = await get('/journal-suggestion', 'member').expect(
      200,
    );
    expect(emptySuggestion.body.suggestion).toBeNull();

    const subjectRow = (
      await db.query<{ member_id: string }>(
        'SELECT member_id FROM public.memorial_event_subjects WHERE event_id=$1 AND family_id=$2 LIMIT 1',
        [eventId, FAMILY],
      )
    ).rows[0];
    if (subjectRow) {
      const byMember = await get(
        `/journal-suggestion?member_ids=${subjectRow.member_id}`,
        'member',
      ).expect(200);
      expect(byMember.body.suggestion.event_id).toBe(eventId);
    }

    // owner sửa mà không gửi is_sealed -> vẫn giữ trạng thái niêm phong
    const ownerEdit = await put(
      { summary: 'Cập nhật bởi trưởng tộc', recommended_trays_next_year: 6 },
      'owner',
    ).expect(200);
    expect(ownerEdit.body.journal.is_sealed).toBe(true);
    await put(input, 'editor').expect(403);

    // owner gửi is_sealed: false -> mở niêm phong để editor sửa được
    const unsealed = await put(
      { summary: 'Mở niêm phong', is_sealed: false },
      'owner',
    ).expect(200);
    expect(unsealed.body.journal.is_sealed).toBe(false);
    await put(input, 'editor').expect(200);
  });

  it('kiểm tra dữ liệu nhập và chặn xóa dịp giỗ đã có đúc kết', async () => {
    const emptySummary = await put({ summary: '   ' }, 'editor').expect(400);
    expect(emptySummary.body.code).toBe('INVALID_FIELD');

    const negTrays = await put(
      { summary: 'Đủ', recommended_trays_next_year: -1 },
      'editor',
    ).expect(400);
    expect(negTrays.body.code).toBe('INVALID_FIELD');

    const badSeal = await put(
      { summary: 'Đủ', is_sealed: 'yes' },
      'editor',
    ).expect(400);
    expect(badSeal.body.code).toBe('INVALID_FIELD');

    // Gỡ bản ghi thu chi (nếu có) trên eventId để chắc chắn đụng đúng nhánh EVENT_HAS_JOURNAL
    await db.query(
      'DELETE FROM public.memorial_finances WHERE event_id=$1 AND family_id=$2',
      [eventId, FAMILY],
    );
    const del = await request(app.getHttpServer())
      .delete(`${base}/events/${eventId}`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(409);
    expect(del.body.code).toBe('EVENT_HAS_JOURNAL');
  });

  it('chặn sự kiện planned, tôn trọng is_locked_history và cô lập gia đình', async () => {
    const plannedId = '44444444-4444-4000-8000-000000000001';
    await db.query(
      `INSERT INTO public.memorial_events
         (id, family_id, lunar_year, solar_year, event_type, anniversary_kind,
          title, eve_solar_date, main_solar_date, status, is_locked_history)
       VALUES ($1, $2, 2027, 2027, 'clan_holiday', 'holiday',
               'Lễ thử nghiệm', '2027-05-01', '2027-05-02', 'planned', false)`,
      [plannedId, FAMILY],
    );
    const notReady = await request(app.getHttpServer())
      .put(`${base}/events/${plannedId}/journal`)
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send(input)
      .expect(409);
    expect(notReady.body.code).toBe('EVENT_NOT_READY');

    await db.query(
      "UPDATE public.memorial_events SET status='completed', is_locked_history=true WHERE id=$1",
      [plannedId],
    );
    const lockedEditor = await request(app.getHttpServer())
      .put(`${base}/events/${plannedId}/journal`)
      .set('Authorization', `Bearer ${tokens.editor}`)
      .send(input)
      .expect(403);
    expect(lockedEditor.body.code).toBe('JOURNAL_SEALED');

    await request(app.getHttpServer())
      .put(`${base}/events/${plannedId}/journal`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .send(input)
      .expect(200);

    const foreignFamily = '99999999-9999-4999-8999-999999999999';
    const cross = await request(app.getHttpServer())
      .get(`/api/v2/families/${foreignFamily}/events/${eventId}/journal`)
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(403);
    expect(cross.body.code).toBe('ACCESS_REVOKED');
  });
});
