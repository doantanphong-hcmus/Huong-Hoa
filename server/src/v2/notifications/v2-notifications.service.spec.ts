import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest';
import { LocalDbService } from '../../local-db/local-db.service.js';
import type { V2MailService } from '../mail/v2-mail.service.js';
import {
  addDaysIso,
  buildReminderDedupKey,
  diffCalendarDays,
  getVietnamDateIso,
  V2NotificationsService,
} from './v2-notifications.service.js';

const DEMO_FAMILY_ID = '00000000-0000-4000-8000-000000000201';
const DEMO_OWNER_ID = '00000000-0000-4000-8000-000000000101';
const DEMO_MEMBER_ID = '00000000-0000-4000-8000-000000000102';
const FREE_FAMILY_ID = '00000000-0000-4000-8000-000000000299';

async function insertEvent(
  db: LocalDbService,
  params: {
    familyId: string;
    title: string;
    mainDate: string;
    status?: string;
  },
): Promise<string> {
  const eveDate = addDaysIso(params.mainDate, -1);
  const year = Number(params.mainDate.slice(0, 4));
  const res = await db.query<{ id: string }>(
    `INSERT INTO public.memorial_events (
       family_id, lunar_year, solar_year, event_type, anniversary_kind, title,
       lunar_day, lunar_month, eve_solar_date, main_solar_date, status
     )
     VALUES ($1, $2, $2, 'individual', 'cat_ky', $3, 15, 8, $4, $5, $6)
     RETURNING id`,
    [
      params.familyId,
      year,
      params.title,
      eveDate,
      params.mainDate,
      params.status ?? 'preparing',
    ],
  );
  return res.rows[0].id;
}

describe('V2NotificationsService (S4-05)', () => {
  let db: LocalDbService;
  const sendMemorialReminderEmail = vi.fn().mockResolvedValue({
    sent: true,
    provider: 'smtp' as const,
  });
  const mailMock = {
    getPublicAppUrl: () => 'http://localhost:5173',
    sendMemorialReminderEmail,
  } as unknown as V2MailService;

  beforeAll(async () => {
    process.env.LOCAL_DB_DIR = 'memory';
    db = new LocalDbService();
    await db.onModuleInit();

    // Seed a FREE family owned by DEMO_OWNER_ID to verify plan gating
    await db.query(
      `INSERT INTO public.families (id, slug, name, region_dialect, owner_user_id)
       VALUES ($1, 'nha-free-test', 'Nhà Free Test', 'south', $2)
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
  });

  afterAll(async () => {
    await db.onModuleDestroy();
  });

  it('computes Vietnam dates, day diffs across midnight/leap years, and dedup keys', () => {
    // 2026-12-22 18:30 UTC is 2026-12-23 01:30 ICT (UTC+7)
    expect(getVietnamDateIso(new Date('2026-12-22T18:30:00Z'))).toBe('2026-12-23');
    expect(getVietnamDateIso(new Date('2026-12-22T16:59:59Z'))).toBe('2026-12-22');
    expect(addDaysIso('2024-02-28', 1)).toBe('2024-02-29');
    expect(addDaysIso('2026-12-30', 3)).toBe('2027-01-02');
    expect(diffCalendarDays('2026-12-23', '2026-12-30')).toBe(7);
    expect(diffCalendarDays('2026-12-23', '2026-12-24')).toBe(1);
    expect(buildReminderDedupKey('u1', 'e1', 7)).toBe('memorial_reminder:u1:e1:7');
  });

  it('creates reminders only for 7/3/1-day active events, skips FREE plan & opted-out users, and deduplicates across restarts', async () => {
    sendMemorialReminderEmail.mockClear();
    const fixedNow = new Date('2027-05-10T03:00:00Z'); // 2027-05-10 10:00 ICT
    const todayIso = getVietnamDateIso(fixedNow);

    // Eligible events on FAMILY_PRO demo family
    const ev7 = await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Cụ Bảy Ngày', mainDate: addDaysIso(todayIso, 7) });
    const ev3 = await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Cụ Ba Ngày', mainDate: addDaysIso(todayIso, 3) });
    const ev1 = await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Cụ Một Ngày', mainDate: addDaysIso(todayIso, 1) });

    // Non-eligible dates / statuses
    await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Hôm Nay', mainDate: todayIso });
    await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Hai Ngày', mainDate: addDaysIso(todayIso, 2) });
    await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Bốn Ngày', mainDate: addDaysIso(todayIso, 4) });
    await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Tám Ngày', mainDate: addDaysIso(todayIso, 8) });
    await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Đã Xong', mainDate: addDaysIso(todayIso, 3), status: 'completed' });
    await insertEvent(db, { familyId: DEMO_FAMILY_ID, title: 'Giỗ Đã Hủy', mainDate: addDaysIso(todayIso, 1), status: 'cancelled' });

    // FREE plan family event (must be blocked by features.email_reminders = false)
    await insertEvent(db, { familyId: FREE_FAMILY_ID, title: 'Giỗ Gói Free', mainDate: addDaysIso(todayIso, 3) });

    // Opt out DEMO_MEMBER_ID from email reminders
    await db.query(
      'UPDATE public.user_profiles SET email_reminders_enabled = false WHERE id = $1',
      [DEMO_MEMBER_ID],
    );

    const svc1 = new V2NotificationsService(db, mailMock);
    const first = await svc1.runReminderSweep({ now: fixedNow });

    // 4 active opted-in members (5 seeded - 1 opted out) x 3 eligible events = 12
    expect(first.reference_date).toBe(todayIso);
    expect(first.created).toBe(12);
    expect(first.skipped_duplicates).toBe(0);
    expect(first.emails_sent).toBe(12);
    expect(sendMemorialReminderEmail).toHaveBeenCalledTimes(12);

    const ownerNotifs = await svc1.listNotifications(DEMO_OWNER_ID, DEMO_FAMILY_ID, 20);
    const cmp = (a: string | null, b: string | null) => String(a ?? '').localeCompare(String(b ?? ''));
    const ownerEventIds = ownerNotifs.notifications.map((n) => n.event_id).sort(cmp);
    expect(ownerEventIds).toEqual([ev1, ev3, ev7].sort(cmp));
    expect(ownerNotifs.email_reminders_entitled).toBe(true);

    const memberNotifs = await svc1.listNotifications(DEMO_MEMBER_ID, DEMO_FAMILY_ID, 20);
    expect(memberNotifs.notifications).toHaveLength(0);
    expect(memberNotifs.email_reminders_enabled).toBe(false);

    // Simulate server restart with a fresh service instance over the same DB
    sendMemorialReminderEmail.mockClear();
    const svc2 = new V2NotificationsService(db, mailMock);
    const second = await svc2.runReminderSweep({ now: fixedNow });
    expect(second.created).toBe(0);
    expect(second.skipped_duplicates).toBe(12);
    expect(second.emails_sent).toBe(0);
    expect(sendMemorialReminderEmail).not.toHaveBeenCalled();

    // Restore member opt-in
    await db.query(
      'UPDATE public.user_profiles SET email_reminders_enabled = true WHERE id = $1',
      [DEMO_MEMBER_ID],
    );
  });

  it('continues delivering reminders when one email fails and hides entitlements from non-members', async () => {
    const partialNow = new Date('2027-08-10T03:00:00Z'); // 2027-08-10 10:00 ICT
    const todayIso = getVietnamDateIso(partialNow);
    const evId = await insertEvent(db, {
      familyId: DEMO_FAMILY_ID,
      title: 'Giỗ Thử Lỗi Gửi Mail Một Phần',
      mainDate: addDaysIso(todayIso, 3),
    });

    const failingMail = vi
      .fn()
      .mockRejectedValueOnce(new Error('SMTP timeout'))
      .mockResolvedValue({ sent: true, provider: 'smtp' as const });
    const svc = new V2NotificationsService(db, {
      getPublicAppUrl: () => 'http://localhost:5173',
      sendMemorialReminderEmail: failingMail,
    } as unknown as V2MailService);

    const summary = await svc.runReminderSweep({
      now: partialNow,
      familyId: DEMO_FAMILY_ID,
    });
    // 5 active seeded members: 1 throws -> fallback console, 4 succeed
    expect(summary.created).toBe(5);
    expect(summary.console_fallbacks).toBe(1);
    expect(summary.emails_sent).toBe(4);
    expect(failingMail).toHaveBeenCalledTimes(5);

    const failedRows = (
      await db.query<{ email_sent: boolean; email_provider: string | null }>(
        `SELECT email_sent, email_provider FROM public.notifications
         WHERE event_id = $1 AND email_sent = false`,
        [evId],
      )
    ).rows;
    expect(failedRows).toHaveLength(1);
    expect(failedRows[0].email_provider).toBe('console');

    // Non-member must not see paid family entitlement status
    const nonMemberId = '00000000-0000-4000-8000-000000000999';
    const foreignList = await svc.listNotifications(nonMemberId, DEMO_FAMILY_ID, 20);
    expect(foreignList.email_reminders_entitled).toBe(false);
  });
});
