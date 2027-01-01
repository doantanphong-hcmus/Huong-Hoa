import {
  HttpStatus,
  Injectable,
  Logger,
  type OnModuleDestroy,
  type OnModuleInit,
} from '@nestjs/common';
import { LocalDbService } from '../../local-db/local-db.service.js';
import { throwV2Error } from '../common/v2-errors.js';
import { type MailSendResult, V2MailService } from '../mail/v2-mail.service.js';

export const REMINDER_STAGES = [7, 3, 1] as const;
export type ReminderStage = (typeof REMINDER_STAGES)[number];

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const DEFAULT_POLL_INTERVAL_MS = 3_600_000;
const INITIAL_SWEEP_DELAY_MS = 15_000;

export function getVietnamDateIso(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now);
  const year = parts.find((p) => p.type === 'year')?.value ?? '1970';
  const month = parts.find((p) => p.type === 'month')?.value ?? '01';
  const day = parts.find((p) => p.type === 'day')?.value ?? '01';
  return `${year}-${month}-${day}`;
}

export function addDaysIso(isoDate: string, days: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const utc = Date.UTC(y, m - 1, d + days);
  return new Date(utc).toISOString().slice(0, 10);
}

export function diffCalendarDays(fromIso: string, toIso: string): number {
  const [fy, fm, fd] = fromIso.split('-').map(Number);
  const [ty, tm, td] = toIso.split('-').map(Number);
  const fromUtc = Date.UTC(fy, fm - 1, fd);
  const toUtc = Date.UTC(ty, tm - 1, td);
  return Math.round((toUtc - fromUtc) / 86_400_000);
}

export function buildReminderDedupKey(
  userId: string,
  eventId: string,
  stage: ReminderStage,
): string {
  return `memorial_reminder:${userId}:${eventId}:${stage}`;
}

function formatIsoToVn(isoDate: string): string {
  const [y, m, d] = isoDate.split('-');
  if (!y || !m || !d) return isoDate;
  return `${d}/${m}/${y}`;
}

export interface ReminderSweepSummary {
  reference_date: string;
  scanned: number;
  created: number;
  skipped_duplicates: number;
  emails_sent: number;
  console_fallbacks: number;
}

interface ReminderCandidateRow {
  [key: string]: unknown;
  event_id: string;
  family_id: string;
  family_slug: string;
  family_name: string;
  title: string;
  lunar_day: number | null;
  lunar_month: number | null;
  lunar_year: number;
  is_lunar_leap: boolean;
  eve_solar_date: string;
  main_solar_date: string;
  main_time: string;
  location_name: string | null;
  user_id: string;
  email: string;
  full_name: string;
}

@Injectable()
export class V2NotificationsService implements OnModuleInit, OnModuleDestroy {
  private readonly logger = new Logger(V2NotificationsService.name);
  private initialTimer: ReturnType<typeof setTimeout> | null = null;
  private pollTimer: ReturnType<typeof setInterval> | null = null;
  private sweeping = false;

  constructor(
    private readonly db: LocalDbService,
    private readonly mail: V2MailService,
  ) {}

  onModuleInit() {
    if (
      process.env.NODE_ENV === 'test' ||
      process.env.VITEST === 'true' ||
      process.env.REMINDER_SCHEDULER_DISABLED === 'true'
    ) {
      return;
    }
    const configuredInterval = Number(process.env.REMINDER_POLL_INTERVAL_MS);
    const intervalMs =
      Number.isFinite(configuredInterval) && configuredInterval >= 60_000
        ? configuredInterval
        : DEFAULT_POLL_INTERVAL_MS;

    this.initialTimer = setTimeout(() => {
      void this.runScheduledSweep();
    }, INITIAL_SWEEP_DELAY_MS);
    this.initialTimer.unref();

    this.pollTimer = setInterval(() => {
      void this.runScheduledSweep();
    }, intervalMs);
    this.pollTimer.unref();
  }

  onModuleDestroy() {
    if (this.initialTimer) {
      clearTimeout(this.initialTimer);
      this.initialTimer = null;
    }
    if (this.pollTimer) {
      clearInterval(this.pollTimer);
      this.pollTimer = null;
    }
  }

  private async runScheduledSweep() {
    if (this.sweeping) return;
    this.sweeping = true;
    try {
      const summary = await this.runReminderSweep();
      if (summary.created > 0) {
        this.logger.log(
          `Reminder sweep (${summary.reference_date}): created=${summary.created}, skipped=${summary.skipped_duplicates}, emails=${summary.emails_sent}`,
        );
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : String(err);
      this.logger.error(`Reminder sweep failed: ${msg}`);
    } finally {
      this.sweeping = false;
    }
  }

  async runReminderSweep(options?: {
    now?: Date;
    familyId?: string;
  }): Promise<ReminderSweepSummary> {
    const todayIso = getVietnamDateIso(options?.now);
    const targetDates = REMINDER_STAGES.map((stage) =>
      addDaysIso(todayIso, stage),
    );
    const params: unknown[] = [targetDates];
    let familyClause = '';
    if (options?.familyId) {
      params.push(options.familyId);
      familyClause = `AND me.family_id = $${params.length}`;
    }

    const candidates = (
      await this.db.query<ReminderCandidateRow>(
        `SELECT
           me.id AS event_id,
           me.family_id,
           f.slug AS family_slug,
           f.name AS family_name,
           me.title,
           me.lunar_day,
           me.lunar_month,
           me.lunar_year,
           me.is_lunar_leap,
           me.eve_solar_date::text AS eve_solar_date,
           me.main_solar_date::text AS main_solar_date,
           me.main_time::text AS main_time,
           me.location_name,
           up.id AS user_id,
           up.email,
           up.full_name
         FROM public.memorial_events me
         JOIN public.families f ON f.id = me.family_id
         JOIN public.v_family_entitlements ent ON ent.family_id = me.family_id
         JOIN public.family_memberships fm
           ON fm.family_id = me.family_id AND fm.status = 'active'
         JOIN public.user_profiles up
           ON up.id = fm.user_id AND up.email_reminders_enabled = true
         WHERE f.archived_at IS NULL
           AND me.status IN ('planned', 'preparing')
           AND me.main_solar_date::text = ANY($1::text[])
           AND COALESCE((ent.features->>'email_reminders')::boolean, false) = true
           AND ent.status <> 'downgraded'
           ${familyClause}
         ORDER BY me.main_solar_date ASC, up.id ASC`,
        params,
      )
    ).rows;

    const summary: ReminderSweepSummary = {
      reference_date: todayIso,
      scanned: candidates.length,
      created: 0,
      skipped_duplicates: 0,
      emails_sent: 0,
      console_fallbacks: 0,
    };

    const appUrl = this.mail.getPublicAppUrl();

    for (const row of candidates) {
      const mainDateIso = row.main_solar_date.slice(0, 10);
      const eveDateIso = row.eve_solar_date.slice(0, 10);
      const diff = diffCalendarDays(todayIso, mainDateIso);
      if (!(REMINDER_STAGES as readonly number[]).includes(diff)) {
        continue;
      }
      const stage = diff as ReminderStage;
      const dedupKey = buildReminderDedupKey(row.user_id, row.event_id, stage);
      const stageLabel =
        stage === 1 ? 'Ngày mai' : `Còn ${stage} ngày`;
      const lunarLabel =
        row.lunar_day && row.lunar_month
          ? `${row.lunar_day}/${row.lunar_month}${row.is_lunar_leap ? ' nhuận' : ''}/${row.lunar_year} ÂL`
          : `Năm ${row.lunar_year} ÂL`;
      const mainTime = row.main_time.slice(0, 5) || '10:00';
      const title = `${stageLabel}: ${row.title}`;
      const bodyParts = [
        lunarLabel,
        `Chính giỗ ${formatIsoToVn(mainDateIso)} lúc ${mainTime}`,
        row.location_name?.trim() || '',
      ].filter(Boolean);
      const body = bodyParts.join(' · ');
      const linkPath = `/dashboard/${row.family_slug}/preparation/${row.event_id}`;

      const inserted = (
        await this.db.query<{ id: string }>(
          `INSERT INTO public.notifications (
             user_id, family_id, event_id, reminder_stage, dedup_key,
             type, title, body, link_path, email_sent, email_provider
           )
           VALUES ($1, $2, $3, $4, $5, 'memorial_reminder', $6, $7, $8, false, NULL)
           ON CONFLICT (dedup_key) WHERE dedup_key IS NOT NULL DO NOTHING
           RETURNING id`,
          [
            row.user_id,
            row.family_id,
            row.event_id,
            stage,
            dedupKey,
            title,
            body,
            linkPath,
          ],
        )
      ).rows[0];

      if (!inserted) {
        summary.skipped_duplicates += 1;
        continue;
      }

      summary.created += 1;
      let mailResult: MailSendResult;
      try {
        mailResult = await this.mail.sendMemorialReminderEmail({
          to: row.email,
          recipientName: row.full_name,
          familyName: row.family_name,
          eventTitle: row.title,
          daysBefore: stage,
          mainSolarDate: formatIsoToVn(mainDateIso),
          eveSolarDate: formatIsoToVn(eveDateIso),
          lunarLabel,
          mainTime,
          locationName: row.location_name,
          eventUrl: `${appUrl}${linkPath}`,
        });
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : String(err);
        this.logger.error(
          `Failed to send reminder email to ${row.email} (event=${row.event_id}, stage=${stage}): ${msg}`,
        );
        mailResult = { sent: false, provider: 'console' };
      }

      await this.db.query(
        `UPDATE public.notifications
         SET email_sent = $1, email_provider = $2
         WHERE id = $3`,
        [mailResult.sent, mailResult.provider, inserted.id],
      );

      if (mailResult.sent) {
        summary.emails_sent += 1;
      } else {
        summary.console_fallbacks += 1;
      }
    }

    return summary;
  }

  async listNotifications(
    userId: string,
    familyId?: string,
    limit = 20,
  ) {
    const safeLimit = Math.max(1, Math.min(50, Math.floor(Number(limit) || 20)));
    const hasFamily = Boolean(familyId && UUID_RE.test(familyId));
    const listParams: unknown[] = [userId];
    let familyClause = '';
    if (hasFamily && familyId) {
      listParams.push(familyId);
      familyClause = `AND (family_id = $${listParams.length} OR family_id IS NULL)`;
    }
    listParams.push(safeLimit);

    const notifications = (
      await this.db.query<{
        id: string;
        family_id: string | null;
        event_id: string | null;
        reminder_stage: number | null;
        type: string;
        title: string;
        body: string;
        link_path: string | null;
        is_read: boolean;
        email_sent: boolean;
        created_at: string;
      }>(
        `SELECT id, family_id, event_id, reminder_stage, type, title, body, link_path,
                is_read, email_sent, created_at::text AS created_at
         FROM public.notifications
         WHERE user_id = $1 ${familyClause}
         ORDER BY created_at DESC
         LIMIT $${listParams.length}`,
        listParams,
      )
    ).rows;

    const unreadParams: unknown[] = [userId];
    let unreadFamilyClause = '';
    if (hasFamily && familyId) {
      unreadParams.push(familyId);
      unreadFamilyClause = `AND (family_id = $${unreadParams.length} OR family_id IS NULL)`;
    }
    const unreadRow = (
      await this.db.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
         FROM public.notifications
         WHERE user_id = $1 AND is_read = false ${unreadFamilyClause}`,
        unreadParams,
      )
    ).rows[0];

    const prefRow = (
      await this.db.query<{ email_reminders_enabled: boolean }>(
        'SELECT email_reminders_enabled FROM public.user_profiles WHERE id = $1',
        [userId],
      )
    ).rows[0];

    let emailRemindersEntitled = false;
    if (hasFamily && familyId) {
      const ent = (
        await this.db.query<{
          status: string;
          features: Record<string, boolean> | null;
        }>(
          `SELECT e.status, e.features
           FROM public.v_family_entitlements e
           JOIN public.family_memberships fm
             ON fm.family_id = e.family_id
            AND fm.user_id = $2
            AND fm.status = 'active'
           WHERE e.family_id = $1`,
          [familyId, userId],
        )
      ).rows[0];
      emailRemindersEntitled = Boolean(
        ent && ent.status !== 'downgraded' && ent.features?.email_reminders,
      );
    }

    return {
      notifications,
      unread_count: unreadRow?.cnt ?? 0,
      email_reminders_enabled: prefRow?.email_reminders_enabled ?? true,
      email_reminders_entitled: emailRemindersEntitled,
    };
  }

  async markAsRead(userId: string, notificationId: string) {
    if (!UUID_RE.test(notificationId)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Mã thông báo không hợp lệ.', {
        code: 'INVALID_UUID',
      });
    }
    const updated = (
      await this.db.query<{ id: string }>(
        `UPDATE public.notifications
         SET is_read = true, read_at = COALESCE(read_at, now())
         WHERE id = $1 AND user_id = $2
         RETURNING id`,
        [notificationId, userId],
      )
    ).rows[0];
    if (!updated) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy thông báo.', {
        code: 'NOTIFICATION_NOT_FOUND',
      });
    }
    return { ok: true, id: updated.id };
  }

  async markAllAsRead(userId: string, familyId?: string) {
    const hasFamily = Boolean(familyId && UUID_RE.test(familyId));
    const params: unknown[] = [userId];
    let familyClause = '';
    if (hasFamily && familyId) {
      params.push(familyId);
      familyClause = `AND (family_id = $${params.length} OR family_id IS NULL)`;
    }
    const res = await this.db.query<{ id: string }>(
      `UPDATE public.notifications
       SET is_read = true, read_at = COALESCE(read_at, now())
       WHERE user_id = $1 AND is_read = false ${familyClause}
       RETURNING id`,
      params,
    );
    return { ok: true, updated_count: res.rows.length };
  }

  async updatePreferences(userId: string, enabled: boolean) {
    const value = Boolean(enabled);
    await this.db.query(
      `UPDATE public.user_profiles
       SET email_reminders_enabled = $1, updated_at = now()
       WHERE id = $2`,
      [value, userId],
    );
    return { ok: true, email_reminders_enabled: value };
  }

  async triggerFamilySweep(
    familyId: string,
    actorId: string,
    now?: Date,
  ): Promise<ReminderSweepSummary> {
    if (!UUID_RE.test(familyId)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Mã gia đình không hợp lệ.', {
        code: 'INVALID_UUID',
      });
    }
    const membership = (
      await this.db.query<{ role: string; status: string }>(
        `SELECT role, status FROM public.family_memberships
         WHERE family_id = $1 AND user_id = $2`,
        [familyId, actorId],
      )
    ).rows[0];
    if (!membership || membership.status !== 'active') {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không thuộc gia phả này hoặc tài khoản đang bị khóa.',
        { code: 'NOT_A_MEMBER' },
      );
    }
    if (!['owner', 'admin'].includes(membership.role)) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Chỉ Trưởng tộc hoặc Quản trị viên mới được kích hoạt quét nhắc lịch giỗ.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }

    const ent = (
      await this.db.query<{
        status: string;
        plan_name: string;
        features: Record<string, boolean> | null;
      }>(
        'SELECT status, plan_name, features FROM public.v_family_entitlements WHERE family_id = $1',
        [familyId],
      )
    ).rows[0];
    if (!ent || ent.status === 'downgraded' || !ent.features?.email_reminders) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        `Tính năng nhắc lịch giỗ qua Email chỉ hỗ trợ từ Gói Gia Tộc (FAMILY_PRO) trở lên. Gói hiện tại: ${ent?.plan_name ?? 'Gói Gia Đình'}.`,
        { code: 'FEATURE_NOT_IN_PLAN' },
      );
    }

    return this.runReminderSweep({ familyId, now });
  }
}
