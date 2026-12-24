import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';

const DEMO_FAMILY_ID = '00000000-0000-4000-8000-000000000201';
const SOUTH_TEMPLATE_ID = '10000000-0000-4000-8000-000000000001';

describe('Hương Hỏa v2 — Phase 3 (Events, Menus, Tasks, RSVP & ICS)', () => {
  let app: INestApplication;
  let ownerToken = '';
  let memberToken = '';
  let createdEventId = '';
  let rsvpToken = '';
  let rsvpLinkId = '';

  beforeAll(async () => {
    process.env.THROTTLE_DISABLED = 'true';
    process.env.LOCAL_DB_DIR = 'memory';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();

    const ownerLogin = await request(app.getHttpServer())
      .post('/api/v2/auth/login')
      .send({ email: 'truongho@huonghoa.local', password: 'HuongHoa@2026' })
      .expect(201);
    ownerToken = ownerLogin.body.session.access_token;

    const memberLogin = await request(app.getHttpServer())
      .post('/api/v2/auth/login')
      .send({ email: 'conchau@huonghoa.local', password: 'HuongHoa@2026' })
      .expect(201);
    memberToken = memberLogin.body.session.access_token;
  });

  afterAll(async () => {
    delete process.env.THROTTLE_DISABLED;
    await app?.close();
  });

  it('lists seeded 2026 events + remaining suggestions, creates individual event with template & favorite foods, and enforces QD-07 check', async () => {
    const listRes = await request(app.getHttpServer())
      .get(`/api/v2/families/${DEMO_FAMILY_ID}/events?year=2026`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    expect(listRes.body.features.joint_memorials).toBe(true);
    expect(listRes.body.features.rsvp_links).toBe(true);
    expect(listRes.body.events.length).toBeGreaterThanOrEqual(2);
    expect(listRes.body.suggestions.length).toBeGreaterThanOrEqual(3);

    const first = listRes.body.suggestions[0];
    const createRes = await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/events`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        event_type: 'individual',
        anniversary_kind: first.anniversary_kind,
        title: first.title,
        lunar_day: first.lunar_day,
        lunar_month: first.lunar_month,
        lunar_year: first.lunar_year,
        is_lunar_leap: first.is_lunar_leap,
        main_solar_date: first.main_solar_date,
        location_name: 'Nhà thờ Chi 2 Họ Đoàn',
        offering_trays: 2,
        banquet_trays: 3,
        subjects: [
          {
            member_id: first.member_id,
            lunar_year: first.lunar_year,
            lunar_month_kind: first.lunar_month_kind,
          },
        ],
        task_template_id: SOUTH_TEMPLATE_ID,
        include_favorite_foods: true,
      })
      .expect(201);

    createdEventId = createRes.body.event.id;
    expect(createRes.body.tasks.length).toBe(7);
    expect(createRes.body.subjects.length).toBe(1);

    // QD-07: duplicate memorial for same ancestor in same lunar year must be rejected with 409
    const dupRes = await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/events`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        event_type: 'individual',
        title: `${first.title} (trùng)`,
        main_solar_date: first.main_solar_date,
        lunar_year: first.lunar_year,
        subjects: [
          {
            member_id: first.member_id,
            lunar_year: first.lunar_year,
            lunar_month_kind: first.lunar_month_kind,
          },
        ],
      })
      .expect(409);
    expect(dupRes.body.code).toBe('DUPLICATE_MEMORIAL_SUBJECT');
  });

  it('creates a Joint Memorial (Giỗ ghép) combining 2 remaining suggestions', async () => {
    const listRes = await request(app.getHttpServer())
      .get(`/api/v2/families/${DEMO_FAMILY_ID}/events?year=2026`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const [s1, s2] = listRes.body.suggestions;
    expect(s1).toBeDefined();
    expect(s2).toBeDefined();

    const jointRes = await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/events`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({
        event_type: 'joint',
        title: `Giỗ ghép · ${s1.member_name} & ${s2.member_name}`,
        main_solar_date: s1.main_solar_date,
        lunar_year: s1.lunar_year,
        subjects: [
          {
            member_id: s1.member_id,
            lunar_year: s1.lunar_year,
            lunar_month_kind: s1.lunar_month_kind,
          },
          {
            member_id: s2.member_id,
            lunar_year: s2.lunar_year,
            lunar_month_kind: s2.lunar_month_kind,
          },
        ],
      })
      .expect(201);

    expect(jointRes.body.event.event_type).toBe('joint');
    expect(jointRes.body.event.anniversary_kind).toBe('hiep_ky');
    expect(jointRes.body.subjects.length).toBe(2);
  });

  it('enforces QD-08 task due_date <= main_solar_date and allows Member to self-claim and finish a task', async () => {
    const detail = await request(app.getHttpServer())
      .get(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const mainDate: string = detail.body.event.main_solar_date;
    const futureYear = Number(mainDate.slice(0, 4)) + 1;
    const badDue = `${futureYear}-12-31`;

    // QD-08 rejection
    const badTask = await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}/tasks`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ title: 'Việc sai hạn', category: 'altar', due_date: badDue })
      .expect(400);
    expect(badTask.body.code).toBe('TASK_DUE_AFTER_EVENT');

    // Member self-claims first unassigned task and marks done
    const firstTaskId: string = detail.body.tasks[0].id;
    const claimRes = await request(app.getHttpServer())
      .patch(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}/tasks/${firstTaskId}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ claim: true, status: 'done' })
      .expect(200);

    expect(claimRes.body.task.status).toBe('done');
    expect(claimRes.body.task.assigned_to).toBeTruthy();
  });

  it('supports menus, public Zalo RSVP link with remote tribute, tray suggestion, and revocation', async () => {
    await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}/menus`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ tray_type: 'banquet', dish_name: 'Gỏi ngó sen tôm thịt', quantity_note: '2 đĩa' })
      .expect(201);

    const linkRes = await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}/invite-links`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ label: 'Mời Zalo nhóm họ' })
      .expect(201);

    rsvpToken = linkRes.body.link.token;
    rsvpLinkId = linkRes.body.link.id;
    expect(linkRes.body.link.share_path).toBe(`/rsvp/${rsvpToken}`);

    // Public GET without Authorization header
    const pubGet = await request(app.getHttpServer())
      .get(`/api/v2/rsvp/${rsvpToken}`)
      .expect(200);
    expect(pubGet.body.event.title).toBeTruthy();

    // Public POST guest RSVP + remote tribute
    const pubPost = await request(app.getHttpServer())
      .post(`/api/v2/rsvp/${rsvpToken}`)
      .send({
        household_name: 'Gia đình chú Tư ở Cần Thơ',
        rsvp_status: 'confirmed',
        guest_count: 12,
        remote_tribute_message: 'Kính dâng nén hương thơm tưởng nhớ ông bà.',
      })
      .expect(201);
    expect(pubPost.body.saved).toBe(true);

    // Check suggested_banquet_trays = ceil(12 / 10) = 2
    const detailAfter = await request(app.getHttpServer())
      .get(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(detailAfter.body.event.suggested_banquet_trays).toBe(2);
    expect(detailAfter.body.rsvps.some((r: { responded_via: string }) => r.responded_via === 'guest_link')).toBe(true);

    // Revoke link -> public GET returns 410
    await request(app.getHttpServer())
      .delete(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}/invite-links/${rsvpLinkId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const revokedRes = await request(app.getHttpServer())
      .get(`/api/v2/rsvp/${rsvpToken}`)
      .expect(410);
    expect(revokedRes.body.code).toBe('INVITE_LINK_REVOKED');
  });

  it('exports upgraded RFC 5545 .ics calendar and links family memories to the event', async () => {
    const icsRes = await request(app.getHttpServer())
      .get(`/api/v2/families/${DEMO_FAMILY_ID}/events.ics?year=2026`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(icsRes.text).toContain('BEGIN:VCALENDAR');
    expect(icsRes.text).toContain('Nhà thờ Chi 2 Họ Đoàn');
    expect(icsRes.text).toContain('END:VCALENDAR');

    // Post a memory linked directly to createdEventId
    await request(app.getHttpServer())
      .post('/api/v2/workspace/memories')
      .set('Authorization', `Bearer ${ownerToken}`)
      .set('x-family-id', DEMO_FAMILY_ID)
      .send({
        occasionKey: createdEventId,
        title: 'Ảnh mâm cúng Tiên thường 2026',
        content: 'Cả nhà quây quần gói bánh tét.',
        media: [],
      })
      .expect(201);

    const detail = await request(app.getHttpServer())
      .get(`/api/v2/families/${DEMO_FAMILY_ID}/events/${createdEventId}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(detail.body.memories.length).toBe(1);
    expect(detail.body.memories[0].title).toBe('Ảnh mâm cúng Tiên thường 2026');
  });
});
