import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { FamilyMemberRecord } from '../../family/dto/save-family-member.dto.js';
import { buildMemorialsIcs } from '../../family/ics.js';
import { dateKey, jdFromDate, jdToDate } from '../../family/lunar.js';
import { buildMemorials, type MemorialEventRecord } from '../../family/memorial.js';
import { LocalDbService } from '../../local-db/local-db.service.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { mapPgErrorToV2, throwV2Error } from '../common/v2-errors.js';
import type { V2Role } from '../families/v2-families.service.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const TIME_HM_RE = /^\d{2}:\d{2}(:\d{2})?$/;

const EVENT_TYPES = new Set(['individual', 'joint', 'clan_holiday']);
const ANNIVERSARY_KINDS = new Set([
  'tieu_tuong',
  'dai_tuong',
  'cat_ky',
  'hiep_ky',
  'holiday',
]);
const EVENT_STATUSES = new Set([
  'planned',
  'preparing',
  'completed',
  'postponed',
  'cancelled',
]);
const TASK_CATEGORIES = new Set([
  'altar',
  'market',
  'cooking',
  'logistics',
  'cleanup',
  'other',
]);
const TASK_STATUSES = new Set(['todo', 'in_progress', 'done']);
const RSVP_STATUSES = new Set(['pending', 'confirmed', 'maybe', 'declined']);

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function addDaysIso(isoDate: string, deltaDays: number): string {
  const [y, m, d] = isoDate.split('-').map(Number);
  const next = jdToDate(jdFromDate(d, m, y) + deltaDays);
  return dateKey(next);
}

function normalizeTime(raw: string | undefined, fallback: string): string {
  const v = (raw ?? fallback).trim();
  if (!TIME_HM_RE.test(v)) return fallback;
  return v.slice(0, 5);
}

function parseOccasionKey(occasionKey: string): {
  memberId: string | null;
  lunarYear: number;
  monthKind: 'regular' | 'leap';
} {
  const parts = occasionKey.split(':');
  if (parts.length === 3 && UUID_RE.test(parts[0])) {
    return {
      memberId: parts[0],
      lunarYear: Number(parts[1]) || new Date().getFullYear(),
      monthKind: parts[2] === 'leap' ? 'leap' : 'regular',
    };
  }
  return {
    memberId: null,
    lunarYear: new Date().getFullYear(),
    monthKind: 'regular',
  };
}

function mapKindLabelToEnum(kindLabel: string | undefined): string {
  if (!kindLabel) return 'cat_ky';
  const lower = kindLabel.toLowerCase();
  if (lower.includes('tiểu tường')) return 'tieu_tuong';
  if (lower.includes('đại tường')) return 'dai_tuong';
  if (lower.includes('hiệp kỵ') || lower.includes('ghép')) return 'hiep_ky';
  if (lower.includes('lễ')) return 'holiday';
  return 'cat_ky';
}

interface FamilyAccessContext {
  familyId: string;
  role: V2Role;
  isAdmin: boolean;
  canEdit: boolean;
  familyName: string;
  hometown: string | null;
  regionDialect: 'north' | 'central' | 'south';
  defaultGuestsPerTray: number;
  planCode: string;
  features: Record<string, boolean>;
}

export interface TaskTemplateItem {
  title: string;
  category?: string;
  offset_days_before?: number;
}

export interface CreateV2EventDto {
  event_type?: 'individual' | 'joint' | 'clan_holiday';
  anniversary_kind?: 'tieu_tuong' | 'dai_tuong' | 'cat_ky' | 'hiep_ky' | 'holiday';
  title?: string;
  lunar_day?: number | null;
  lunar_month?: number | null;
  lunar_year?: number;
  is_lunar_leap?: boolean;
  main_solar_date?: string;
  eve_time?: string;
  main_time?: string;
  location_name?: string | null;
  location_address?: string | null;
  offering_trays?: number;
  banquet_trays?: number;
  estimated_budget_vnd?: number;
  subjects?: Array<{
    member_id: string;
    lunar_year?: number;
    lunar_month_kind?: 'regular' | 'leap';
    is_primary?: boolean;
  }>;
  task_template_id?: string | null;
  source_event_id?: string | null;
  include_favorite_foods?: boolean;
}

export interface UpdateV2EventDto {
  title?: string;
  status?: 'planned' | 'preparing' | 'completed' | 'postponed' | 'cancelled';
  status_reason?: string | null;
  eve_time?: string;
  main_time?: string;
  location_name?: string | null;
  location_address?: string | null;
  offering_trays?: number;
  banquet_trays?: number;
  estimated_budget_vnd?: number;
}

@Injectable()
export class V2EventsService {
  constructor(private readonly db: LocalDbService) {}

  private async resolveFamilyAccess(
    familyId: string,
    userId: string,
  ): Promise<FamilyAccessContext> {
    if (!familyId || !UUID_RE.test(familyId)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Mã gia phả không hợp lệ.', {
        code: 'INVALID_FAMILY_ID',
      });
    }
    const row = (
      await this.db.query<{
        role: V2Role;
        status: string;
        family_name: string;
        hometown: string | null;
        region_dialect: 'north' | 'central' | 'south';
        default_guests_per_tray: number;
        plan_code: string;
        features: Record<string, boolean> | null;
      }>(
        `SELECT fm.role, fm.status, f.name AS family_name, f.hometown,
                f.region_dialect, f.default_guests_per_tray::int,
                ve.plan_code, pc.features
         FROM public.family_memberships fm
         JOIN public.families f ON f.id = fm.family_id
         JOIN public.v_family_entitlements ve ON ve.family_id = f.id
         JOIN public.plan_catalog pc ON pc.code = ve.plan_code
         WHERE fm.family_id = $1 AND fm.user_id = $2`,
        [familyId, userId],
      )
    ).rows[0];

    if (!row || row.status !== 'active') {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn chưa có quyền truy cập gia phả này.',
        { code: 'ACCESS_REVOKED' },
      );
    }

    const isAdmin = row.role === 'owner' || row.role === 'admin';
    const canEdit = isAdmin || row.role === 'editor';
    return {
      familyId,
      role: row.role,
      isAdmin,
      canEdit,
      familyName: row.family_name,
      hometown: row.hometown,
      regionDialect: row.region_dialect ?? 'south',
      defaultGuestsPerTray: Math.max(1, Number(row.default_guests_per_tray) || 10),
      planCode: row.plan_code,
      features: row.features ?? {},
    };
  }

  private async loadFamilyMembersForMemorials(
    familyId: string,
  ): Promise<FamilyMemberRecord[]> {
    const rows = (
      await this.db.query<{
        id: string;
        full_name: string;
        honorific: string | null;
        gender: 'male' | 'female';
        generation: number;
        birth_year: number | null;
        death_year: number | null;
        is_deceased: boolean;
        death_lunar_day: number | null;
        death_lunar_month: number | null;
        death_lunar_year: number | null;
        death_lunar_is_leap: boolean | null;
        leap_month_policy: 'regular' | 'leap' | 'both' | null;
        main_worship_time: string | null;
        eve_worship_time: string | null;
        is_hidden: boolean;
      }>(
        `SELECT m.id, m.full_name, m.honorific, m.gender, m.generation::int,
                m.birth_year::int, m.death_year::int, m.is_deceased, m.is_hidden,
                dp.death_lunar_day::int, dp.death_lunar_month::int, dp.death_lunar_year::int,
                dp.death_lunar_is_leap, dp.leap_month_policy,
                dp.main_worship_time::text, dp.eve_worship_time::text
         FROM public.family_members m
         LEFT JOIN public.deceased_profiles dp ON dp.member_id = m.id
         WHERE m.family_id = $1 AND m.deleted_at IS NULL
         ORDER BY m.generation ASC, m.full_name ASC`,
        [familyId],
      )
    ).rows;

    return rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      role: r.gender === 'female' ? 'Nữ' : 'Nam',
      honorific: r.honorific ?? '',
      southern_rank: null,
      gender: r.gender,
      generation: r.generation,
      birth_year: r.birth_year,
      death_year: r.is_deceased ? (r.death_year ?? r.death_lunar_year ?? 2000) : null,
      lunar_day: r.death_lunar_day,
      lunar_month: r.death_lunar_month,
      death_lunar_year: r.death_lunar_year,
      lunar_is_leap: Boolean(r.death_lunar_is_leap),
      leap_policy: r.death_lunar_is_leap ? (r.leap_month_policy ?? 'regular') : 'regular',
      is_hidden: r.is_hidden,
      father_id: null,
      mother_id: null,
      spouse_id: null,
      spouses: [],
      favorite_foods: [],
      portrait_url: '',
      grave_location: '',
      grave_map_url: '',
      biography: '',
      default_worship_time: (r.main_worship_time ?? '10:00').slice(0, 5),
      eve_worship_time: (r.eve_worship_time ?? '17:00').slice(0, 5),
    }));
  }

  private async ensureEventExists(familyId: string, eventId: string) {
    if (!eventId || !UUID_RE.test(eventId)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Mã sự kiện giỗ không hợp lệ.', {
        code: 'INVALID_EVENT_ID',
      });
    }
    const row = (
      await this.db.query<{
        id: string;
        family_id: string;
        lunar_year: number;
        solar_year: number;
        event_type: 'individual' | 'joint' | 'clan_holiday';
        anniversary_kind: string;
        title: string;
        lunar_day: number | null;
        lunar_month: number | null;
        is_lunar_leap: boolean;
        eve_solar_date: string;
        main_solar_date: string;
        eve_time: string;
        main_time: string;
        location_name: string | null;
        location_address: string | null;
        location_lat: number | null;
        location_lng: number | null;
        status: string;
        status_reason: string | null;
        offering_trays: number;
        banquet_trays: number;
        estimated_budget_vnd: number;
        is_locked_history: boolean;
        source_event_id: string | null;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT id, family_id, lunar_year::int, solar_year::int,
                event_type, anniversary_kind, title,
                lunar_day::int, lunar_month::int, is_lunar_leap,
                to_char(eve_solar_date, 'YYYY-MM-DD') AS eve_solar_date,
                to_char(main_solar_date, 'YYYY-MM-DD') AS main_solar_date,
                to_char(eve_time, 'HH24:MI') AS eve_time,
                to_char(main_time, 'HH24:MI') AS main_time,
                location_name, location_address, location_lat, location_lng,
                status, status_reason,
                offering_trays::int, banquet_trays::int,
                estimated_budget_vnd::bigint::int AS estimated_budget_vnd,
                is_locked_history, source_event_id,
                created_at::text, updated_at::text
         FROM public.memorial_events
         WHERE id = $1 AND family_id = $2`,
        [eventId, familyId],
      )
    ).rows[0];

    if (!row) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy sự kiện giỗ này.', {
        code: 'EVENT_NOT_FOUND',
      });
    }
    return row;
  }

  async listEvents(auth: V2AuthContext, familyId: string, year?: number) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    const targetYear =
      year && Number.isInteger(year) && year >= 1801 && year <= 2198
        ? year
        : new Date().getFullYear();

    const eventRows = (
      await this.db.query<{
        id: string;
        lunar_year: number;
        solar_year: number;
        event_type: 'individual' | 'joint' | 'clan_holiday';
        anniversary_kind: string;
        title: string;
        lunar_day: number | null;
        lunar_month: number | null;
        is_lunar_leap: boolean;
        eve_solar_date: string;
        main_solar_date: string;
        eve_time: string;
        main_time: string;
        location_name: string | null;
        location_address: string | null;
        status: string;
        status_reason: string | null;
        offering_trays: number;
        banquet_trays: number;
        estimated_budget_vnd: number;
        source_event_id: string | null;
      }>(
        `SELECT id, lunar_year::int, solar_year::int, event_type, anniversary_kind,
                title, lunar_day::int, lunar_month::int, is_lunar_leap,
                to_char(eve_solar_date, 'YYYY-MM-DD') AS eve_solar_date,
                to_char(main_solar_date, 'YYYY-MM-DD') AS main_solar_date,
                to_char(eve_time, 'HH24:MI') AS eve_time,
                to_char(main_time, 'HH24:MI') AS main_time,
                location_name, location_address, status, status_reason,
                offering_trays::int, banquet_trays::int,
                estimated_budget_vnd::bigint::int AS estimated_budget_vnd,
                source_event_id
         FROM public.memorial_events
         WHERE family_id = $1 AND solar_year = $2
         ORDER BY main_solar_date ASC, created_at ASC`,
        [ctx.familyId, targetYear],
      )
    ).rows;

    const eventIds = eventRows.map((e) => e.id);

    // Fetch all subjects for family (both for enriching current events and deduplicating suggestions)
    const allSubjects = (
      await this.db.query<{
        event_id: string;
        member_id: string;
        lunar_year: number;
        lunar_month_kind: 'regular' | 'leap';
        is_primary: boolean;
        full_name: string;
        honorific: string | null;
      }>(
        `SELECT mes.event_id, mes.member_id, mes.lunar_year::int,
                mes.lunar_month_kind, mes.is_primary,
                fm.full_name, fm.honorific
         FROM public.memorial_event_subjects mes
         JOIN public.family_members fm ON fm.id = mes.member_id
         WHERE mes.family_id = $1`,
        [ctx.familyId],
      )
    ).rows;

    const existingSubjectKeys = new Set<string>();
    const subjectsByEvent = new Map<string, typeof allSubjects>();
    for (const s of allSubjects) {
      existingSubjectKeys.add(`${s.member_id}:${s.lunar_year}:${s.lunar_month_kind}`);
      const list = subjectsByEvent.get(s.event_id) ?? [];
      list.push(s);
      subjectsByEvent.set(s.event_id, list);
    }

    const taskStats = new Map<
      string,
      { total: number; todo: number; in_progress: number; done: number }
    >();
    const rsvpStats = new Map<
      string,
      {
        total_households: number;
        confirmed_households: number;
        confirmed_guests: number;
        maybe_households: number;
        declined_households: number;
        pending_households: number;
        tributes_count: number;
      }
    >();
    const menuStats = new Map<string, { offering: number; banquet: number }>();
    const memoryStats = new Map<string, number>();

    if (eventIds.length > 0) {
      const taskRows = (
        await this.db.query<{ event_id: string; status: string; cnt: number }>(
          `SELECT event_id, status, count(*)::int AS cnt
           FROM public.memorial_tasks
           WHERE family_id = $1 AND event_id = ANY($2::uuid[])
           GROUP BY event_id, status`,
          [ctx.familyId, eventIds],
        )
      ).rows;
      for (const r of taskRows) {
        const cur = taskStats.get(r.event_id) ?? {
          total: 0,
          todo: 0,
          in_progress: 0,
          done: 0,
        };
        cur.total += r.cnt;
        if (r.status === 'todo') cur.todo += r.cnt;
        else if (r.status === 'in_progress') cur.in_progress += r.cnt;
        else if (r.status === 'done') cur.done += r.cnt;
        taskStats.set(r.event_id, cur);
      }

      const rsvpRows = (
        await this.db.query<{
          event_id: string;
          rsvp_status: string;
          cnt: number;
          guests: number;
          tributes: number;
        }>(
          `SELECT event_id, rsvp_status,
                  count(*)::int AS cnt,
                  COALESCE(SUM(CASE WHEN rsvp_status = 'confirmed' THEN guest_count ELSE 0 END), 0)::int AS guests,
                  COUNT(*) FILTER (WHERE remote_tribute_message IS NOT NULL AND btrim(remote_tribute_message) <> '')::int AS tributes
           FROM public.memorial_rsvps
           WHERE family_id = $1 AND event_id = ANY($2::uuid[])
           GROUP BY event_id, rsvp_status`,
          [ctx.familyId, eventIds],
        )
      ).rows;
      for (const r of rsvpRows) {
        const cur = rsvpStats.get(r.event_id) ?? {
          total_households: 0,
          confirmed_households: 0,
          confirmed_guests: 0,
          maybe_households: 0,
          declined_households: 0,
          pending_households: 0,
          tributes_count: 0,
        };
        cur.total_households += r.cnt;
        cur.tributes_count += r.tributes;
        if (r.rsvp_status === 'confirmed') {
          cur.confirmed_households += r.cnt;
          cur.confirmed_guests += r.guests;
        } else if (r.rsvp_status === 'maybe') {
          cur.maybe_households += r.cnt;
        } else if (r.rsvp_status === 'declined') {
          cur.declined_households += r.cnt;
        } else {
          cur.pending_households += r.cnt;
        }
        rsvpStats.set(r.event_id, cur);
      }

      const menuRows = (
        await this.db.query<{ event_id: string; tray_type: string; cnt: number }>(
          `SELECT event_id, tray_type, count(*)::int AS cnt
           FROM public.memorial_menus
           WHERE family_id = $1 AND event_id = ANY($2::uuid[])
           GROUP BY event_id, tray_type`,
          [ctx.familyId, eventIds],
        )
      ).rows;
      for (const r of menuRows) {
        const cur = menuStats.get(r.event_id) ?? { offering: 0, banquet: 0 };
        if (r.tray_type === 'offering') cur.offering += r.cnt;
        else cur.banquet += r.cnt;
        menuStats.set(r.event_id, cur);
      }

      const memRows = (
        await this.db.query<{ event_id: string; cnt: number }>(
          `SELECT event_id, count(*)::int AS cnt
           FROM public.family_memories
           WHERE family_id = $1 AND event_id = ANY($2::uuid[])
           GROUP BY event_id`,
          [ctx.familyId, eventIds],
        )
      ).rows;
      for (const r of memRows) {
        memoryStats.set(r.event_id, r.cnt);
      }
    }

    // Build suggestions from deceased members for targetYear
    const members = await this.loadFamilyMembersForMemorials(ctx.familyId);
    const computed = buildMemorials(members, targetYear);
    const suggestions = computed.events
      .filter((ev) => !existingSubjectKeys.has(ev.id))
      .map((ev) => {
        const parsed = parseOccasionKey(ev.id);
        const member = members.find((m) => m.id === parsed.memberId);
        return {
          suggestion_key: ev.id,
          member_id: parsed.memberId,
          member_name: member?.name ?? ev.title,
          honorific: member?.honorific ?? '',
          title: ev.title,
          anniversary_kind: mapKindLabelToEnum(ev.kind),
          kind_label: ev.kind,
          lunar_day: member?.lunar_day ?? null,
          lunar_month: member?.lunar_month ?? null,
          lunar_year: parsed.lunarYear,
          is_lunar_leap: parsed.monthKind === 'leap',
          lunar_month_kind: parsed.monthKind,
          lunar_text: ev.lunar,
          main_solar_date: ev.date,
          eve_solar_date: ev.eve_date,
          main_time: ev.time,
          eve_time: ev.eve_time,
          note: ev.note,
        };
      });

    // Past events (other years) that can be used as clone source
    const pastEvents = (
      await this.db.query<{
        id: string;
        title: string;
        solar_year: number;
        main_solar_date: string;
      }>(
        `SELECT id, title, solar_year::int,
                to_char(main_solar_date, 'YYYY-MM-DD') AS main_solar_date
         FROM public.memorial_events
         WHERE family_id = $1 AND status <> 'cancelled'
         ORDER BY main_solar_date DESC
         LIMIT 30`,
        [ctx.familyId],
      )
    ).rows;

    const events = eventRows.map((ev) => {
      const rsvp = rsvpStats.get(ev.id) ?? {
        total_households: 0,
        confirmed_households: 0,
        confirmed_guests: 0,
        maybe_households: 0,
        declined_households: 0,
        pending_households: 0,
        tributes_count: 0,
      };
      const suggestedBanquetTrays =
        rsvp.confirmed_guests > 0
          ? Math.ceil(rsvp.confirmed_guests / ctx.defaultGuestsPerTray)
          : 0;
      return {
        ...ev,
        subjects: (subjectsByEvent.get(ev.id) ?? []).map((s) => ({
          member_id: s.member_id,
          full_name: s.full_name,
          honorific: s.honorific ?? '',
          lunar_year: s.lunar_year,
          lunar_month_kind: s.lunar_month_kind,
          is_primary: s.is_primary,
        })),
        task_summary: taskStats.get(ev.id) ?? {
          total: 0,
          todo: 0,
          in_progress: 0,
          done: 0,
        },
        rsvp_summary: rsvp,
        menu_count: menuStats.get(ev.id) ?? { offering: 0, banquet: 0 },
        memory_count: memoryStats.get(ev.id) ?? 0,
        suggested_banquet_trays: suggestedBanquetTrays,
      };
    });

    return {
      year: targetYear,
      events,
      suggestions,
      past_events: pastEvents,
      warnings: computed.warnings,
      default_guests_per_tray: ctx.defaultGuestsPerTray,
      region_dialect: ctx.regionDialect,
      plan_code: ctx.planCode,
      features: ctx.features,
      user_role: ctx.role,
      can_edit: ctx.canEdit,
    };
  }

  async getEventDetail(auth: V2AuthContext, familyId: string, eventId: string) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    const event = await this.ensureEventExists(ctx.familyId, eventId);

    const subjectRows = (
      await this.db.query<{
        member_id: string;
        lunar_year: number;
        lunar_month_kind: 'regular' | 'leap';
        is_primary: boolean;
        full_name: string;
        honorific: string | null;
        grave_location: string | null;
      }>(
        `SELECT mes.member_id, mes.lunar_year::int, mes.lunar_month_kind,
                mes.is_primary, fm.full_name, fm.honorific, dp.grave_location
         FROM public.memorial_event_subjects mes
         JOIN public.family_members fm ON fm.id = mes.member_id
         LEFT JOIN public.deceased_profiles dp ON dp.member_id = fm.id
         WHERE mes.event_id = $1 AND mes.family_id = $2
         ORDER BY mes.is_primary DESC, fm.full_name ASC`,
        [event.id, ctx.familyId],
      )
    ).rows;

    const subjectIds = subjectRows.map((s) => s.member_id);
    const favFoodsMap = new Map<
      string,
      Array<{ id: string; food_name: string; note: string }>
    >();
    if (subjectIds.length > 0) {
      const foodRows = (
        await this.db.query<{
          id: string;
          member_id: string;
          food_name: string;
          notes: string | null;
        }>(
          `SELECT id, member_id, food_name, notes
           FROM public.member_favorite_foods
           WHERE family_id = $1 AND member_id = ANY($2::uuid[])
           ORDER BY food_name ASC`,
          [ctx.familyId, subjectIds],
        )
      ).rows;
      for (const f of foodRows) {
        const list = favFoodsMap.get(f.member_id) ?? [];
        list.push({ id: f.id, food_name: f.food_name, note: f.notes ?? '' });
        favFoodsMap.set(f.member_id, list);
      }
    }

    const menus = (
      await this.db.query<{
        id: string;
        tray_type: 'offering' | 'banquet';
        dish_name: string;
        source_food_id: string | null;
        quantity_note: string | null;
        estimated_cost_vnd: number;
        sort_order: number;
      }>(
        `SELECT id, tray_type, dish_name, source_food_id, quantity_note,
                estimated_cost_vnd::int, sort_order::int
         FROM public.memorial_menus
         WHERE event_id = $1 AND family_id = $2
         ORDER BY tray_type ASC, sort_order ASC, dish_name ASC`,
        [event.id, ctx.familyId],
      )
    ).rows;

    const taskRows = (
      await this.db.query<{
        id: string;
        title: string;
        description: string | null;
        category: string;
        status: 'todo' | 'in_progress' | 'done';
        due_date: string | null;
        assigned_to: string | null;
        assigned_to_name: string | null;
        completed_by: string | null;
        completed_at: string | null;
        sort_order: number;
        created_at: string;
      }>(
        `SELECT t.id, t.title, t.description, t.category, t.status,
                to_char(t.due_date, 'YYYY-MM-DD') AS due_date,
                t.assigned_to, up.full_name AS assigned_to_name,
                t.completed_by, t.completed_at::text, t.sort_order::int,
                t.created_at::text
         FROM public.memorial_tasks t
         LEFT JOIN public.user_profiles up ON up.id = t.assigned_to
         WHERE t.event_id = $1 AND t.family_id = $2
         ORDER BY t.sort_order ASC, t.due_date ASC NULLS LAST, t.created_at ASC`,
        [event.id, ctx.familyId],
      )
    ).rows;

    const taskIds = taskRows.map((t) => t.id);
    const taskAssigneesMap = new Map<string, Array<{ user_id: string; full_name: string }>>();
    if (taskIds.length > 0) {
      const aRows = (
        await this.db.query<{ task_id: string; user_id: string; full_name: string }>(
          `SELECT mta.task_id, mta.user_id, up.full_name
           FROM public.memorial_task_assignees mta
           JOIN public.user_profiles up ON up.id = mta.user_id
           WHERE mta.family_id = $1 AND mta.task_id = ANY($2::uuid[])
           ORDER BY mta.assigned_at ASC`,
          [ctx.familyId, taskIds],
        )
      ).rows;
      for (const a of aRows) {
        const list = taskAssigneesMap.get(a.task_id) ?? [];
        list.push({ user_id: a.user_id, full_name: a.full_name });
        taskAssigneesMap.set(a.task_id, list);
      }
    }

    const tasks = taskRows.map((t) => {
      const list = taskAssigneesMap.get(t.id) ?? [];
      if (list.length === 0 && t.assigned_to && t.assigned_to_name) {
        list.push({ user_id: t.assigned_to, full_name: t.assigned_to_name });
      }
      return { ...t, assignees: list };
    });

    const rsvps = (
      await this.db.query<{
        id: string;
        user_id: string | null;
        household_name: string;
        contact_phone: string | null;
        rsvp_status: 'pending' | 'confirmed' | 'maybe' | 'declined';
        guest_count: number | null;
        remote_tribute_message: string | null;
        responded_via: 'in_app' | 'guest_link' | 'admin_manual';
        responded_at: string | null;
        updated_at: string;
      }>(
        `SELECT id, user_id, household_name, contact_phone, rsvp_status,
                guest_count::int, remote_tribute_message, responded_via,
                responded_at::text, updated_at::text
         FROM public.memorial_rsvps
         WHERE event_id = $1 AND family_id = $2
         ORDER BY
           CASE rsvp_status
             WHEN 'confirmed' THEN 1
             WHEN 'maybe' THEN 2
             WHEN 'pending' THEN 3
             ELSE 4
           END,
           updated_at DESC`,
        [event.id, ctx.familyId],
      )
    ).rows;

    const inviteLinks = (
      await this.db.query<{
        id: string;
        label: string | null;
        allow_rsvp: boolean;
        allow_tribute: boolean;
        expires_at: string;
        revoked_at: string | null;
        created_at: string;
      }>(
        `SELECT id, label, allow_rsvp, allow_tribute,
                expires_at::text, revoked_at::text, created_at::text
         FROM public.memorial_invite_links
         WHERE event_id = $1 AND family_id = $2
         ORDER BY created_at DESC`,
        [event.id, ctx.familyId],
      )
    ).rows;

    const assignees = (
      await this.db.query<{
        user_id: string;
        full_name: string;
        role: V2Role;
      }>(
        `SELECT fm.user_id, up.full_name, fm.role
         FROM public.family_memberships fm
         JOIN public.user_profiles up ON up.id = fm.user_id
         WHERE fm.family_id = $1 AND fm.status = 'active'
         ORDER BY up.full_name ASC`,
        [ctx.familyId],
      )
    ).rows;

    const templates = await this.listTaskTemplates(auth, ctx.familyId);

    const memoryRows = (
      await this.db.query<{
        id: string;
        author_id: string | null;
        author_name: string;
        title: string;
        content: string;
        created_at: string;
      }>(
        `SELECT id, author_id, author_name, title, content, created_at::text
         FROM public.family_memories
         WHERE family_id = $1 AND event_id = $2
         ORDER BY created_at DESC`,
        [ctx.familyId, event.id],
      )
    ).rows;

    const memoryIds = memoryRows.map((m) => m.id);
    const mediaMap = new Map<string, unknown[]>();
    const likeCounts = new Map<string, number>();
    const likedSet = new Set<string>();
    if (memoryIds.length > 0) {
      const mediaRows = (
        await this.db.query<{
          id: string;
          memory_id: string;
          kind: string;
          storage_path: string;
          mime_type: string;
          size_bytes: number;
        }>(
          `SELECT id, memory_id, kind, storage_path, mime_type, size_bytes::int
           FROM public.family_memory_media
           WHERE family_id = $1 AND memory_id = ANY($2::uuid[])
           ORDER BY sort_order ASC`,
          [ctx.familyId, memoryIds],
        )
      ).rows;
      for (const m of mediaRows) {
        const list = mediaMap.get(m.memory_id) ?? [];
        list.push({
          id: m.id,
          kind: m.kind,
          name: m.storage_path.split('/').pop() ?? 'media',
          url: m.storage_path,
          mime_type: m.mime_type,
          size: m.size_bytes,
        });
        mediaMap.set(m.memory_id, list);
      }

      const likeRows = (
        await this.db.query<{ memory_id: string; user_id: string }>(
          `SELECT memory_id, user_id
           FROM public.family_memory_likes
           WHERE family_id = $1 AND memory_id = ANY($2::uuid[])`,
          [ctx.familyId, memoryIds],
        )
      ).rows;
      for (const l of likeRows) {
        likeCounts.set(l.memory_id, (likeCounts.get(l.memory_id) ?? 0) + 1);
        if (l.user_id === auth.user.id) likedSet.add(l.memory_id);
      }
    }

    const confirmedGuests = rsvps
      .filter((r) => r.rsvp_status === 'confirmed')
      .reduce((sum, r) => sum + (r.guest_count ?? 0), 0);

    return {
      event: {
        ...event,
        suggested_banquet_trays:
          confirmedGuests > 0
            ? Math.ceil(confirmedGuests / ctx.defaultGuestsPerTray)
            : 0,
      },
      subjects: subjectRows.map((s) => ({
        ...s,
        honorific: s.honorific ?? '',
        grave_location: s.grave_location ?? '',
        favorite_foods: favFoodsMap.get(s.member_id) ?? [],
      })),
      menus,
      tasks,
      rsvps,
      invite_links: inviteLinks,
      memories: memoryRows.map((m) => ({
        id: m.id,
        occasionKey: event.id,
        occasionTitle: event.title,
        author: m.author_name,
        authorId: m.author_id ?? '',
        createdAt: m.created_at,
        title: m.title,
        content: m.content,
        media: mediaMap.get(m.id) ?? [],
        likes: likeCounts.get(m.id) ?? 0,
        liked: likedSet.has(m.id),
      })),
      assignees,
      task_templates: templates.templates,
      default_guests_per_tray: ctx.defaultGuestsPerTray,
      features: ctx.features,
      plan_code: ctx.planCode,
      user_role: ctx.role,
      can_edit: ctx.canEdit,
    };
  }

  async createEvent(
    auth: V2AuthContext,
    familyId: string,
    body: CreateV2EventDto,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Chỉ Trưởng tộc, Phó ban hoặc Biên tập viên mới được tạo sự kiện giỗ.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }

    const eventType = body.event_type ?? 'individual';
    if (!EVENT_TYPES.has(eventType)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Loại sự kiện giỗ không hợp lệ.', {
        code: 'INVALID_EVENT_TYPE',
      });
    }

    if (eventType === 'joint' && !ctx.features.joint_memorials) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Tính năng Giỗ ghép (Hiệp kỵ) dành cho gói Gia Đình Pro hoặc Nhà Thờ Tổ. Vui lòng nâng cấp gói để sử dụng.',
        { code: 'FEATURE_LOCKED', feature: 'joint_memorials' },
      );
    }

    const title = body.title?.trim() ?? '';
    if (title.length < 2 || title.length > 160) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên sự kiện giỗ phải từ 2 đến 160 ký tự.',
        { code: 'INVALID_TITLE', field: 'title' },
      );
    }

    const mainSolarDate = body.main_solar_date?.trim() ?? '';
    if (!ISO_DATE_RE.test(mainSolarDate)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Ngày Chính giỗ dương lịch không hợp lệ (định dạng YYYY-MM-DD).',
        { code: 'INVALID_DATE', field: 'main_solar_date' },
      );
    }

    const eveSolarDate = addDaysIso(mainSolarDate, -1);
    const solarYear = Number(mainSolarDate.slice(0, 4));
    const lunarYear = Number(body.lunar_year) || solarYear;
    const subjects = Array.isArray(body.subjects) ? body.subjects : [];

    if (eventType === 'individual' && subjects.length !== 1) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Sự kiện giỗ riêng cần chọn đúng 1 cụ được cúng.',
        { code: 'INVALID_SUBJECTS', field: 'subjects' },
      );
    }
    if (eventType === 'joint' && subjects.length < 2) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Giỗ ghép (Hiệp kỵ) cần chọn ít nhất 2 cụ.',
        { code: 'INVALID_SUBJECTS', field: 'subjects' },
      );
    }

    const anniversaryKind =
      body.anniversary_kind && ANNIVERSARY_KINDS.has(body.anniversary_kind)
        ? body.anniversary_kind
        : eventType === 'joint'
          ? 'hiep_ky'
          : eventType === 'clan_holiday'
            ? 'holiday'
            : 'cat_ky';

    const offeringTrays = Math.max(1, Number(body.offering_trays ?? 1));
    const banquetTrays = Math.max(0, Number(body.banquet_trays ?? 0));
    const estimatedBudget = Math.max(0, Number(body.estimated_budget_vnd ?? 0));
    const eveTime = normalizeTime(body.eve_time, '17:00');
    const mainTime = normalizeTime(body.main_time, '10:00');

    const eventId = randomUUID();

    try {
      await this.db.transaction(async (client) => {
        await client.query(
          `INSERT INTO public.memorial_events (
             id, family_id, lunar_year, solar_year, event_type, anniversary_kind,
             title, lunar_day, lunar_month, is_lunar_leap,
             eve_solar_date, main_solar_date, eve_time, main_time,
             location_name, location_address,
             offering_trays, banquet_trays, estimated_budget_vnd,
             source_event_id, created_by
           ) VALUES (
             $1, $2, $3, $4, $5, $6,
             $7, $8, $9, $10,
             $11::date, $12::date, $13::time, $14::time,
             $15, $16,
             $17, $18, $19,
             $20, $21
           )`,
          [
            eventId,
            ctx.familyId,
            lunarYear,
            solarYear,
            eventType,
            anniversaryKind,
            title,
            body.lunar_day ?? null,
            body.lunar_month ?? null,
            Boolean(body.is_lunar_leap),
            eveSolarDate,
            mainSolarDate,
            eveTime,
            mainTime,
            body.location_name?.trim() || null,
            body.location_address?.trim() || null,
            offeringTrays,
            banquetTrays,
            estimatedBudget,
            body.source_event_id && UUID_RE.test(body.source_event_id)
              ? body.source_event_id
              : null,
            auth.user.id,
          ],
        );

        for (let i = 0; i < subjects.length; i++) {
          const s = subjects[i];
          if (!s?.member_id || !UUID_RE.test(s.member_id)) {
            throwV2Error(HttpStatus.BAD_REQUEST, 'Mã thành viên được cúng không hợp lệ.', {
              code: 'INVALID_SUBJECT',
            });
          }
          await client.query(
            `INSERT INTO public.memorial_event_subjects (
               id, event_id, family_id, member_id, lunar_year, lunar_month_kind, is_primary
             ) VALUES ($1, $2, $3, $4, $5, $6, $7)`,
            [
              randomUUID(),
              eventId,
              ctx.familyId,
              s.member_id,
              Number(s.lunar_year) || lunarYear,
              s.lunar_month_kind === 'leap' ? 'leap' : 'regular',
              s.is_primary ?? i === 0,
            ],
          );
        }

        // Optional clone from source_event_id
        if (body.source_event_id && UUID_RE.test(body.source_event_id)) {
          const src = (
            await client.query<{ main_solar_date: string }>(
              `SELECT to_char(main_solar_date, 'YYYY-MM-DD') AS main_solar_date
               FROM public.memorial_events
               WHERE id = $1 AND family_id = $2`,
              [body.source_event_id, ctx.familyId],
            )
          ).rows[0];

          if (src) {
            const [sy, sm, sd] = src.main_solar_date.split('-').map(Number);
            const srcJd = jdFromDate(sd, sm, sy);

            // Clone tasks
            const srcTasks = (
              await client.query<{
                title: string;
                description: string | null;
                category: string;
                due_date: string | null;
                assigned_to: string | null;
                sort_order: number;
              }>(
                `SELECT title, description, category,
                        to_char(due_date, 'YYYY-MM-DD') AS due_date,
                        assigned_to, sort_order::int
                 FROM public.memorial_tasks
                 WHERE event_id = $1 AND family_id = $2
                 ORDER BY sort_order ASC`,
                [body.source_event_id, ctx.familyId],
              )
            ).rows;

            for (const t of srcTasks) {
              let nextDue: string | null = null;
              if (t.due_date && ISO_DATE_RE.test(t.due_date)) {
                const [ty, tm, td] = t.due_date.split('-').map(Number);
                const offset = Math.min(0, jdFromDate(td, tm, ty) - srcJd);
                nextDue = addDaysIso(mainSolarDate, offset);
              }
              await client.query(
                `INSERT INTO public.memorial_tasks (
                   id, event_id, family_id, title, description, category,
                   status, due_date, assigned_to, sort_order, created_by
                 ) VALUES ($1, $2, $3, $4, $5, $6, 'todo', $7::date, $8, $9, $10)`,
                [
                  randomUUID(),
                  eventId,
                  ctx.familyId,
                  t.title,
                  t.description ?? '',
                  t.category,
                  nextDue,
                  t.assigned_to,
                  t.sort_order,
                  auth.user.id,
                ],
              );
            }

            // Clone menus
            const srcMenus = (
              await client.query<{
                tray_type: string;
                dish_name: string;
                source_food_id: string | null;
                quantity_note: string | null;
                estimated_cost_vnd: number;
                sort_order: number;
              }>(
                `SELECT tray_type, dish_name, source_food_id, quantity_note,
                        estimated_cost_vnd::int, sort_order::int
                 FROM public.memorial_menus
                 WHERE event_id = $1 AND family_id = $2
                 ORDER BY sort_order ASC`,
                [body.source_event_id, ctx.familyId],
              )
            ).rows;
            for (const m of srcMenus) {
              await client.query(
                `INSERT INTO public.memorial_menus (
                   id, event_id, family_id, tray_type, dish_name,
                   source_food_id, quantity_note, estimated_cost_vnd, sort_order
                 ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9)`,
                [
                  randomUUID(),
                  eventId,
                  ctx.familyId,
                  m.tray_type,
                  m.dish_name,
                  m.source_food_id,
                  m.quantity_note ?? '',
                  m.estimated_cost_vnd,
                  m.sort_order,
                ],
              );
            }

            // Clone households (reset to pending)
            const srcRsvps = (
              await client.query<{
                user_id: string | null;
                household_name: string;
                contact_phone: string | null;
              }>(
                `SELECT user_id, household_name, contact_phone
                 FROM public.memorial_rsvps
                 WHERE event_id = $1 AND family_id = $2`,
                [body.source_event_id, ctx.familyId],
              )
            ).rows;
            for (const r of srcRsvps) {
              await client.query(
                `INSERT INTO public.memorial_rsvps (
                   id, event_id, family_id, user_id, household_name, contact_phone,
                   rsvp_status, responded_via
                 ) VALUES ($1, $2, $3, $4, $5, $6, 'pending', 'admin_manual')`,
                [
                  randomUUID(),
                  eventId,
                  ctx.familyId,
                  r.user_id,
                  r.household_name,
                  r.contact_phone,
                ],
              );
            }
          }
        } else if (body.task_template_id && UUID_RE.test(body.task_template_id)) {
          // Optional apply task template
          const tpl = (
            await client.query<{ items: TaskTemplateItem[] }>(
              `SELECT items FROM public.task_templates
               WHERE id = $1 AND (family_id IS NULL OR family_id = $2)`,
              [body.task_template_id, ctx.familyId],
            )
          ).rows[0];
          if (tpl && Array.isArray(tpl.items)) {
            for (let i = 0; i < tpl.items.length; i++) {
              const item = tpl.items[i];
              if (!item?.title?.trim()) continue;
              const offset = Math.max(0, Number(item.offset_days_before ?? 0));
              const due = addDaysIso(mainSolarDate, -offset);
              const cat =
                item.category && TASK_CATEGORIES.has(item.category)
                  ? item.category
                  : 'other';
              await client.query(
                `INSERT INTO public.memorial_tasks (
                   id, event_id, family_id, title, category, status, due_date, sort_order, created_by
                 ) VALUES ($1, $2, $3, $4, $5, 'todo', $6::date, $7, $8)`,
                [
                  randomUUID(),
                  eventId,
                  ctx.familyId,
                  item.title.trim(),
                  cat,
                  due,
                  i,
                  auth.user.id,
                ],
              );
            }
          }
        }

        // Optional populate favorite foods into offering menu
        if (body.include_favorite_foods && subjects.length > 0) {
          const memberIds = subjects.map((s) => s.member_id);
          const foods = (
            await client.query<{ id: string; food_name: string; notes: string | null }>(
              `SELECT id, food_name, notes
               FROM public.member_favorite_foods
               WHERE family_id = $1 AND member_id = ANY($2::uuid[])
               ORDER BY food_name ASC`,
              [ctx.familyId, memberIds],
            )
          ).rows;
          const seen = new Set<string>();
          let order = 0;
          for (const f of foods) {
            const key = f.food_name.trim().toLowerCase();
            if (seen.has(key)) continue;
            seen.add(key);
            await client.query(
              `INSERT INTO public.memorial_menus (
                 id, event_id, family_id, tray_type, dish_name,
                 source_food_id, quantity_note, sort_order
               ) VALUES ($1, $2, $3, 'offering', $4, $5, $6, $7)`,
              [
                randomUUID(),
                eventId,
                ctx.familyId,
                f.food_name.trim(),
                f.id,
                f.notes?.trim() || 'Món cụ thích',
                order++,
              ],
            );
          }
        }
      });
    } catch (err: unknown) {
      const pgErr = err as { code?: string; constraint?: string };
      if (
        pgErr?.code === '23505' &&
        pgErr?.constraint === 'memorial_event_subjects_unique_per_year'
      ) {
        throwV2Error(
          HttpStatus.CONFLICT,
          'Cụ này đã có sự kiện giỗ trong năm âm lịch này rồi (quy định không tạo trùng giỗ).',
          { code: 'DUPLICATE_MEMORIAL_SUBJECT' },
        );
      }
      mapPgErrorToV2(err);
    }

    return this.getEventDetail(auth, ctx.familyId, eventId);
  }

  async updateEvent(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    body: UpdateV2EventDto,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Chỉ Trưởng tộc, Phó ban hoặc Biên tập viên mới được cập nhật sự kiện giỗ.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.ensureEventExists(ctx.familyId, eventId);

    if (body.status !== undefined && !EVENT_STATUSES.has(body.status)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Trạng thái sự kiện không hợp lệ.', {
        code: 'INVALID_STATUS',
      });
    }
    if (body.title !== undefined) {
      const t = body.title.trim();
      if (t.length < 2 || t.length > 160) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Tên sự kiện giỗ phải từ 2 đến 160 ký tự.',
          { code: 'INVALID_TITLE', field: 'title' },
        );
      }
    }
    if (body.offering_trays !== undefined && Number(body.offering_trays) < 1) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Số mâm cúng phải từ 1 trở lên.', {
        code: 'INVALID_TRAYS',
        field: 'offering_trays',
      });
    }
    if (body.banquet_trays !== undefined && Number(body.banquet_trays) < 0) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Số mâm tiệc không được âm.', {
        code: 'INVALID_TRAYS',
        field: 'banquet_trays',
      });
    }
    if (
      body.estimated_budget_vnd !== undefined &&
      Number(body.estimated_budget_vnd) < 0
    ) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Dự trù kinh phí không được âm.', {
        code: 'INVALID_BUDGET',
        field: 'estimated_budget_vnd',
      });
    }

    try {
      await this.db.query(
        `UPDATE public.memorial_events
         SET title = COALESCE($1, title),
             status = COALESCE($2, status),
             status_reason = CASE WHEN $3::boolean THEN $4 ELSE status_reason END,
             eve_time = COALESCE($5::time, eve_time),
             main_time = COALESCE($6::time, main_time),
             location_name = CASE WHEN $7::boolean THEN $8 ELSE location_name END,
             location_address = CASE WHEN $9::boolean THEN $10 ELSE location_address END,
             offering_trays = COALESCE($11, offering_trays),
             banquet_trays = COALESCE($12, banquet_trays),
             estimated_budget_vnd = COALESCE($13, estimated_budget_vnd),
             updated_at = now()
         WHERE id = $14 AND family_id = $15`,
        [
          body.title !== undefined ? body.title.trim() : null,
          body.status ?? null,
          body.status_reason !== undefined,
          body.status_reason?.trim() || null,
          body.eve_time ? normalizeTime(body.eve_time, '17:00') : null,
          body.main_time ? normalizeTime(body.main_time, '10:00') : null,
          body.location_name !== undefined,
          body.location_name?.trim() || null,
          body.location_address !== undefined,
          body.location_address?.trim() || null,
          body.offering_trays !== undefined ? Number(body.offering_trays) : null,
          body.banquet_trays !== undefined ? Number(body.banquet_trays) : null,
          body.estimated_budget_vnd !== undefined
            ? Number(body.estimated_budget_vnd)
            : null,
          eventId,
          ctx.familyId,
        ],
      );
    } catch (err) {
      mapPgErrorToV2(err);
    }

    return this.getEventDetail(auth, ctx.familyId, eventId);
  }

  async deleteEvent(auth: V2AuthContext, familyId: string, eventId: string) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Chỉ Trưởng tộc hoặc Phó ban mới được xóa sự kiện giỗ.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.ensureEventExists(ctx.familyId, eventId);
    try {
      await this.db.transaction(async (tx) => {
        await tx.query('SELECT id FROM public.memorial_events WHERE id = $1 AND family_id = $2 FOR UPDATE', [eventId, ctx.familyId]);
        const ledger = await tx.query('SELECT id FROM public.memorial_finances WHERE event_id = $1 AND family_id = $2 LIMIT 1', [eventId, ctx.familyId]);
        if (ledger.rows.length) {
          throwV2Error(HttpStatus.CONFLICT, 'Dịp giỗ đã có sổ thu chi nên cần giữ lại lịch sử. Bạn có thể đổi trạng thái thành Đã hủy.', { code: 'EVENT_HAS_FINANCES' });
        }
        const journal = await tx.query(
          'SELECT id FROM public.memorial_journals WHERE event_id = $1 AND family_id = $2 LIMIT 1',
          [eventId, ctx.familyId],
        );
        if (journal.rows.length) {
          throwV2Error(
            HttpStatus.CONFLICT,
            'Dịp giỗ đã có sổ đúc kết kinh nghiệm nên cần giữ lại lịch sử. Bạn có thể đổi trạng thái thành Đã hủy.',
            { code: 'EVENT_HAS_JOURNAL' },
          );
        }
        await tx.query('DELETE FROM public.memorial_events WHERE id = $1 AND family_id = $2', [eventId, ctx.familyId]);
      });
    } catch (err) {
      if (err && typeof err === 'object' && 'getStatus' in err) throw err;
      if ((err as { code?: string; constraint?: string }).code === '23503' &&
          (err as { constraint?: string }).constraint === 'memorial_finances_event_fk') {
        throwV2Error(HttpStatus.CONFLICT, 'Dịp giỗ đã có sổ thu chi nên cần giữ lại lịch sử. Bạn có thể đổi trạng thái thành Đã hủy.', { code: 'EVENT_HAS_FINANCES' });
      }
      if (
        (err as { code?: string; constraint?: string }).code === '23503' &&
        (err as { constraint?: string }).constraint === 'memorial_journals_event_fk'
      ) {
        throwV2Error(
          HttpStatus.CONFLICT,
          'Dịp giỗ đã có sổ đúc kết kinh nghiệm nên cần giữ lại lịch sử. Bạn có thể đổi trạng thái thành Đã hủy.',
          { code: 'EVENT_HAS_JOURNAL' },
        );
      }
      mapPgErrorToV2(err);
    }
    return { deleted: true, id: eventId };
  }

  // ==================== P3-02: MENUS ====================

  async addMenu(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    body: {
      tray_type?: 'offering' | 'banquet';
      dish_name?: string;
      source_food_id?: string | null;
      quantity_note?: string;
      estimated_cost_vnd?: number;
    },
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền chỉnh sửa thực đơn mâm cỗ.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.ensureEventExists(ctx.familyId, eventId);

    const trayType = body.tray_type === 'banquet' ? 'banquet' : 'offering';
    const dishName = body.dish_name?.trim() ?? '';
    if (!dishName || dishName.length > 120) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên món ăn phải từ 1 đến 120 ký tự.',
        { code: 'INVALID_DISH_NAME', field: 'dish_name' },
      );
    }
    const cost = Math.max(0, Number(body.estimated_cost_vnd ?? 0));
    const dup = (
      await this.db.query<{ id: string }>(
        `SELECT id FROM public.memorial_menus
         WHERE event_id = $1 AND family_id = $2 AND tray_type = $3
           AND lower(btrim(dish_name)) = lower(btrim($4))
         LIMIT 1`,
        [eventId, ctx.familyId, trayType, dishName],
      )
    ).rows[0];
    if (dup) {
      throwV2Error(
        HttpStatus.CONFLICT,
        `Món "${dishName}" đã có trong ${trayType === 'offering' ? 'Mâm cúng bàn thờ' : 'Mâm tiệc đãi khách'} rồi.`,
        { code: 'DUPLICATE_MENU_DISH', field: 'dish_name' },
      );
    }

    const id = randomUUID();

    const row = (
      await this.db.query<{
        id: string;
        tray_type: 'offering' | 'banquet';
        dish_name: string;
        source_food_id: string | null;
        quantity_note: string | null;
        estimated_cost_vnd: number;
        sort_order: number;
      }>(
        `INSERT INTO public.memorial_menus (
           id, event_id, family_id, tray_type, dish_name,
           source_food_id, quantity_note, estimated_cost_vnd
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
         RETURNING id, tray_type, dish_name, source_food_id, quantity_note,
                   estimated_cost_vnd::int, sort_order::int`,
        [
          id,
          eventId,
          ctx.familyId,
          trayType,
          dishName,
          body.source_food_id && UUID_RE.test(body.source_food_id)
            ? body.source_food_id
            : null,
          body.quantity_note?.trim() ?? '',
          cost,
        ],
      )
    ).rows[0];

    return { menu: row };
  }

  async updateMenu(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    menuId: string,
    body: {
      tray_type?: 'offering' | 'banquet';
      dish_name?: string;
      quantity_note?: string;
      estimated_cost_vnd?: number;
    },
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền sửa món ăn trong thực đơn.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    const cur = (
      await this.db.query<{ id: string; tray_type: 'offering' | 'banquet'; dish_name: string }>(
        `SELECT id, tray_type, dish_name FROM public.memorial_menus
         WHERE id = $1 AND event_id = $2 AND family_id = $3`,
        [menuId, eventId, ctx.familyId],
      )
    ).rows[0];
    if (!cur) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy món ăn này.', {
        code: 'MENU_NOT_FOUND',
      });
    }

    const nextTray =
      body.tray_type === 'banquet' || body.tray_type === 'offering'
        ? body.tray_type
        : cur.tray_type;
    const nextName =
      body.dish_name !== undefined ? body.dish_name.trim() : cur.dish_name;
    if (!nextName || nextName.length > 120) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên món ăn phải từ 1 đến 120 ký tự.',
        { code: 'INVALID_DISH_NAME', field: 'dish_name' },
      );
    }

    const dup = (
      await this.db.query<{ id: string }>(
        `SELECT id FROM public.memorial_menus
         WHERE event_id = $1 AND family_id = $2 AND tray_type = $3
           AND lower(btrim(dish_name)) = lower(btrim($4))
           AND id <> $5
         LIMIT 1`,
        [eventId, ctx.familyId, nextTray, nextName, menuId],
      )
    ).rows[0];
    if (dup) {
      throwV2Error(
        HttpStatus.CONFLICT,
        `Món "${nextName}" đã có trong ${nextTray === 'offering' ? 'Mâm cúng bàn thờ' : 'Mâm tiệc đãi khách'} rồi.`,
        { code: 'DUPLICATE_MENU_DISH', field: 'dish_name' },
      );
    }

    const row = (
      await this.db.query(
        `UPDATE public.memorial_menus
         SET tray_type = $1,
             dish_name = $2,
             quantity_note = COALESCE($3, quantity_note),
             estimated_cost_vnd = COALESCE($4, estimated_cost_vnd)
         WHERE id = $5 AND event_id = $6 AND family_id = $7
         RETURNING id, tray_type, dish_name, source_food_id, quantity_note,
                   estimated_cost_vnd::int, sort_order::int`,
        [
          nextTray,
          nextName,
          body.quantity_note !== undefined ? body.quantity_note.trim() : null,
          body.estimated_cost_vnd !== undefined
            ? Math.max(0, Number(body.estimated_cost_vnd) || 0)
            : null,
          menuId,
          eventId,
          ctx.familyId,
        ],
      )
    ).rows[0];

    return { menu: row };
  }

  async deleteMenu(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    menuId: string,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền xóa món ăn khỏi thực đơn.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.db.query(
      'DELETE FROM public.memorial_menus WHERE id = $1 AND event_id = $2 AND family_id = $3',
      [menuId, eventId, ctx.familyId],
    );
    return { deleted: true, id: menuId };
  }

  async addMenusFromFavorites(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền thêm món vào thực đơn.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.ensureEventExists(ctx.familyId, eventId);

    const foods = (
      await this.db.query<{
        id: string;
        food_name: string;
        notes: string | null;
      }>(
        `SELECT mff.id, mff.food_name, mff.notes
         FROM public.memorial_event_subjects mes
         JOIN public.member_favorite_foods mff ON mff.member_id = mes.member_id
         WHERE mes.event_id = $1 AND mes.family_id = $2
         ORDER BY mff.food_name ASC`,
        [eventId, ctx.familyId],
      )
    ).rows;

    const existing = (
      await this.db.query<{ dish_name: string }>(
        `SELECT dish_name FROM public.memorial_menus
         WHERE event_id = $1 AND family_id = $2 AND tray_type = 'offering'`,
        [eventId, ctx.familyId],
      )
    ).rows;
    const existingSet = new Set(
      existing.map((e) => e.dish_name.trim().toLowerCase()),
    );

    const added: Array<{ id: string; dish_name: string }> = [];
    for (const f of foods) {
      const normalized = f.food_name.trim().toLowerCase();
      if (!normalized || existingSet.has(normalized)) continue;
      existingSet.add(normalized);
      const id = randomUUID();
      await this.db.query(
        `INSERT INTO public.memorial_menus (
           id, event_id, family_id, tray_type, dish_name,
           source_food_id, quantity_note
         ) VALUES ($1, $2, $3, 'offering', $4, $5, $6)`,
        [
          id,
          eventId,
          ctx.familyId,
          f.food_name.trim(),
          f.id,
          f.notes?.trim() || 'Món cụ thích',
        ],
      );
      added.push({ id, dish_name: f.food_name.trim() });
    }

    return { added_count: added.length, added };
  }

  // ==================== P3-03: TASKS V2 & TEMPLATES ====================

  async listTaskTemplates(auth: V2AuthContext, familyId: string) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    const rows = (
      await this.db.query<{
        id: string;
        family_id: string | null;
        region_dialect: string;
        name: string;
        items: TaskTemplateItem[];
      }>(
        `SELECT id, family_id, region_dialect, name, items
         FROM public.task_templates
         WHERE family_id IS NULL OR family_id = $1
         ORDER BY family_id NULLS FIRST, name ASC`,
        [ctx.familyId],
      )
    ).rows;
    return { templates: rows };
  }

  async applyTaskTemplate(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    templateId: string,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền áp dụng mẫu công việc.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    const event = await this.ensureEventExists(ctx.familyId, eventId);
    if (!templateId || !UUID_RE.test(templateId)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Mã mẫu công việc không hợp lệ.', {
        code: 'INVALID_TEMPLATE_ID',
      });
    }

    const tpl = (
      await this.db.query<{ name: string; items: TaskTemplateItem[] }>(
        `SELECT name, items FROM public.task_templates
         WHERE id = $1 AND (family_id IS NULL OR family_id = $2)`,
        [templateId, ctx.familyId],
      )
    ).rows[0];
    if (!tpl) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy mẫu công việc.', {
        code: 'TEMPLATE_NOT_FOUND',
      });
    }

    const existing = (
      await this.db.query<{ title: string }>(
        'SELECT title FROM public.memorial_tasks WHERE event_id = $1 AND family_id = $2',
        [event.id, ctx.familyId],
      )
    ).rows;
    const existingSet = new Set(existing.map((e) => e.title.trim().toLowerCase()));

    let addedCount = 0;
    const items = Array.isArray(tpl.items) ? tpl.items : [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      const title = item?.title?.trim();
      if (!title || existingSet.has(title.toLowerCase())) continue;
      existingSet.add(title.toLowerCase());
      const offset = Math.max(0, Number(item.offset_days_before ?? 0));
      const due = addDaysIso(event.main_solar_date, -offset);
      const cat =
        item.category && TASK_CATEGORIES.has(item.category)
          ? item.category
          : 'other';
      await this.db.query(
        `INSERT INTO public.memorial_tasks (
           id, event_id, family_id, title, category, status, due_date, sort_order, created_by
         ) VALUES ($1, $2, $3, $4, $5, 'todo', $6::date, $7, $8)`,
        [
          randomUUID(),
          event.id,
          ctx.familyId,
          title,
          cat,
          due,
          existing.length + addedCount,
          auth.user.id,
        ],
      );
      addedCount++;
    }

    return { applied_template: tpl.name, added_count: addedCount };
  }

  async createTask(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    body: {
      title?: string;
      description?: string;
      category?: string;
      due_date?: string | null;
      assigned_to?: string | null;
      assignee_ids?: string[];
    },
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Chỉ Trưởng tộc, Phó ban hoặc Biên tập viên mới được thêm công việc.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    const event = await this.ensureEventExists(ctx.familyId, eventId);

    const title = body.title?.trim() ?? '';
    if (!title || title.length > 140) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên công việc phải từ 1 đến 140 ký tự.',
        { code: 'INVALID_TASK_TITLE', field: 'title' },
      );
    }

    const category =
      body.category && TASK_CATEGORIES.has(body.category)
        ? body.category
        : 'other';

    let dueDate: string | null = null;
    if (body.due_date?.trim()) {
      const candidate = body.due_date.trim();
      if (!ISO_DATE_RE.test(candidate)) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Hạn hoàn thành không hợp lệ (định dạng YYYY-MM-DD).',
          { code: 'INVALID_DUE_DATE', field: 'due_date' },
        );
      }
      if (candidate > event.main_solar_date) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          `Hạn hoàn thành phải trước hoặc đúng ngày Chính giỗ (${event.main_solar_date}).`,
          { code: 'TASK_DUE_AFTER_EVENT', field: 'due_date' },
        );
      }
      dueDate = candidate;
    }

    const assigneeIds = Array.from(
      new Set([
        ...(Array.isArray(body.assignee_ids) ? body.assignee_ids : []),
        ...(body.assigned_to ? [body.assigned_to] : []),
      ].filter((id) => UUID_RE.test(id))),
    );
    const primaryAssignedTo = assigneeIds[0] ?? null;

    const id = randomUUID();
    try {
      await this.db.query(
        `INSERT INTO public.memorial_tasks (
           id, event_id, family_id, title, description, category,
           status, due_date, assigned_to, created_by
         ) VALUES ($1, $2, $3, $4, $5, $6, 'todo', $7::date, $8, $9)`,
        [
          id,
          event.id,
          ctx.familyId,
          title,
          body.description?.trim() ?? '',
          category,
          dueDate,
          primaryAssignedTo,
          auth.user.id,
        ],
      );
      for (const uid of assigneeIds) {
        await this.db.query(
          `INSERT INTO public.memorial_task_assignees (task_id, family_id, user_id)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [id, ctx.familyId, uid],
        );
      }
    } catch (err) {
      mapPgErrorToV2(err);
    }

    const row = (
      await this.db.query(
        `SELECT t.id, t.title, t.description, t.category, t.status,
                to_char(t.due_date, 'YYYY-MM-DD') AS due_date,
                t.assigned_to, up.full_name AS assigned_to_name,
                t.completed_by, t.completed_at::text, t.sort_order::int,
                t.created_at::text
         FROM public.memorial_tasks t
         LEFT JOIN public.user_profiles up ON up.id = t.assigned_to
         WHERE t.id = $1`,
        [id],
      )
    ).rows[0];
    const assignees = (
      await this.db.query<{ user_id: string; full_name: string }>(
        `SELECT mta.user_id, up.full_name
         FROM public.memorial_task_assignees mta
         JOIN public.user_profiles up ON up.id = mta.user_id
         WHERE mta.task_id = $1 ORDER BY mta.assigned_at ASC`,
        [id],
      )
    ).rows;

    return { task: { ...row, assignees } };
  }

  async updateTask(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    taskId: string,
    body: {
      title?: string;
      description?: string;
      category?: string;
      status?: 'todo' | 'in_progress' | 'done';
      due_date?: string | null;
      assigned_to?: string | null;
      assignee_ids?: string[];
      claim?: boolean;
      unclaim?: boolean;
    },
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    const event = await this.ensureEventExists(ctx.familyId, eventId);

    const cur = (
      await this.db.query<{
        id: string;
        assigned_to: string | null;
        status: string;
      }>(
        `SELECT id, assigned_to, status
         FROM public.memorial_tasks
         WHERE id = $1 AND event_id = $2 AND family_id = $3`,
        [taskId, event.id, ctx.familyId],
      )
    ).rows[0];

    if (!cur) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy công việc này.', {
        code: 'TASK_NOT_FOUND',
      });
    }

    const existingAssignees = (
      await this.db.query<{ user_id: string }>(
        'SELECT user_id FROM public.memorial_task_assignees WHERE task_id = $1',
        [taskId],
      )
    ).rows.map((r) => r.user_id);
    if (existingAssignees.length === 0 && cur.assigned_to) {
      existingAssignees.push(cur.assigned_to);
    }

    // Member self-claim / unclaim or status update permission check
    if (!ctx.canEdit) {
      const wantsFieldEdit =
        body.title !== undefined ||
        body.description !== undefined ||
        body.category !== undefined ||
        body.due_date !== undefined ||
        body.assignee_ids !== undefined;
      if (wantsFieldEdit) {
        throwV2Error(
          HttpStatus.FORBIDDEN,
          'Thành viên chỉ có thể nhận việc hoặc cập nhật tiến độ công việc.',
          { code: 'INSUFFICIENT_ROLE' },
        );
      }

      if (
        body.status !== undefined &&
        existingAssignees.length > 0 &&
        !existingAssignees.includes(auth.user.id) &&
        !body.claim
      ) {
        throwV2Error(
          HttpStatus.FORBIDDEN,
          'Chỉ người phụ trách hoặc Quản trị viên mới được đổi trạng thái việc này.',
          { code: 'INSUFFICIENT_ROLE' },
        );
      }
    }

    // Resolve next assignee list
    let nextAssigneeIds: string[] | null = null;
    if (ctx.canEdit && Array.isArray(body.assignee_ids)) {
      nextAssigneeIds = Array.from(
        new Set(body.assignee_ids.filter((id) => UUID_RE.test(id))),
      );
    } else if (body.claim) {
      nextAssigneeIds = Array.from(new Set([...existingAssignees, auth.user.id]));
    } else if (body.unclaim) {
      nextAssigneeIds = existingAssignees.filter((id) => id !== auth.user.id);
    }

    if (nextAssigneeIds !== null) {
      body.assigned_to = nextAssigneeIds[0] ?? null;
    }

    if (body.status !== undefined && !TASK_STATUSES.has(body.status)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Trạng thái công việc không hợp lệ.', {
        code: 'INVALID_TASK_STATUS',
      });
    }

    let dueDateValue: string | null = null;
    const hasDueDate = body.due_date !== undefined;
    if (hasDueDate && body.due_date?.trim()) {
      const candidate = body.due_date.trim();
      if (!ISO_DATE_RE.test(candidate)) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Hạn hoàn thành không hợp lệ (định dạng YYYY-MM-DD).',
          { code: 'INVALID_DUE_DATE', field: 'due_date' },
        );
      }
      if (candidate > event.main_solar_date) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          `Hạn hoàn thành phải trước hoặc đúng ngày Chính giỗ (${event.main_solar_date}).`,
          { code: 'TASK_DUE_AFTER_EVENT', field: 'due_date' },
        );
      }
      dueDateValue = candidate;
    }

    const nextStatus = body.status ?? cur.status;
    const isNowDone = nextStatus === 'done';
    const hasAssigned = body.assigned_to !== undefined;
    const assignedVal =
      body.assigned_to && UUID_RE.test(body.assigned_to)
        ? body.assigned_to
        : null;

    try {
      await this.db.query(
        `UPDATE public.memorial_tasks
         SET title = COALESCE($1, title),
             description = COALESCE($2, description),
             category = COALESCE($3, category),
             status = $4,
             due_date = CASE WHEN $5::boolean THEN $6::date ELSE due_date END,
             assigned_to = CASE WHEN $7::boolean THEN $8::uuid ELSE assigned_to END,
             completed_by = CASE WHEN $9::boolean THEN $10::uuid ELSE NULL END,
             completed_at = CASE WHEN $9::boolean THEN COALESCE(completed_at, now()) ELSE NULL END,
             updated_at = now()
         WHERE id = $11 AND event_id = $12 AND family_id = $13`,
        [
          body.title?.trim() || null,
          body.description !== undefined ? body.description.trim() : null,
          body.category && TASK_CATEGORIES.has(body.category)
            ? body.category
            : null,
          nextStatus,
          hasDueDate,
          dueDateValue,
          hasAssigned,
          assignedVal,
          isNowDone,
          auth.user.id,
          taskId,
          event.id,
          ctx.familyId,
        ],
      );

      if (nextAssigneeIds !== null) {
        await this.db.query(
          'DELETE FROM public.memorial_task_assignees WHERE task_id = $1',
          [taskId],
        );
        for (const uid of nextAssigneeIds) {
          await this.db.query(
            `INSERT INTO public.memorial_task_assignees (task_id, family_id, user_id)
             VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
            [taskId, ctx.familyId, uid],
          );
        }
      }
    } catch (err) {
      mapPgErrorToV2(err);
    }

    const row = (
      await this.db.query(
        `SELECT t.id, t.title, t.description, t.category, t.status,
                to_char(t.due_date, 'YYYY-MM-DD') AS due_date,
                t.assigned_to, up.full_name AS assigned_to_name,
                t.completed_by, t.completed_at::text, t.sort_order::int,
                t.created_at::text
         FROM public.memorial_tasks t
         LEFT JOIN public.user_profiles up ON up.id = t.assigned_to
         WHERE t.id = $1`,
        [taskId],
      )
    ).rows[0];
    const assignees = (
      await this.db.query<{ user_id: string; full_name: string }>(
        `SELECT mta.user_id, up.full_name
         FROM public.memorial_task_assignees mta
         JOIN public.user_profiles up ON up.id = mta.user_id
         WHERE mta.task_id = $1 ORDER BY mta.assigned_at ASC`,
        [taskId],
      )
    ).rows;

    return { task: { ...row, assignees } };
  }

  async deleteTask(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    taskId: string,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền xóa công việc.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.db.query(
      'DELETE FROM public.memorial_tasks WHERE id = $1 AND event_id = $2 AND family_id = $3',
      [taskId, eventId, ctx.familyId],
    );
    return { deleted: true, id: taskId };
  }

  // ==================== P3-04: RSVP V2 & PUBLIC ZALO LINK ====================

  private validateRsvpInput(body: {
    household_name?: string;
    rsvp_status?: string;
    guest_count?: number | null;
    remote_tribute_message?: string | null;
  }) {
    const status = body.rsvp_status ?? 'pending';
    if (!RSVP_STATUSES.has(status)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Trạng thái phản hồi không hợp lệ.', {
        code: 'INVALID_RSVP_STATUS',
      });
    }
    let guestCount: number | null =
      body.guest_count === undefined || body.guest_count === null
        ? null
        : Number(body.guest_count);
    if (status === 'confirmed') {
      if (
        guestCount === null ||
        !Number.isInteger(guestCount) ||
        guestCount < 1 ||
        guestCount > 50
      ) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Khi xác nhận "Có về", số người tham dự phải từ 1 đến 50.',
          { code: 'INVALID_GUEST_COUNT', field: 'guest_count' },
        );
      }
    } else if (guestCount !== null && guestCount < 0) {
      guestCount = 0;
    }

    const tribute = body.remote_tribute_message?.trim() || null;
    if (tribute && tribute.length > 500) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Lời nhắn thắp hương từ xa không quá 500 ký tự.',
        { code: 'TRIBUTE_TOO_LONG', field: 'remote_tribute_message' },
      );
    }

    return { status, guestCount, tribute };
  }

  async createRsvp(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    body: {
      household_name?: string;
      contact_phone?: string | null;
      rsvp_status?: 'pending' | 'confirmed' | 'maybe' | 'declined';
      guest_count?: number | null;
      remote_tribute_message?: string | null;
      is_self?: boolean;
    },
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    await this.ensureEventExists(ctx.familyId, eventId);

    const isSelf = Boolean(body.is_self) || !ctx.canEdit;
    const householdName = (
      body.household_name?.trim() ||
      (isSelf ? `Gia đình ${auth.user.full_name}` : '')
    ).trim();

    if (!householdName || householdName.length > 100) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên hộ gia đình phải từ 1 đến 100 ký tự.',
        { code: 'INVALID_HOUSEHOLD_NAME', field: 'household_name' },
      );
    }

    const { status, guestCount, tribute } = this.validateRsvpInput(body);
    const id = randomUUID();
    const respondedVia = isSelf ? 'in_app' : 'admin_manual';

    const row = (
      await this.db.query(
        `INSERT INTO public.memorial_rsvps (
           id, event_id, family_id, user_id, household_name, contact_phone,
           rsvp_status, guest_count, remote_tribute_message, responded_via, responded_at
         ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11)
         RETURNING id, user_id, household_name, contact_phone, rsvp_status,
                   guest_count::int, remote_tribute_message, responded_via,
                   responded_at::text, updated_at::text`,
        [
          id,
          eventId,
          ctx.familyId,
          isSelf ? auth.user.id : null,
          householdName,
          body.contact_phone?.trim() || null,
          status,
          guestCount,
          tribute,
          respondedVia,
          status !== 'pending' ? new Date().toISOString() : null,
        ],
      )
    ).rows[0];

    return { rsvp: row };
  }

  async updateRsvp(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    rsvpId: string,
    body: {
      household_name?: string;
      contact_phone?: string | null;
      rsvp_status?: 'pending' | 'confirmed' | 'maybe' | 'declined';
      guest_count?: number | null;
      remote_tribute_message?: string | null;
    },
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    const cur = (
      await this.db.query<{
        id: string;
        user_id: string | null;
        household_name: string;
        rsvp_status: string;
        guest_count: number | null;
        remote_tribute_message: string | null;
      }>(
        `SELECT id, user_id, household_name, rsvp_status, guest_count::int, remote_tribute_message
         FROM public.memorial_rsvps
         WHERE id = $1 AND event_id = $2 AND family_id = $3`,
        [rsvpId, eventId, ctx.familyId],
      )
    ).rows[0];

    if (!cur) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy phản hồi RSVP này.', {
        code: 'RSVP_NOT_FOUND',
      });
    }
    if (!ctx.canEdit && cur.user_id !== auth.user.id) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền sửa phản hồi của hộ gia đình khác.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }

    const nextName =
      body.household_name !== undefined
        ? body.household_name.trim()
        : cur.household_name;
    if (!nextName || nextName.length > 100) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên hộ gia đình phải từ 1 đến 100 ký tự.',
        { code: 'INVALID_HOUSEHOLD_NAME', field: 'household_name' },
      );
    }

    const { status, guestCount, tribute } = this.validateRsvpInput({
      rsvp_status: body.rsvp_status ?? cur.rsvp_status,
      guest_count:
        body.guest_count !== undefined ? body.guest_count : cur.guest_count,
      remote_tribute_message:
        body.remote_tribute_message !== undefined
          ? body.remote_tribute_message
          : cur.remote_tribute_message,
    });

    const row = (
      await this.db.query(
        `UPDATE public.memorial_rsvps
         SET household_name = $1,
             contact_phone = CASE WHEN $2::boolean THEN $3 ELSE contact_phone END,
             rsvp_status = $4,
             guest_count = $5,
             remote_tribute_message = $6,
             responded_at = CASE WHEN $4 <> 'pending' THEN COALESCE(responded_at, now()) ELSE responded_at END,
             updated_at = now()
         WHERE id = $7 AND event_id = $8 AND family_id = $9
         RETURNING id, user_id, household_name, contact_phone, rsvp_status,
                   guest_count::int, remote_tribute_message, responded_via,
                   responded_at::text, updated_at::text`,
        [
          nextName,
          body.contact_phone !== undefined,
          body.contact_phone?.trim() || null,
          status,
          guestCount,
          tribute,
          rsvpId,
          eventId,
          ctx.familyId,
        ],
      )
    ).rows[0];

    return { rsvp: row };
  }

  async deleteRsvp(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    rsvpId: string,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    const cur = (
      await this.db.query<{ user_id: string | null }>(
        'SELECT user_id FROM public.memorial_rsvps WHERE id = $1 AND event_id = $2 AND family_id = $3',
        [rsvpId, eventId, ctx.familyId],
      )
    ).rows[0];
    if (!cur) return { deleted: true, id: rsvpId };
    if (!ctx.canEdit && cur.user_id !== auth.user.id) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền xóa phản hồi này.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.db.query(
      'DELETE FROM public.memorial_rsvps WHERE id = $1 AND event_id = $2 AND family_id = $3',
      [rsvpId, eventId, ctx.familyId],
    );
    return { deleted: true, id: rsvpId };
  }

  async createInviteLink(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    body: {
      label?: string;
      allow_rsvp?: boolean;
      allow_tribute?: boolean;
    },
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Chỉ Trưởng tộc, Phó ban hoặc Biên tập viên mới được tạo link mời Zalo.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    if (!ctx.features.rsvp_links) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Tính năng Link mời Zalo & Thắp hương từ xa dành cho gói Gia Đình Pro hoặc Nhà Thờ Tổ.',
        { code: 'FEATURE_LOCKED', feature: 'rsvp_links' },
      );
    }
    const event = await this.ensureEventExists(ctx.familyId, eventId);

    const token = randomBytes(18).toString('base64url');
    const tokenHash = hashToken(token);
    const expiryIso = `${addDaysIso(event.main_solar_date, 3)}T23:59:59+07:00`;
    const minExpiry = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000);
    const eventExpiry = new Date(expiryIso);
    const expiresAt =
      eventExpiry.getTime() > Date.now()
        ? eventExpiry.toISOString()
        : minExpiry.toISOString();

    const id = randomUUID();
    const label = body.label?.trim() || 'Mời qua Zalo dòng họ';
    const allowRsvp = body.allow_rsvp ?? true;
    const allowTribute = body.allow_tribute ?? true;

    await this.db.query(
      `INSERT INTO public.memorial_invite_links (
         id, event_id, family_id, token_hash, label,
         allow_rsvp, allow_tribute, expires_at, created_by
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8::timestamptz, $9)`,
      [
        id,
        event.id,
        ctx.familyId,
        tokenHash,
        label,
        allowRsvp,
        allowTribute,
        expiresAt,
        auth.user.id,
      ],
    );

    return {
      link: {
        id,
        token,
        share_path: `/rsvp/${token}`,
        label,
        allow_rsvp: allowRsvp,
        allow_tribute: allowTribute,
        expires_at: expiresAt,
      },
    };
  }

  async revokeInviteLink(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    linkId: string,
  ) {
    const ctx = await this.resolveFamilyAccess(familyId, auth.user.id);
    if (!ctx.canEdit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền thu hồi link mời.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    await this.db.query(
      `UPDATE public.memorial_invite_links
       SET revoked_at = now()
       WHERE id = $1 AND event_id = $2 AND family_id = $3 AND revoked_at IS NULL`,
      [linkId, eventId, ctx.familyId],
    );
    return { revoked: true, id: linkId };
  }

  private async resolvePublicLink(rawToken: string) {
    const token = rawToken.trim();
    if (!token || token.length < 10) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Liên kết mời không hợp lệ.', {
        code: 'INVITE_LINK_INVALID',
      });
    }
    const tokenHash = hashToken(token);
    const row = (
      await this.db.query<{
        link_id: string;
        event_id: string;
        family_id: string;
        label: string | null;
        allow_rsvp: boolean;
        allow_tribute: boolean;
        expires_at: string;
        revoked_at: string | null;
        family_name: string;
        family_hometown: string | null;
        title: string;
        event_type: string;
        anniversary_kind: string;
        lunar_day: number | null;
        lunar_month: number | null;
        lunar_year: number;
        is_lunar_leap: boolean;
        eve_solar_date: string;
        main_solar_date: string;
        eve_time: string;
        main_time: string;
        location_name: string | null;
        location_address: string | null;
        status: string;
      }>(
        `SELECT l.id AS link_id, l.event_id, l.family_id, l.label,
                l.allow_rsvp, l.allow_tribute, l.expires_at::text, l.revoked_at::text,
                f.name AS family_name, f.hometown AS family_hometown,
                e.title, e.event_type, e.anniversary_kind,
                e.lunar_day::int, e.lunar_month::int, e.lunar_year::int, e.is_lunar_leap,
                to_char(e.eve_solar_date, 'YYYY-MM-DD') AS eve_solar_date,
                to_char(e.main_solar_date, 'YYYY-MM-DD') AS main_solar_date,
                to_char(e.eve_time, 'HH24:MI') AS eve_time,
                to_char(e.main_time, 'HH24:MI') AS main_time,
                e.location_name, e.location_address, e.status
         FROM public.memorial_invite_links l
         JOIN public.memorial_events e ON e.id = l.event_id AND e.family_id = l.family_id
         JOIN public.families f ON f.id = l.family_id
         WHERE l.token_hash = $1`,
        [tokenHash],
      )
    ).rows[0];

    if (!row) {
      throwV2Error(
        HttpStatus.NOT_FOUND,
        'Liên kết mời dự giỗ không tồn tại hoặc đã bị xóa.',
        { code: 'INVITE_LINK_NOT_FOUND' },
      );
    }
    if (row.revoked_at) {
      throwV2Error(
        HttpStatus.GONE,
        'Liên kết mời dự giỗ này đã được gia đình thu hồi.',
        { code: 'INVITE_LINK_REVOKED' },
      );
    }
    if (new Date(row.expires_at).getTime() < Date.now()) {
      throwV2Error(
        HttpStatus.GONE,
        'Liên kết mời dự giỗ này đã hết hạn.',
        { code: 'INVITE_LINK_EXPIRED' },
      );
    }
    if (row.status === 'cancelled') {
      throwV2Error(
        HttpStatus.GONE,
        'Sự kiện giỗ này đã được gia đình hủy.',
        { code: 'EVENT_CANCELLED' },
      );
    }
    return row;
  }

  async getPublicRsvp(rawToken: string) {
    const link = await this.resolvePublicLink(rawToken);
    const subjects = (
      await this.db.query<{ full_name: string; honorific: string | null }>(
        `SELECT fm.full_name, fm.honorific
         FROM public.memorial_event_subjects mes
         JOIN public.family_members fm ON fm.id = mes.member_id
         WHERE mes.event_id = $1 AND mes.family_id = $2
         ORDER BY mes.is_primary DESC, fm.full_name ASC`,
        [link.event_id, link.family_id],
      )
    ).rows;

    const tributes = (
      await this.db.query<{
        id: string;
        household_name: string;
        remote_tribute_message: string;
        responded_at: string | null;
      }>(
        `SELECT id, household_name, remote_tribute_message, responded_at::text
         FROM public.memorial_rsvps
         WHERE event_id = $1 AND family_id = $2
           AND remote_tribute_message IS NOT NULL
           AND btrim(remote_tribute_message) <> ''
         ORDER BY responded_at DESC NULLS LAST, updated_at DESC
         LIMIT 50`,
        [link.event_id, link.family_id],
      )
    ).rows;

    return {
      family_name: link.family_name,
      family_hometown: link.family_hometown,
      event: {
        title: link.title,
        event_type: link.event_type,
        anniversary_kind: link.anniversary_kind,
        lunar_day: link.lunar_day,
        lunar_month: link.lunar_month,
        lunar_year: link.lunar_year,
        is_lunar_leap: link.is_lunar_leap,
        eve_solar_date: link.eve_solar_date,
        main_solar_date: link.main_solar_date,
        eve_time: link.eve_time,
        main_time: link.main_time,
        location_name: link.location_name,
        location_address: link.location_address,
        status: link.status,
      },
      subjects: subjects.map((s) =>
        s.honorific ? `${s.honorific} ${s.full_name}` : s.full_name,
      ),
      allow_rsvp: link.allow_rsvp,
      allow_tribute: link.allow_tribute,
      tributes,
    };
  }

  async submitPublicRsvp(
    rawToken: string,
    body: {
      household_name?: string;
      contact_phone?: string | null;
      rsvp_status?: 'confirmed' | 'maybe' | 'declined';
      guest_count?: number | null;
      remote_tribute_message?: string | null;
    },
  ) {
    const link = await this.resolvePublicLink(rawToken);
    if (!link.allow_rsvp) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Liên kết này không mở form xác nhận tham dự.',
        { code: 'RSVP_DISABLED' },
      );
    }

    const householdName = body.household_name?.trim() ?? '';
    if (!householdName || householdName.length > 100) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Vui lòng nhập tên gia đình hoặc họ tên của bạn (1–100 ký tự).',
        { code: 'INVALID_HOUSEHOLD_NAME', field: 'household_name' },
      );
    }

    const { status, guestCount, tribute } = this.validateRsvpInput({
      rsvp_status: body.rsvp_status ?? 'confirmed',
      guest_count: body.guest_count,
      remote_tribute_message: link.allow_tribute
        ? body.remote_tribute_message
        : null,
    });

    const id = randomUUID();
    await this.db.query(
      `INSERT INTO public.memorial_rsvps (
         id, event_id, family_id, household_name, contact_phone,
         rsvp_status, guest_count, remote_tribute_message,
         responded_via, invite_link_id, responded_at
       ) VALUES ($1, $2, $3, $4, $5, $6, $7, $8, 'guest_link', $9, now())`,
      [
        id,
        link.event_id,
        link.family_id,
        householdName,
        body.contact_phone?.trim() || null,
        status,
        guestCount,
        tribute,
        link.link_id,
      ],
    );

    return {
      saved: true,
      id,
      message:
        status === 'confirmed'
          ? 'Gia đình đã nhận thông tin tham dự của bạn. Rất mong được đón tiếp!'
          : tribute
            ? 'Gia đình đã nhận lời nhắn thắp hương từ xa của bạn.'
            : 'Gia đình đã ghi nhận phản hồi của bạn.',
    };
  }

  // ==================== P3-05: UPGRADED ICS EXPORT ====================

  async exportEventsIcs(auth: V2AuthContext, familyId: string, year?: number) {
    const list = await this.listEvents(auth, familyId, year);
    const records: MemorialEventRecord[] = [];

    for (const ev of list.events) {
      if (ev.status === 'cancelled') continue;
      const lunarStr =
        ev.lunar_day && ev.lunar_month
          ? `${ev.lunar_day}/${ev.lunar_month}${ev.is_lunar_leap ? ' nhuận' : ''}/${ev.lunar_year} âm lịch`
          : `Năm ${ev.lunar_year} âm lịch`;
      const placeParts = [ev.location_name, ev.location_address].filter(Boolean);
      const kindMap: Record<string, string> = {
        tieu_tuong: 'Tiểu tường',
        dai_tuong: 'Đại tường',
        cat_ky: 'Cát kỵ',
        hiep_ky: 'Giỗ ghép (Hiệp kỵ)',
        holiday: 'Lễ chung dòng họ',
      };
      records.push({
        id: ev.id,
        date: ev.main_solar_date,
        title: ev.title,
        lunar: lunarStr,
        place: placeParts.join(' · ') || 'Nhà thờ họ / Gia đình',
        kind: kindMap[ev.anniversary_kind] ?? 'Cát kỵ',
        note: `Mâm cúng: ${ev.offering_trays} · Mâm tiệc: ${ev.banquet_trays} · Khách xác nhận: ${ev.rsvp_summary.confirmed_guests}`,
        time: ev.main_time || '10:00',
        eve_date: ev.eve_solar_date,
        eve_lunar: lunarStr,
        eve_time: ev.eve_time || '17:00',
        tasks: [],
        households: [],
      });
    }

    for (const s of list.suggestions) {
      records.push({
        id: s.suggestion_key,
        date: s.main_solar_date,
        title: s.title,
        lunar: s.lunar_text,
        place: 'Chưa cập nhật địa điểm',
        kind: s.kind_label,
        note: s.note || 'Gợi ý từ lịch âm gia phả',
        time: s.main_time || '10:00',
        eve_date: s.eve_solar_date,
        eve_lunar: s.lunar_text,
        eve_time: s.eve_time || '17:00',
        tasks: [],
        households: [],
      });
    }

    records.sort((a, b) => a.date.localeCompare(b.date));
    const ics = buildMemorialsIcs(records, {
      calendarName: `Lịch giỗ Hương Hỏa · ${list.year}`,
    });

    return {
      filename: `lich-gio-huong-hoa-${list.year}.ics`,
      content: ics,
    };
  }
}
