import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type {
  FamilyMemberRecord,
  SaveFamilyMemberDto,
} from '../../family/dto/save-family-member.dto.js';
import { buildMemorialsIcs } from '../../family/ics.js';
import { buildMemorials } from '../../family/memorial.js';
import { LocalDbService } from '../../local-db/local-db.service.js';
import type {
  HouseholdResponse,
  MemorialHouseholdItem,
  MemorialTaskItem,
} from '../../preparations/dto/preparations.dto.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { mapPgErrorToV2, throwV2Error } from '../common/v2-errors.js';
import type { V2Role } from '../families/v2-families.service.js';
import { V2MailService } from '../mail/v2-mail.service.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

const RSVP_TO_HOUSEHOLD: Record<string, HouseholdResponse> = {
  pending: 'Chưa trả lời',
  confirmed: 'Có về',
  maybe: 'Chưa trả lời',
  declined: 'Không về',
};

const HOUSEHOLD_TO_RSVP: Record<string, 'pending' | 'confirmed' | 'declined'> = {
  '': 'pending',
  'Chưa trả lời': 'pending',
  'Có về': 'confirmed',
  'Không về': 'declined',
};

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

@Injectable()
export class V2WorkspaceService {
  constructor(
    private readonly db: LocalDbService,
    private readonly mail: V2MailService,
  ) {}

  private async resolveFamilyContext(familyId: string | undefined, userId: string) {
    let targetId = familyId?.trim();
    if (!targetId) {
      const list = (
        await this.db.query<{ family_id: string }>(
          `SELECT family_id FROM public.family_memberships
           WHERE user_id = $1 AND status = 'active'
           ORDER BY joined_at ASC LIMIT 2`,
          [userId],
        )
      ).rows;
      if (list.length === 1) targetId = list[0].family_id;
    }
    if (!targetId || !UUID_RE.test(targetId)) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Vui lòng chọn gia phả hợp lệ.', {
        code: 'ACCESS_REVOKED',
      });
    }
    const row = (
      await this.db.query<{
        role: V2Role;
        status: string;
        family_name: string;
        lineage_name: string | null;
        hometown: string | null;
        avatar_url: string | null;
        plan_code: string;
        effective_seat_limit: number | null;
      }>(
        `SELECT fm.role, fm.status, f.name AS family_name,
                f.lineage_name, f.hometown, f.avatar_url,
                ve.plan_code, ve.effective_seat_limit
         FROM public.family_memberships fm
         JOIN public.families f ON f.id = fm.family_id
         JOIN public.v_family_entitlements ve ON ve.family_id = f.id
         WHERE fm.family_id = $1 AND fm.user_id = $2`,
        [targetId, userId],
      )
    ).rows[0];
    if (!row || row.status !== 'active') {
      throwV2Error(HttpStatus.FORBIDDEN, 'Bạn chưa có quyền truy cập gia phả này.', {
        code: 'ACCESS_REVOKED',
      });
    }
    const isAdmin = row.role === 'owner' || row.role === 'admin';
    return {
      familyId: targetId,
      v2Role: row.role,
      uiRole: (isAdmin ? 'Admin' : 'Member') as 'Admin' | 'Member',
      isAdmin,
      canEditTree: isAdmin || row.role === 'editor',
      familyName: row.family_name,
      familyLineageName: row.lineage_name,
      familyHometown: row.hometown,
      familyAvatarUrl: row.avatar_url,
      planCode: row.plan_code,
      memberLimit: row.effective_seat_limit,
    };
  }

  async getSessionUser(auth: V2AuthContext, familyId?: string) {
    if (!familyId) {
      return {
        user: {
          id: auth.user.id,
          email: auth.user.email,
          full_name: auth.user.full_name,
          must_change_password: auth.user.must_change_password,
        },
      };
    }
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const planCompat =
      ctx.planCode === 'FREE'
        ? 'small'
        : ctx.planCode === 'FAMILY_PRO'
          ? 'big'
          : 'payg';
    return {
      user: {
        id: auth.user.id,
        email: auth.user.email,
        full_name: auth.user.full_name,
        phone: auth.user.phone,
        avatar_path: auth.user.avatar_path,
        must_change_password: auth.user.must_change_password,
        role: ctx.uiRole,
        v2_role: ctx.v2Role,
        family_owner_id: ctx.familyId,
        family_name: ctx.familyName,
        family_lineage_name: ctx.familyLineageName,
        family_hometown: ctx.familyHometown,
        family_avatar_url: ctx.familyAvatarUrl,
        plan: planCompat,
        plan_code: ctx.planCode,
        member_limit: ctx.memberLimit,
      },
    };
  }

  async loadFamilyMembers(familyId: string, includeHidden: boolean): Promise<FamilyMemberRecord[]> {
    const rows = (
      await this.db.query<{
        id: string;
        full_name: string;
        gender: string;
        generation: number;
        birth_year: number | null;
        death_year: number | null;
        southern_rank: string | null;
        father_id: string | null;
        mother_id: string | null;
        honorific: string | null;
        is_hidden: boolean;
        is_deceased: boolean;
        death_lunar_day: number | null;
        death_lunar_month: number | null;
        death_lunar_year: number | null;
        death_lunar_is_leap: boolean | null;
        leap_month_policy: 'regular' | 'leap' | 'both' | null;
        main_worship_time: string | null;
        eve_worship_time: string | null;
        portrait_path: string | null;
        biography: string | null;
        grave_location: string | null;
        grave_map_url: string | null;
      }>(
        `SELECT m.id, m.full_name, m.gender, m.generation, m.birth_year, m.death_year,
                m.southern_rank, m.father_id, m.mother_id, m.honorific, m.is_hidden, m.is_deceased,
                dp.death_lunar_day, dp.death_lunar_month, dp.death_lunar_year,
                dp.death_lunar_is_leap, dp.leap_month_policy, dp.main_worship_time::text,
                dp.eve_worship_time::text, dp.portrait_path, dp.biography, dp.grave_location, dp.grave_map_url
         FROM public.family_members m
         LEFT JOIN public.deceased_profiles dp ON dp.member_id = m.id
         WHERE m.family_id = $1 AND m.deleted_at IS NULL AND ($2 OR m.is_hidden = false)
         ORDER BY m.generation ASC, m.full_name ASC`,
        [familyId, includeHidden],
      )
    ).rows;

    const marriages = (
      await this.db.query<{ partner_a_id: string; partner_b_id: string }>(
        'SELECT partner_a_id, partner_b_id FROM public.family_marriages WHERE family_id = $1 ORDER BY marriage_order ASC',
        [familyId],
      )
    ).rows;
    const spouseMap = new Map<string, string>();
    for (const mr of marriages) {
      if (!spouseMap.has(mr.partner_a_id)) spouseMap.set(mr.partner_a_id, mr.partner_b_id);
      if (!spouseMap.has(mr.partner_b_id)) spouseMap.set(mr.partner_b_id, mr.partner_a_id);
    }

    const foods = (
      await this.db.query<{ member_id: string; food_name: string }>(
        'SELECT member_id, food_name FROM public.member_favorite_foods WHERE family_id = $1',
        [familyId],
      )
    ).rows;
    const foodMap = new Map<string, string[]>();
    for (const f of foods) {
      const list = foodMap.get(f.member_id) ?? [];
      list.push(f.food_name);
      foodMap.set(f.member_id, list);
    }

    return rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      role: r.gender === 'female' ? 'Nữ' : 'Nam',
      generation: r.generation,
      birth_year: r.birth_year,
      death_year: r.is_deceased ? (r.death_year ?? r.death_lunar_year ?? 2000) : null,
      southern_rank: r.southern_rank,
      father_id: r.father_id,
      mother_id: r.mother_id,
      spouse_id: spouseMap.get(r.id) ?? null,
      death_lunar_year: r.death_lunar_year,
      death_lunar_leap: Boolean(r.death_lunar_is_leap),
      leap_policy: r.death_lunar_is_leap ? (r.leap_month_policy ?? 'regular') : 'regular',
      eve_worship_time: (r.eve_worship_time ?? '17:00').slice(0, 5),
      lunar_day: r.death_lunar_day,
      lunar_month: r.death_lunar_month,
      default_worship_time: (r.main_worship_time ?? '10:00').slice(0, 5),
      favorite_foods: foodMap.get(r.id) ?? [],
      honorific: r.honorific,
      portrait_url: r.portrait_path,
      biography: r.biography ?? '',
      grave_location: r.grave_location ?? '',
      grave_map_url: r.grave_map_url,
      is_hidden: r.is_hidden,
    }));
  }

  private async loadPreparationsMap(familyId: string, occasionKeyFilter?: string) {
    const events = (
      await this.db.query<{
        event_id: string;
        member_id: string;
        lunar_year: number;
        lunar_month_kind: string;
      }>(
        `SELECT mes.event_id, mes.member_id, mes.lunar_year, mes.lunar_month_kind
         FROM public.memorial_event_subjects mes
         WHERE mes.family_id = $1`,
        [familyId],
      )
    ).rows;
    const keyByEvent = new Map<string, string>();
    for (const ev of events) {
      keyByEvent.set(ev.event_id, `${ev.member_id}:${ev.lunar_year}:${ev.lunar_month_kind}`);
    }

    const taskRows = (
      await this.db.query<{
        id: string;
        event_id: string;
        title: string;
        due_date: string | null;
        status: string;
        assigned_to: string | null;
        assignee_name: string | null;
        created_by: string | null;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT t.id, t.event_id, t.title, t.due_date::text, t.status, t.assigned_to,
                up.full_name AS assignee_name, t.created_by, t.created_at::text, t.updated_at::text
         FROM public.memorial_tasks t
         LEFT JOIN public.user_profiles up ON up.id = t.assigned_to
         WHERE t.family_id = $1
         ORDER BY t.sort_order ASC, t.created_at ASC`,
        [familyId],
      )
    ).rows;

    const rsvpRows = (
      await this.db.query<{
        id: string;
        event_id: string;
        household_name: string;
        rsvp_status: string;
        guest_count: number | null;
        updated_at: string;
      }>(
        `SELECT id, event_id, household_name, rsvp_status, guest_count, updated_at::text
         FROM public.memorial_rsvps
         WHERE family_id = $1
         ORDER BY updated_at ASC`,
        [familyId],
      )
    ).rows;

    const tasks: MemorialTaskItem[] = [];
    for (const t of taskRows) {
      const occasionKey = keyByEvent.get(t.event_id) ?? t.event_id;
      if (occasionKeyFilter && occasionKey !== occasionKeyFilter) continue;
      tasks.push({
        id: t.id,
        occasion_key: occasionKey,
        title: t.title,
        due: t.due_date ? t.due_date.slice(0, 10) : '',
        done: t.status === 'done',
        assigned_to: t.assigned_to,
        assigned_to_name: t.assignee_name,
        created_by: t.created_by,
        created_at: t.created_at,
        updated_at: t.updated_at,
      });
    }

    const households: MemorialHouseholdItem[] = [];
    for (const h of rsvpRows) {
      const occasionKey = keyByEvent.get(h.event_id) ?? h.event_id;
      if (occasionKeyFilter && occasionKey !== occasionKeyFilter) continue;
      const resp = RSVP_TO_HOUSEHOLD[h.rsvp_status] ?? 'Chưa trả lời';
      households.push({
        id: h.id,
        occasion_key: occasionKey,
        name: h.household_name,
        invited: true,
        response: resp,
        people: resp === 'Có về' ? (h.guest_count ?? 1) : '',
        created_by: null,
        created_at: h.updated_at,
        updated_at: h.updated_at,
      });
    }

    return { tasks, households };
  }

  private async ensureEventForOccasionKey(
    familyId: string,
    occasionKey: string,
    userId: string,
  ): Promise<string> {
    const parsed = parseOccasionKey(occasionKey);
    if (!parsed.memberId) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Khóa dịp giỗ không hợp lệ.', {
        code: 'INVALID_OCCASION_KEY',
      });
    }
    const existing = (
      await this.db.query<{ event_id: string }>(
        `SELECT event_id FROM public.memorial_event_subjects
         WHERE family_id = $1 AND member_id = $2 AND lunar_year = $3 AND lunar_month_kind = $4`,
        [familyId, parsed.memberId, parsed.lunarYear, parsed.monthKind],
      )
    ).rows[0];
    if (existing) return existing.event_id;

    const members = await this.loadFamilyMembers(familyId, true);
    const member = members.find((m) => m.id === parsed.memberId);
    if (!member) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy hồ sơ người mất.', {
        code: 'MEMBER_NOT_FOUND',
      });
    }
    const cal = [
      ...buildMemorials([member], parsed.lunarYear - 1).events,
      ...buildMemorials([member], parsed.lunarYear).events,
      ...buildMemorials([member], parsed.lunarYear + 1).events,
    ];
    const match = cal.find((e) => e.id === occasionKey) ?? cal[0];
    const mainDate = match?.date ?? `${parsed.lunarYear}-01-02`;
    const eveDate = match?.eve_date ?? `${parsed.lunarYear}-01-01`;
    const eventId = randomUUID();
    const solarYear = Number(mainDate.slice(0, 4)) || parsed.lunarYear;
    const annKind =
      match?.kind === 'Tiểu tường'
        ? 'tieu_tuong'
        : match?.kind === 'Đại tường'
          ? 'dai_tuong'
          : 'cat_ky';

    await this.db.query(
      `INSERT INTO public.memorial_events
         (id, family_id, lunar_year, solar_year, event_type, anniversary_kind, title, lunar_day, lunar_month, is_lunar_leap, eve_solar_date, main_solar_date, status, created_by)
       VALUES ($1, $2, $3, $4, 'individual', $5, $6, $7, $8, $9, $10::date, $11::date, 'preparing', $12)`,
      [
        eventId,
        familyId,
        parsed.lunarYear,
        solarYear,
        annKind,
        match?.title ?? `Giỗ ${member.name}`,
        member.lunar_day ?? 1,
        member.lunar_month ?? 1,
        parsed.monthKind === 'leap',
        eveDate,
        mainDate,
        userId,
      ],
    );
    await this.db.query(
      `INSERT INTO public.memorial_event_subjects (event_id, family_id, member_id, lunar_year, lunar_month_kind, is_primary)
       VALUES ($1, $2, $3, $4, $5, true)`,
      [eventId, familyId, parsed.memberId, parsed.lunarYear, parsed.monthKind],
    );
    return eventId;
  }

  async getFamily(auth: V2AuthContext, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    return this.loadFamilyMembers(ctx.familyId, ctx.canEditTree);
  }

  async getMemorialCalendars(auth: V2AuthContext, years: number[], familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const members = await this.loadFamilyMembers(ctx.familyId, ctx.canEditTree);
    const familyRow = (
      await this.db.query<{ ancestral_house_name: string | null }>(
        'SELECT ancestral_house_name FROM public.families WHERE id = $1',
        [ctx.familyId],
      )
    ).rows[0];
    const place =
      familyRow?.ancestral_house_name ||
      'Nhà thờ gia đình';

    const prep = await this.loadPreparationsMap(ctx.familyId);
    const calendars = years
      .filter((y) => Number.isInteger(y) && y >= 1801 && y <= 2198)
      .slice(0, 3)
      .map((year) => {
        const res = buildMemorials(members, year);
        return {
          year,
          events: res.events.map((ev) => ({
            ...ev,
            place,
            tasks: prep.tasks.filter((t) => t.occasion_key === ev.id),
            households: prep.households.filter((h) => h.occasion_key === ev.id),
          })),
          warnings: res.warnings,
        };
      });
    return { members, calendars };
  }

  async getMemorialsYear(auth: V2AuthContext, year: number, familyId?: string) {
    const res = await this.getMemorialCalendars(auth, [year], familyId);
    return res.calendars[0] ?? { events: [], warnings: [] };
  }

  async exportIcs(
    auth: V2AuthContext,
    year: number,
    occasionKey?: string,
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const cal = await this.getMemorialsYear(auth, year, ctx.familyId);
    const events = occasionKey
      ? cal.events.filter((e) => e.id === occasionKey)
      : cal.events;
    if (occasionKey && events.length === 0) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy ngày giỗ để xuất lịch.', {
        code: 'EVENT_NOT_FOUND',
      });
    }
    const content = buildMemorialsIcs(events, {
      calendarName: `Lịch giỗ ${ctx.familyName} (${year})`,
    });
    const filename = occasionKey
      ? `huong-hoa-gio-${year}-${occasionKey.replace(/[^a-zA-Z0-9_-]/g, '-')}.ics`
      : `huong-hoa-lich-gio-${year}.ics`;
    return { filename, content };
  }

  async saveMember(auth: V2AuthContext, dto: SaveFamilyMemberDto, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.canEditTree) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin hoặc Biên tập mới được sửa phả hệ.', {
        code: 'INSUFFICIENT_ROLE',
      });
    }

    if (!dto.id) {
      const ent = (
        await this.db.query<{
          effective_profile_limit: number | null;
          used_profiles: number;
          plan_name: string;
        }>('SELECT effective_profile_limit, used_profiles, plan_name FROM public.v_family_entitlements WHERE family_id = $1', [
          ctx.familyId,
        ])
      ).rows[0];
      if (
        ent?.effective_profile_limit != null &&
        ent.used_profiles >= ent.effective_profile_limit
      ) {
        throwV2Error(
          HttpStatus.FORBIDDEN,
          `Gia đình đã đạt giới hạn ${ent.effective_profile_limit} hồ sơ của ${ent.plan_name}. Hãy nâng cấp gói để thêm thành viên mới.`,
          { code: 'PROFILE_LIMIT_REACHED' },
        );
      }
    }

    const name = dto.name?.trim() ?? '';
    if (name.length < 2 || name.length > 100 || /\d/.test(name)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Họ tên thành viên cần từ 2 đến 100 chữ cái và không chứa chữ số (QD-01).',
        { code: 'INVALID_MEMBER_NAME', field: 'name' },
      );
    }

    const gender = dto.role?.toLowerCase().includes('nữ') || dto.role?.toLowerCase() === 'female' ? 'female' : 'male';
    const isDeceased = dto.death_year !== null && dto.death_year !== undefined;
    const memberId = dto.id && UUID_RE.test(dto.id) ? dto.id : randomUUID();

    try {
      await this.db.query(
        `INSERT INTO public.family_members
           (id, family_id, full_name, honorific, gender, generation, southern_rank, birth_year, death_year, is_deceased, father_id, mother_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)
         ON CONFLICT (id) DO UPDATE SET
           full_name = EXCLUDED.full_name,
           honorific = EXCLUDED.honorific,
           gender = EXCLUDED.gender,
           generation = EXCLUDED.generation,
           southern_rank = EXCLUDED.southern_rank,
           birth_year = EXCLUDED.birth_year,
           death_year = EXCLUDED.death_year,
           is_deceased = EXCLUDED.is_deceased,
           father_id = EXCLUDED.father_id,
           mother_id = EXCLUDED.mother_id,
           updated_at = now()`,
        [
          memberId,
          ctx.familyId,
          name,
          dto.honorific?.trim() || null,
          gender,
          Math.max(1, Math.min(20, Math.floor(Number(dto.generation || 1)))),
          dto.southern_rank?.trim() || null,
          dto.birth_year ?? null,
          dto.death_year ?? null,
          isDeceased,
          dto.father_id || null,
          dto.mother_id || null,
          auth.user.id,
        ],
      );

      if (dto.spouse_id && UUID_RE.test(dto.spouse_id) && dto.spouse_id !== memberId) {
        const [a, b] = memberId < dto.spouse_id ? [memberId, dto.spouse_id] : [dto.spouse_id, memberId];
        await this.db.query(
          `INSERT INTO public.family_marriages (family_id, partner_a_id, partner_b_id)
           VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
          [ctx.familyId, a, b],
        );
      }

      if (isDeceased) {
        const isLeap = Boolean(dto.death_lunar_leap);
        const policy = isLeap ? (dto.leap_policy ?? 'regular') : 'regular';
        await this.db.query(
          `INSERT INTO public.deceased_profiles
             (member_id, family_id, death_lunar_day, death_lunar_month, death_lunar_year, death_lunar_is_leap, leap_month_policy, eve_worship_time, main_worship_time, portrait_path, biography, grave_location, grave_map_url)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8::time, $9::time, $10, $11, $12, $13)
           ON CONFLICT (member_id) DO UPDATE SET
             death_lunar_day = EXCLUDED.death_lunar_day,
             death_lunar_month = EXCLUDED.death_lunar_month,
             death_lunar_year = EXCLUDED.death_lunar_year,
             death_lunar_is_leap = EXCLUDED.death_lunar_is_leap,
             leap_month_policy = EXCLUDED.leap_month_policy,
             eve_worship_time = EXCLUDED.eve_worship_time,
             main_worship_time = EXCLUDED.main_worship_time,
             portrait_path = COALESCE(EXCLUDED.portrait_path, public.deceased_profiles.portrait_path),
             biography = EXCLUDED.biography,
             grave_location = EXCLUDED.grave_location,
             grave_map_url = EXCLUDED.grave_map_url,
             updated_at = now()`,
          [
            memberId,
            ctx.familyId,
            dto.lunar_day ?? 1,
            dto.lunar_month ?? 1,
            dto.death_lunar_year ?? dto.death_year ?? null,
            isLeap,
            policy,
            dto.eve_worship_time ?? '17:00',
            dto.default_worship_time ?? '10:00',
            dto.portrait_url ?? null,
            dto.biography ?? '',
            dto.grave_location ?? '',
            dto.grave_map_url?.trim() || null,
          ],
        );

        await this.db.query('DELETE FROM public.member_favorite_foods WHERE member_id = $1', [
          memberId,
        ]);
        for (const food of dto.favorite_foods ?? []) {
          const clean = food.trim();
          if (clean) {
            await this.db.query(
              `INSERT INTO public.member_favorite_foods (family_id, member_id, food_name)
               VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
              [ctx.familyId, memberId, clean],
            );
          }
        }
      }
      return { id: memberId };
    } catch (err) {
      mapPgErrorToV2(err, 'Chưa lưu được hồ sơ thành viên.');
    }
  }

  async setVisibility(auth: V2AuthContext, memberId: string, hidden: boolean, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.canEditTree) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin hoặc Biên tập mới được ẩn/hiện hồ sơ.', {
        code: 'INSUFFICIENT_ROLE',
      });
    }
    await this.db.query(
      'UPDATE public.family_members SET is_hidden = $1, updated_at = now() WHERE id = $2 AND family_id = $3',
      [hidden, memberId, ctx.familyId],
    );
    return { ok: true };
  }

  async listPreparations(auth: V2AuthContext, occasionKey?: string, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    return this.loadPreparationsMap(ctx.familyId, occasionKey);
  }

  async listAssignees(auth: V2AuthContext, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const rows = (
      await this.db.query<{ user_id: string; full_name: string; role: V2Role }>(
        `SELECT fm.user_id, up.full_name, fm.role
         FROM public.family_memberships fm
         JOIN public.user_profiles up ON up.id = fm.user_id
         WHERE fm.family_id = $1 AND fm.status = 'active'
         ORDER BY fm.joined_at ASC`,
        [ctx.familyId],
      )
    ).rows;
    return rows.map((r) => ({
      user_id: r.user_id,
      full_name: r.full_name,
      role: r.role === 'owner' || r.role === 'admin' ? 'Admin' : 'Member',
    }));
  }

  async createTask(
    auth: V2AuthContext,
    body: { occasion_key: string; title: string; due?: string; done?: boolean; assigned_to?: string | null },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được tạo công việc chuẩn bị.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    const eventId = await this.ensureEventForOccasionKey(ctx.familyId, body.occasion_key, auth.user.id);
    const dueIso = /^\d{4}-\d{2}-\d{2}$/.test(body.due?.trim() ?? '') ? body.due!.trim() : null;
    try {
      const row = (
        await this.db.query<{ id: string; created_at: string; updated_at: string }>(
          `INSERT INTO public.memorial_tasks (event_id, family_id, title, due_date, status, assigned_to, created_by)
           VALUES ($1, $2, $3, $4::date, $5, $6, $7)
           RETURNING id, created_at::text, updated_at::text`,
          [
            eventId,
            ctx.familyId,
            body.title.trim(),
            dueIso,
            body.done ? 'done' : 'todo',
            body.assigned_to || null,
            auth.user.id,
          ],
        )
      ).rows[0];
      return {
        id: row.id,
        occasion_key: body.occasion_key,
        title: body.title.trim(),
        due: dueIso ?? '',
        done: Boolean(body.done),
        assigned_to: body.assigned_to ?? null,
        created_by: auth.user.id,
        created_at: row.created_at,
        updated_at: row.updated_at,
      };
    } catch (err) {
      mapPgErrorToV2(err, 'Không tạo được công việc.');
    }
  }

  async updateTask(
    auth: V2AuthContext,
    taskId: string,
    body: { title?: string; due?: string; done?: boolean; assigned_to?: string | null },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được chỉnh sửa chi tiết công việc.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    const dueIso =
      body.due === undefined
        ? undefined
        : /^\d{4}-\d{2}-\d{2}$/.test(body.due.trim())
          ? body.due.trim()
          : null;
    try {
      await this.db.query(
        `UPDATE public.memorial_tasks
         SET title = COALESCE($1, title),
             due_date = CASE WHEN $2::boolean THEN $3::date ELSE due_date END,
             status = COALESCE($4, status),
             assigned_to = CASE WHEN $5::boolean THEN $6 ELSE assigned_to END
         WHERE id = $7 AND family_id = $8`,
        [
          body.title?.trim() ?? null,
          dueIso !== undefined,
          dueIso ?? null,
          body.done === undefined ? null : body.done ? 'done' : 'todo',
          body.assigned_to !== undefined,
          body.assigned_to ?? null,
          taskId,
          ctx.familyId,
        ],
      );
      const list = await this.loadPreparationsMap(ctx.familyId);
      return list.tasks.find((t) => String(t.id) === taskId) ?? { id: taskId };
    } catch (err) {
      mapPgErrorToV2(err, 'Không cập nhật được công việc.');
    }
  }

  async updateTaskStatus(auth: V2AuthContext, taskId: string, done: boolean, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const existing = (
      await this.db.query<{ assigned_to: string | null }>(
        'SELECT assigned_to FROM public.memorial_tasks WHERE id = $1 AND family_id = $2',
        [taskId, ctx.familyId],
      )
    ).rows[0];
    if (!existing) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy công việc.', { code: 'TASK_NOT_FOUND' });
    }
    if (!ctx.isAdmin && existing.assigned_to && existing.assigned_to !== auth.user.id) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Công việc này đã được giao cho thành viên khác.',
        { code: 'TASK_ASSIGNED_TO_OTHER' },
      );
    }
    await this.db.query(
      'UPDATE public.memorial_tasks SET status = $1, completed_by = $2 WHERE id = $3 AND family_id = $4',
      [done ? 'done' : 'todo', done ? auth.user.id : null, taskId, ctx.familyId],
    );
    const list = await this.loadPreparationsMap(ctx.familyId);
    return list.tasks.find((t) => String(t.id) === taskId) ?? { id: taskId, done };
  }

  async deleteTask(auth: V2AuthContext, taskId: string, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được xóa công việc.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    await this.db.query('DELETE FROM public.memorial_tasks WHERE id = $1 AND family_id = $2', [
      taskId,
      ctx.familyId,
    ]);
    return { ok: true, id: taskId };
  }

  async createHousehold(
    auth: V2AuthContext,
    body: { occasion_key: string; name: string; response?: string; people?: number | null },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được thêm hộ khách mời.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    const eventId = await this.ensureEventForOccasionKey(ctx.familyId, body.occasion_key, auth.user.id);
    const rsvpStatus = HOUSEHOLD_TO_RSVP[body.response ?? ''] ?? 'pending';
    const count = rsvpStatus === 'confirmed' ? Math.max(1, Number(body.people || 1)) : null;
    const row = (
      await this.db.query<{ id: string; updated_at: string }>(
        `INSERT INTO public.memorial_rsvps (event_id, family_id, household_name, rsvp_status, guest_count, responded_via)
         VALUES ($1, $2, $3, $4, $5, 'admin_manual')
         RETURNING id, updated_at::text`,
        [eventId, ctx.familyId, body.name.trim(), rsvpStatus, count],
      )
    ).rows[0];
    return {
      id: row.id,
      occasion_key: body.occasion_key,
      name: body.name.trim(),
      invited: true,
      response: body.response ?? 'Chưa trả lời',
      people: count ?? '',
      updated_at: row.updated_at,
    };
  }

  async updateHousehold(
    auth: V2AuthContext,
    id: string,
    body: { name?: string; response?: string; people?: number | null },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được sửa hộ khách mời.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    const cur = (
      await this.db.query<{ rsvp_status: string; guest_count: number | null }>(
        'SELECT rsvp_status, guest_count FROM public.memorial_rsvps WHERE id = $1 AND family_id = $2',
        [id, ctx.familyId],
      )
    ).rows[0];
    if (!cur) throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy hộ khách mời.', { code: 'NOT_FOUND' });
    const nextStatus = body.response !== undefined ? (HOUSEHOLD_TO_RSVP[body.response] ?? 'pending') : cur.rsvp_status;
    const nextCount =
      nextStatus === 'confirmed'
        ? Math.max(1, Number(body.people ?? cur.guest_count ?? 1))
        : null;
    await this.db.query(
      `UPDATE public.memorial_rsvps
       SET household_name = COALESCE($1, household_name),
           rsvp_status = $2,
           guest_count = $3,
           updated_at = now()
       WHERE id = $4 AND family_id = $5`,
      [body.name?.trim() ?? null, nextStatus, nextCount, id, ctx.familyId],
    );
    const list = await this.loadPreparationsMap(ctx.familyId);
    return list.households.find((h) => String(h.id) === id) ?? { id };
  }

  async deleteHousehold(auth: V2AuthContext, id: string, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được xóa hộ khách mời.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    await this.db.query('DELETE FROM public.memorial_rsvps WHERE id = $1 AND family_id = $2', [
      id,
      ctx.familyId,
    ]);
    return { ok: true, id };
  }

  async listMemories(auth: V2AuthContext, page = 1, limit = 20, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const safeLimit = Math.max(1, Math.min(50, limit));
    const offset = (Math.max(1, page) - 1) * safeLimit;
    const rows = (
      await this.db.query<{
        id: string;
        event_id: string | null;
        event_title: string | null;
        author_id: string | null;
        author_name: string;
        title: string;
        content: string;
        created_at: string;
        updated_at: string;
      }>(
        `SELECT fm.id, fm.event_id, me.title AS event_title,
                fm.author_id, fm.author_name, fm.title, fm.content,
                fm.created_at::text, fm.updated_at::text
         FROM public.family_memories fm
         LEFT JOIN public.memorial_events me ON me.id = fm.event_id
         WHERE fm.family_id = $1
         ORDER BY fm.created_at DESC LIMIT $2 OFFSET $3`,
        [ctx.familyId, safeLimit, offset],
      )
    ).rows;
    const total = (
      await this.db.query<{ cnt: number }>(
        'SELECT count(*)::int AS cnt FROM public.family_memories WHERE family_id = $1',
        [ctx.familyId],
      )
    ).rows[0]?.cnt ?? 0;

    const likes = (
      await this.db.query<{ memory_id: string; user_id: string }>(
        'SELECT memory_id, user_id FROM public.family_memory_likes WHERE family_id = $1',
        [ctx.familyId],
      )
    ).rows;
    const likeCounts = new Map<string, number>();
    const likedSet = new Set<string>();
    for (const l of likes) {
      likeCounts.set(l.memory_id, (likeCounts.get(l.memory_id) ?? 0) + 1);
      if (l.user_id === auth.user.id) likedSet.add(l.memory_id);
    }

    const mediaRows = (
      await this.db.query<{
        id: string;
        memory_id: string;
        kind: string;
        storage_path: string;
        mime_type: string;
        size_bytes: number;
      }>(
        'SELECT id, memory_id, kind, storage_path, mime_type, size_bytes::int FROM public.family_memory_media WHERE family_id = $1 ORDER BY sort_order ASC',
        [ctx.familyId],
      )
    ).rows;
    const mediaMap = new Map<string, unknown[]>();
    for (const m of mediaRows) {
      const list = mediaMap.get(m.memory_id) ?? [];
      list.push({
        id: m.id,
        kind: m.kind,
        name: m.storage_path.split('/').pop() ?? 'media',
        path: m.storage_path,
        url: m.storage_path,
        mime_type: m.mime_type,
        size: m.size_bytes,
      });
      mediaMap.set(m.memory_id, list);
    }

    return {
      memories: rows.map((r) => ({
        id: r.id,
        occasionKey: r.event_id ?? 'chung',
        occasionTitle: r.event_title ?? 'Ký ức gia đình',
        author: r.author_name,
        authorId: r.author_id ?? '',
        createdAt: r.created_at,
        created_at: r.created_at,
        updated_at: r.updated_at,
        title: r.title,
        content: r.content,
        media: mediaMap.get(r.id) ?? [],
        likes: likeCounts.get(r.id) ?? 0,
        liked: likedSet.has(r.id),
      })),
      total,
      page,
      limit: safeLimit,
    };
  }

  async createMemory(
    auth: V2AuthContext,
    body: {
      title: string;
      content: string;
      event_id?: string;
      occasionKey?: string;
      occasion_key?: string;
      occasionTitle?: string;
      occasion_title?: string;
      media?: Array<{
        kind?: string;
        name?: string;
        url?: string;
        mime_type?: string;
        size?: number;
      }>;
    },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const id = randomUUID();
    const rawKey = (body.event_id ?? body.occasionKey ?? body.occasion_key)?.trim() || 'chung';
    let resolvedEventId: string | null = null;
    let resolvedEventTitle: string | null = null;

    if (UUID_RE.test(rawKey)) {
      const ev = (
        await this.db.query<{ id: string; title: string }>(
          'SELECT id, title FROM public.memorial_events WHERE id = $1 AND family_id = $2',
          [rawKey, ctx.familyId],
        )
      ).rows[0];
      if (ev) {
        resolvedEventId = ev.id;
        resolvedEventTitle = ev.title;
      }
    }

    const occasionKey = resolvedEventId ?? 'chung';
    const occasionTitle = resolvedEventTitle ?? 'Ký ức gia đình';
    const row = (
      await this.db.query<{ created_at: string; updated_at: string }>(
        `INSERT INTO public.family_memories (id, family_id, event_id, author_id, author_name, title, content)
         VALUES ($1, $2, $3, $4, $5, $6, $7)
         RETURNING created_at::text, updated_at::text`,
        [id, ctx.familyId, resolvedEventId, auth.user.id, auth.user.full_name, body.title.trim(), body.content.trim()],
      )
    ).rows[0];

    const savedMedia: Array<{
      id: string;
      kind: string;
      name: string;
      path: string;
      url: string;
      mime_type: string;
      size: number;
    }> = [];

    const items = Array.isArray(body.media) ? body.media : [];
    for (let i = 0; i < items.length; i++) {
      const item = items[i];
      if (!item?.url) continue;
      const mediaId = randomUUID();
      const kind = item.kind === 'video' ? 'video' : 'image';
      const mimeType = item.mime_type || (kind === 'video' ? 'video/mp4' : 'image/jpeg');
      const sizeBytes = Number(item.size) || item.url.length;
      await this.db.query(
        `INSERT INTO public.family_memory_media (id, memory_id, family_id, kind, storage_path, mime_type, size_bytes, sort_order)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
        [mediaId, id, ctx.familyId, kind, item.url, mimeType, sizeBytes, i],
      );
      savedMedia.push({
        id: mediaId,
        kind,
        name: item.name || `media-${i + 1}`,
        path: item.url,
        url: item.url,
        mime_type: mimeType,
        size: sizeBytes,
      });
    }

    return {
      id,
      occasionKey,
      occasionTitle,
      author: auth.user.full_name,
      authorId: auth.user.id,
      createdAt: row.created_at,
      title: body.title.trim(),
      content: body.content.trim(),
      media: savedMedia,
      likes: 0,
      liked: false,
    };
  }

  async toggleMemoryLike(auth: V2AuthContext, memoryId: string, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const exists = (
      await this.db.query<{ memory_id: string }>(
        'SELECT memory_id FROM public.family_memory_likes WHERE memory_id = $1 AND user_id = $2',
        [memoryId, auth.user.id],
      )
    ).rows[0];
    if (exists) {
      await this.db.query(
        'DELETE FROM public.family_memory_likes WHERE memory_id = $1 AND user_id = $2',
        [memoryId, auth.user.id],
      );
    } else {
      await this.db.query(
        `INSERT INTO public.family_memory_likes (memory_id, family_id, user_id)
         VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
        [memoryId, ctx.familyId, auth.user.id],
      );
    }
    const cnt = (
      await this.db.query<{ cnt: number }>(
        'SELECT count(*)::int AS cnt FROM public.family_memory_likes WHERE memory_id = $1',
        [memoryId],
      )
    ).rows[0]?.cnt ?? 0;
    return { id: memoryId, liked: !exists, likes: cnt };
  }

  async updateMemory(
    auth: V2AuthContext,
    memoryId: string,
    body: {
      title?: string;
      content?: string;
      media?: Array<{
        kind?: string;
        name?: string;
        url?: string;
        mime_type?: string;
        size?: number;
      }>;
    },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const cur = (
      await this.db.query<{ author_id: string | null }>(
        'SELECT author_id FROM public.family_memories WHERE id = $1 AND family_id = $2',
        [memoryId, ctx.familyId],
      )
    ).rows[0];
    if (!cur) throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy bài viết ký ức.', { code: 'NOT_FOUND' });
    if (!ctx.isAdmin && cur.author_id !== auth.user.id) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ tác giả hoặc Admin mới được sửa ký ức.', {
        code: 'INSUFFICIENT_ROLE',
      });
    }
    await this.db.query(
      `UPDATE public.family_memories
       SET title = COALESCE($1, title), content = COALESCE($2, content), updated_at = now()
       WHERE id = $3 AND family_id = $4`,
      [body.title?.trim() ?? null, body.content?.trim() ?? null, memoryId, ctx.familyId],
    );
    if (Array.isArray(body.media)) {
      await this.db.query(
        'DELETE FROM public.family_memory_media WHERE memory_id = $1 AND family_id = $2',
        [memoryId, ctx.familyId],
      );
      for (let i = 0; i < body.media.length; i++) {
        const item = body.media[i];
        if (!item?.url) continue;
        const kind = item.kind === 'video' ? 'video' : 'image';
        const mimeType = item.mime_type || (kind === 'video' ? 'video/mp4' : 'image/jpeg');
        const sizeBytes = Number(item.size) || item.url.length;
        await this.db.query(
          `INSERT INTO public.family_memory_media (id, memory_id, family_id, kind, storage_path, mime_type, size_bytes, sort_order)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [randomUUID(), memoryId, ctx.familyId, kind, item.url, mimeType, sizeBytes, i],
        );
      }
    }
    const list = await this.listMemories(auth, 1, 50, ctx.familyId);
    return list.memories.find((m) => m.id === memoryId) ?? { id: memoryId };
  }

  async deleteMemory(auth: V2AuthContext, memoryId: string, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    const cur = (
      await this.db.query<{ author_id: string | null }>(
        'SELECT author_id FROM public.family_memories WHERE id = $1 AND family_id = $2',
        [memoryId, ctx.familyId],
      )
    ).rows[0];
    if (!cur) throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy bài viết ký ức.', { code: 'NOT_FOUND' });
    if (!ctx.isAdmin && cur.author_id !== auth.user.id) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ tác giả hoặc Admin mới được xóa ký ức.', {
        code: 'INSUFFICIENT_ROLE',
      });
    }
    await this.db.query('DELETE FROM public.family_memories WHERE id = $1 AND family_id = $2', [
      memoryId,
      ctx.familyId,
    ]);
    return { ok: true, id: memoryId };
  }

  async listAccounts(auth: V2AuthContext, familyId?: string) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được xem danh sách tài khoản.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    const rows = (
      await this.db.query<{
        user_id: string;
        email: string;
        full_name: string;
        role: V2Role;
        status: string;
      }>(
        `SELECT fm.user_id, up.email, up.full_name, fm.role, fm.status
         FROM public.family_memberships fm
         JOIN public.user_profiles up ON up.id = fm.user_id
         WHERE fm.family_id = $1 AND fm.status <> 'removed'
         ORDER BY fm.joined_at ASC`,
        [ctx.familyId],
      )
    ).rows;
    return rows.map((r) => ({
      user_id: r.user_id,
      email: r.email,
      full_name: r.full_name,
      role: r.role === 'owner' || r.role === 'admin' ? 'Admin' : 'Member',
      v2_role: r.role,
      is_locked: r.status === 'locked',
    }));
  }

  async inviteAccount(
    auth: V2AuthContext,
    body: { email: string; full_name?: string; role: 'Admin' | 'Member' },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được mời tài khoản.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    const email = body.email?.trim().toLowerCase() ?? '';
    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Vui lòng nhập email hợp lệ.', {
        code: 'INVALID_EMAIL',
        field: 'email',
      });
    }
    const ent = (
      await this.db.query<{
        effective_seat_limit: number | null;
        used_active_seats: number;
        plan_name: string;
      }>('SELECT effective_seat_limit, used_active_seats, plan_name FROM public.v_family_entitlements WHERE family_id = $1', [
        ctx.familyId,
      ])
    ).rows[0];
    if (ent?.effective_seat_limit != null && ent.used_active_seats >= ent.effective_seat_limit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        `Gia đình đã đạt giới hạn ${ent.effective_seat_limit} tài khoản của ${ent.plan_name}. Vui lòng nâng cấp gói hoặc mua thêm ghế.`,
        { code: 'SEAT_LIMIT_REACHED', field: 'email' },
      );
    }

    const v2Role = body.role === 'Admin' ? 'admin' : 'member';
    const existing = (
      await this.db.query<{ id: string; email_verified_at: string | null }>(
        'SELECT id, email_verified_at::text FROM public.user_profiles WHERE lower(email) = $1',
        [email],
      )
    ).rows[0];
    if (existing?.email_verified_at) {
      const existingMember = (
        await this.db.query<{ status: string }>(
          'SELECT status FROM public.family_memberships WHERE family_id = $1 AND user_id = $2',
          [ctx.familyId, existing.id],
        )
      ).rows[0];
      if (existingMember && existingMember.status !== 'removed') {
        throwV2Error(
          HttpStatus.CONFLICT,
          'Người dùng với email này đã tham gia gia phả rồi.',
          { code: 'ALREADY_MEMBER', field: 'email' },
        );
      }
    }

    const code = `HH-${randomBytes(3).toString('hex').toUpperCase()}`;
    const tokenHash = createHash('sha256').update(code).digest('hex');
    await this.db.query(
      `INSERT INTO public.family_invitations (family_id, invite_type, email, target_role, token_hash, max_uses, expires_at, created_by)
       VALUES ($1, 'email_link', $2, $3, $4, 1, now() + interval '7 days', $5)`,
      [ctx.familyId, email, v2Role, tokenHash, auth.user.id],
    );

    const inviteUrl = `${this.mail.getPublicAppUrl()}/invite?code=${code}`;
    const mailRes = await this.mail.sendFamilyInviteEmail({
      to: email,
      familyName: ctx.familyName,
      inviterName: auth.user.full_name || auth.user.email || 'Quản trị gia phả',
      inviteUrl,
      code,
      roleLabel: v2Role === 'admin' ? 'Quản trị gia phả' : 'Thành viên gia đình',
    });

    return {
      ok: true,
      email_sent: mailRes.sent,
      invite_url: inviteUrl,
      invite_code: code,
    };
  }

  async updateAccount(
    auth: V2AuthContext,
    targetUserId: string,
    body: { role?: 'Admin' | 'Member'; is_locked?: boolean },
    familyId?: string,
  ) {
    const ctx = await this.resolveFamilyContext(familyId, auth.user.id);
    if (!ctx.isAdmin) {
      throwV2Error(HttpStatus.FORBIDDEN, 'Chỉ Admin mới được chỉnh sửa tài khoản.', {
        code: 'ADMIN_REQUIRED',
      });
    }
    const target = (
      await this.db.query<{ role: V2Role; status: string }>(
        'SELECT role, status FROM public.family_memberships WHERE family_id = $1 AND user_id = $2',
        [ctx.familyId, targetUserId],
      )
    ).rows[0];
    if (!target) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy tài khoản trong gia đình.', {
        code: 'NOT_FOUND',
      });
    }
    if (target.role === 'owner') {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Không thể hạ quyền hoặc khóa Trưởng tộc (Owner).',
        { code: 'CANNOT_MODIFY_OWNER' },
      );
    }
    const nextRole = body.role ? (body.role === 'Admin' ? 'admin' : 'member') : target.role;
    const nextStatus =
      body.is_locked === undefined ? target.status : body.is_locked ? 'locked' : 'active';
    await this.db.query(
      'UPDATE public.family_memberships SET role = $1, status = $2, updated_at = now() WHERE family_id = $3 AND user_id = $4',
      [nextRole, nextStatus, ctx.familyId, targetUserId],
    );
    return { ok: true };
  }
}
