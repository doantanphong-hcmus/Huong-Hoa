import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LocalDbService } from '../src/local-db/local-db.service.js';
import {
  addDaysIso,
  getVietnamDateIso,
} from '../src/v2/notifications/v2-notifications.service.js';

const DEMO_FAMILY_ID = '00000000-0000-4000-8000-000000000201';
const DEMO_OWNER_ID = '00000000-0000-4000-8000-000000000101';
const FREE_FAMILY_ID = '00000000-0000-4000-8000-000000000298';
const FOREIGN_PAID_FAMILY_ID = '00000000-0000-4000-8000-000000000297';

describe('Hương Hỏa v2 — S4-05 Reminders & Notifications (e2e)', () => {
  let app: INestApplication;
  let db: LocalDbService;
  let ownerToken = '';
  let memberToken = '';
  const todayIso = getVietnamDateIso();

  beforeAll(async () => {
    process.env.THROTTLE_DISABLED = 'true';
    process.env.LOCAL_DB_DIR = 'memory';
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = moduleRef.createNestApplication();
    await app.init();
    db = app.get(LocalDbService);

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

    // Seed 4 events: +7, +3, +1 (eligible) and +5 (ineligible)
    for (const [offset, title] of [
      [7, 'Giỗ Thử 7 Ngày'],
      [3, 'Giỗ Thử 3 Ngày'],
      [1, 'Giỗ Thử 1 Ngày'],
      [5, 'Giỗ Thử 5 Ngày'],
    ] as const) {
      const mainDate = addDaysIso(todayIso, offset);
      const eveDate = addDaysIso(mainDate, -1);
      const year = Number(mainDate.slice(0, 4));
      await db.query(
        `INSERT INTO public.memorial_events (
           family_id, lunar_year, solar_year, event_type, anniversary_kind, title,
           lunar_day, lunar_month, eve_solar_date, main_solar_date, status
         )
         VALUES ($1, $2, $2, 'individual', 'cat_ky', $3, 10, 10, $4, $5, 'preparing')`,
        [DEMO_FAMILY_ID, year, title, eveDate, mainDate],
      );
    }

    // Seed a FREE family owned by demo owner
    await db.query(
      `INSERT INTO public.families (id, slug, name, region_dialect, owner_user_id)
       VALUES ($1, 'nha-free-e2e', 'Nhà Free E2E', 'south', $2)
       ON CONFLICT (id) DO NOTHING`,
      [FREE_FAMILY_ID, DEMO_OWNER_ID],
    );
    await db.query(
      `INSERT INTO public.family_subscriptions (family_id, plan_code, status)
       VALUES ($1, 'FREE', 'free')
       ON CONFLICT (family_id) DO NOTHING`,
      [FREE_FAMILY_ID],
    );
    await db.query(
      `INSERT INTO public.family_memberships (family_id, user_id, role, status)
       VALUES ($1, $2, 'owner', 'active')
       ON CONFLICT (family_id, user_id) DO NOTHING`,
      [FREE_FAMILY_ID, DEMO_OWNER_ID],
    );

    // Seed a paid family where DEMO_MEMBER (conchau) is NOT a member
    await db.query(
      `INSERT INTO public.families (id, slug, name, region_dialect, owner_user_id)
       VALUES ($1, 'nha-paid-ngoai', 'Nhà Paid Ngoài', 'north', $2)
       ON CONFLICT (id) DO NOTHING`,
      [FOREIGN_PAID_FAMILY_ID, DEMO_OWNER_ID],
    );
    await db.query(
      `INSERT INTO public.family_subscriptions (family_id, plan_code, status)
       VALUES ($1, 'FAMILY_PRO', 'active')
       ON CONFLICT (family_id) DO NOTHING`,
      [FOREIGN_PAID_FAMILY_ID],
    );
    await db.query(
      `INSERT INTO public.family_memberships (family_id, user_id, role, status)
       VALUES ($1, $2, 'owner', 'active')
       ON CONFLICT (family_id, user_id) DO NOTHING`,
      [FOREIGN_PAID_FAMILY_ID, DEMO_OWNER_ID],
    );
  });

  afterAll(async () => {
    delete process.env.THROTTLE_DISABLED;
    await app?.close();
  });

  it('triggers 7/3/1-day reminders idempotently and manages read status & preferences', async () => {
    // 1. Trigger sweep first time -> 5 seeded members x 3 eligible events = 15 notifications
    const first = await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/reminders/trigger`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    expect(first.body.created).toBe(15);
    expect(first.body.skipped_duplicates).toBe(0);

    // 2. Trigger sweep second time -> 0 created, 15 skipped duplicates
    const second = await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/reminders/trigger`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(201);
    expect(second.body.created).toBe(0);
    expect(second.body.skipped_duplicates).toBe(15);

    // 3. List notifications for owner -> strictly 3 stages (7, 3, 1), never 5
    const listRes = await request(app.getHttpServer())
      .get(`/api/v2/notifications?family_id=${DEMO_FAMILY_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(listRes.body.notifications).toHaveLength(3);
    expect(listRes.body.unread_count).toBe(3);
    expect(listRes.body.email_reminders_entitled).toBe(true);
    expect(listRes.body.email_reminders_enabled).toBe(true);
    expect(
      listRes.body.notifications
        .map((n: { reminder_stage: number }) => n.reminder_stage)
        .sort((a: number, b: number) => a - b),
    ).toEqual([1, 3, 7]);

    // 4. Mark single notification as read
    const firstId = listRes.body.notifications[0].id as string;
    await request(app.getHttpServer())
      .patch(`/api/v2/notifications/${firstId}/read`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);

    const afterOneRead = await request(app.getHttpServer())
      .get(`/api/v2/notifications?family_id=${DEMO_FAMILY_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(afterOneRead.body.unread_count).toBe(2);

    // 5. Mark all remaining as read
    const readAllRes = await request(app.getHttpServer())
      .post('/api/v2/notifications/read-all')
      .set('Authorization', `Bearer ${ownerToken}`)
      .send({ family_id: DEMO_FAMILY_ID })
      .expect(201);
    expect(readAllRes.body.updated_count).toBe(2);

    const afterAllRead = await request(app.getHttpServer())
      .get(`/api/v2/notifications?family_id=${DEMO_FAMILY_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(afterAllRead.body.unread_count).toBe(0);

    // 6. Toggle email reminders preference off & back on
    const prefOff = await request(app.getHttpServer())
      .patch('/api/v2/notifications/preferences')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ email_reminders_enabled: false })
      .expect(200);
    expect(prefOff.body.email_reminders_enabled).toBe(false);

    const memberList = await request(app.getHttpServer())
      .get(`/api/v2/notifications?family_id=${DEMO_FAMILY_ID}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(memberList.body.email_reminders_enabled).toBe(false);

    await request(app.getHttpServer())
      .patch('/api/v2/notifications/preferences')
      .set('Authorization', `Bearer ${memberToken}`)
      .send({ email_reminders_enabled: true })
      .expect(200);
  });

  it('rejects member role and FREE plan family from triggering reminders', async () => {
    await request(app.getHttpServer())
      .post(`/api/v2/families/${DEMO_FAMILY_ID}/reminders/trigger`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(403);

    const freeRes = await request(app.getHttpServer())
      .post(`/api/v2/families/${FREE_FAMILY_ID}/reminders/trigger`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(403);
    expect(freeRes.body.code).toBe('FEATURE_NOT_IN_PLAN');

    // Prevent cross-family entitlement leakage via notifications endpoint
    const memberForeign = await request(app.getHttpServer())
      .get(`/api/v2/notifications?family_id=${FOREIGN_PAID_FAMILY_ID}`)
      .set('Authorization', `Bearer ${memberToken}`)
      .expect(200);
    expect(memberForeign.body.email_reminders_entitled).toBe(false);

    const ownerForeign = await request(app.getHttpServer())
      .get(`/api/v2/notifications?family_id=${FOREIGN_PAID_FAMILY_ID}`)
      .set('Authorization', `Bearer ${ownerToken}`)
      .expect(200);
    expect(ownerForeign.body.email_reminders_entitled).toBe(true);
  });
});
