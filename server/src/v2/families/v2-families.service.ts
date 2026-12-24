import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomBytes, randomUUID } from 'node:crypto';
import type { FamilyMemberRecord } from '../../family/dto/save-family-member.dto.js';
import { buildMemorials } from '../../family/memorial.js';
import {
  LocalDbService,
  verifyPasswordLocal,
} from '../../local-db/local-db.service.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { mapPgErrorToV2, throwV2Error } from '../common/v2-errors.js';
import { V2MailService } from '../mail/v2-mail.service.js';

const UUID_RE =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export type V2Role = 'owner' | 'admin' | 'treasurer' | 'editor' | 'member';
export type RegionDialect = 'north' | 'central' | 'south';

export interface CreateV2FamilyDto {
  name?: string;
  lineage_name?: string;
  hometown?: string;
  region_dialect?: RegionDialect;
  ancestral_house_address?: string;
  initial_plan_code?: string;
  first_ancestor?: {
    full_name?: string;
    honorific?: string;
    gender?: 'male' | 'female';
    death_lunar_day?: number;
    death_lunar_month?: number;
    death_lunar_year?: number;
  };
}

export interface CreateV2InvitationDto {
  invite_type?: 'join_code' | 'email_link';
  email?: string;
  role?: 'admin' | 'treasurer' | 'editor' | 'member';
  max_uses?: number;
}

export interface AddV2MemberDto {
  full_name?: string;
  nickname?: string;
  honorific?: string;
  gender?: 'male' | 'female';
  generation?: number;
  birth_year?: number | null;
  death_year?: number | null;
  is_deceased?: boolean;
  father_id?: string | null;
  mother_id?: string | null;
  death_lunar_day?: number | null;
  death_lunar_month?: number | null;
  death_lunar_year?: number | null;
  death_lunar_is_leap?: boolean;
  leap_month_policy?: 'regular' | 'leap' | 'both';
  favorite_foods?: string[];
  grave_location?: string;
}

function slugifyFamily(input: string): string {
  const base = input
    .trim()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/đ/g, 'd')
    .replace(/Đ/g, 'd')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 48);
  const suffix = randomBytes(3).toString('hex');
  return `${base || 'gia-pha'}-${suffix}`;
}

function hashToken(raw: string): string {
  return createHash('sha256').update(raw).digest('hex');
}

function vietnamCurrentYear(): number {
  const parts = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Asia/Ho_Chi_Minh',
    year: 'numeric',
  }).formatToParts(new Date());
  return Number(parts.find((p) => p.type === 'year')?.value ?? new Date().getFullYear());
}

@Injectable()
export class V2FamiliesService {
  constructor(
    private readonly db: LocalDbService,
    private readonly mail: V2MailService,
  ) {}

  private assertUuid(value: string, label = 'Mã gia đình') {
    if (!UUID_RE.test(value)) {
      throwV2Error(HttpStatus.BAD_REQUEST, `${label} không hợp lệ.`, {
        code: 'INVALID_UUID',
      });
    }
  }

  private async requireMembership(
    familyId: string,
    userId: string,
    allowedRoles?: V2Role[],
  ): Promise<{ role: V2Role }> {
    this.assertUuid(familyId);
    const row = (
      await this.db.query<{ role: V2Role; status: string }>(
        `SELECT role, status FROM public.family_memberships
         WHERE family_id = $1 AND user_id = $2`,
        [familyId, userId],
      )
    ).rows[0];
    if (!row || row.status === 'removed') {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không thuộc gia phả này hoặc đã rời khỏi gia đình.',
        { code: 'NOT_A_MEMBER' },
      );
    }
    if (row.status === 'locked') {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Tài khoản của bạn tạm thời bị khóa tại gia phả này. Vui lòng liên hệ Trưởng họ / Admin.',
        { code: 'MEMBERSHIP_LOCKED' },
      );
    }
    if (allowedRoles && !allowedRoles.includes(row.role)) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Bạn không có quyền thực hiện thao tác quản trị này trong gia phả.',
        { code: 'INSUFFICIENT_ROLE' },
      );
    }
    return { role: row.role };
  }

  async listMyFamilies(userId: string) {
    const res = await this.db.query(
      `SELECT f.id, f.slug, f.name, f.lineage_name, f.hometown, f.region_dialect,
              f.avatar_url,
              fm.role, fm.status AS membership_status,
              fs.plan_code, pc.name AS plan_name, fs.status AS subscription_status,
              fs.current_period_end,
              (SELECT count(*)::int FROM public.family_members m WHERE m.family_id = f.id AND m.deleted_at IS NULL) AS member_count,
              (SELECT count(*)::int FROM public.family_memberships x WHERE x.family_id = f.id AND x.status = 'active') AS active_seat_count
       FROM public.family_memberships fm
       JOIN public.families f ON f.id = fm.family_id
       JOIN public.family_subscriptions fs ON fs.family_id = f.id
       JOIN public.plan_catalog pc ON pc.code = fs.plan_code
       WHERE fm.user_id = $1 AND fm.status <> 'removed' AND f.archived_at IS NULL
       ORDER BY fm.joined_at ASC`,
      [userId],
    );
    return res.rows;
  }

  async updateFamily(
    familyId: string,
    userId: string,
    dto: {
      name?: string;
      lineage_name?: string | null;
      hometown?: string | null;
      region_dialect?: RegionDialect;
      ancestral_house_address?: string | null;
      avatar_url?: string | null;
    },
  ) {
    await this.requireMembership(familyId, userId, ['owner', 'admin']);
    const name = dto.name?.trim();
    if (name !== undefined && (name.length < 2 || name.length > 120)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên gia đình / chi họ cần từ 2 đến 120 ký tự.',
        { code: 'INVALID_FAMILY_NAME', field: 'name' },
      );
    }
    const dialect =
      dto.region_dialect === 'north' ||
      dto.region_dialect === 'central' ||
      dto.region_dialect === 'south'
        ? dto.region_dialect
        : undefined;

    await this.db.query(
      `UPDATE public.families
       SET name = COALESCE($2, name),
           lineage_name = CASE WHEN $3::boolean THEN $4 ELSE lineage_name END,
           hometown = CASE WHEN $5::boolean THEN $6 ELSE hometown END,
           region_dialect = COALESCE($7, region_dialect),
           avatar_url = CASE WHEN $8::boolean THEN $9 ELSE avatar_url END,
           updated_at = now()
       WHERE id = $1`,
      [
        familyId,
        name ?? null,
        dto.lineage_name !== undefined,
        dto.lineage_name?.trim() || null,
        dto.hometown !== undefined,
        dto.hometown?.trim() || null,
        dialect ?? null,
        dto.avatar_url !== undefined,
        dto.avatar_url || null,
      ],
    );
    const updated = (
      await this.db.query(
        `SELECT id, slug, name, lineage_name, hometown, region_dialect, avatar_url
         FROM public.families WHERE id = $1`,
        [familyId],
      )
    ).rows[0];
    return { family: updated };
  }

  async createFamily(auth: V2AuthContext, dto: CreateV2FamilyDto) {
    const name = dto.name?.trim() ?? '';
    if (name.length < 2 || name.length > 120) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Tên gia đình / chi họ cần từ 2 đến 120 ký tự (ví dụ: Chi 2 Họ Nguyễn).',
        { code: 'INVALID_FAMILY_NAME', field: 'name' },
      );
    }
    const dialect: RegionDialect =
      dto.region_dialect === 'north' ||
      dto.region_dialect === 'central' ||
      dto.region_dialect === 'south'
        ? dto.region_dialect
        : 'south';

    const requestedPlanCode = dto.initial_plan_code?.trim().toUpperCase() || 'FREE';
    let isPaidTargetPlan = false;
    if (requestedPlanCode !== 'FREE') {
      const planRow = (
        await this.db.query<{ code: string; price_vnd: number }>(
          'SELECT code, price_vnd FROM public.plan_catalog WHERE code = $1 AND is_active = true',
          [requestedPlanCode],
        )
      ).rows[0];
      if (!planRow) {
        throwV2Error(HttpStatus.BAD_REQUEST, 'Gói dịch vụ bạn chọn không hợp lệ.', {
          code: 'INVALID_PLAN',
          field: 'initial_plan_code',
        });
      }
      isPaidTargetPlan = planRow.price_vnd > 0;
    }

    const ownedFree = (
      await this.db.query<{ cnt: number }>(
        `SELECT count(*)::int AS cnt
         FROM public.families f
         JOIN public.family_subscriptions fs ON fs.family_id = f.id
         WHERE f.owner_user_id = $1 AND fs.plan_code = 'FREE' AND f.archived_at IS NULL`,
        [auth.user.id],
      )
    ).rows[0]?.cnt ?? 0;

    if (!isPaidTargetPlan && ownedFree >= 1) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Mỗi tài khoản chỉ được tạo tối đa 1 gia đình miễn phí. Hãy chọn gói trả phí (Gia Tộc / Nhà Thờ Tổ) để mở thêm không gian mới.',
        { code: 'FREE_FAMILY_LIMIT', field: 'initial_plan_code' },
      );
    }

    // Validate optional first ancestor BEFORE creating family
    const anc = dto.first_ancestor;
    let hasAncestor = false;
    if (anc && (anc.full_name?.trim() || anc.death_lunar_day || anc.death_lunar_month)) {
      hasAncestor = true;
      const ancName = anc.full_name?.trim() ?? '';
      if (ancName.length < 2 || ancName.length > 100 || /\d/.test(ancName)) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Họ tên vị tiền nhân cần từ 2 đến 100 chữ cái và không chứa chữ số.',
          { code: 'INVALID_ANCESTOR_NAME', field: 'ancestor_full_name' },
        );
      }
      const lDay = Number(anc.death_lunar_day);
      const lMonth = Number(anc.death_lunar_month);
      if (!Number.isInteger(lDay) || lDay < 1 || lDay > 30) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Ngày mất âm lịch phải từ ngày 1 đến ngày 30.',
          { code: 'INVALID_LUNAR_DAY', field: 'death_lunar_day' },
        );
      }
      if (!Number.isInteger(lMonth) || lMonth < 1 || lMonth > 12) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Tháng mất âm lịch phải từ tháng 1 đến tháng 12.',
          { code: 'INVALID_LUNAR_MONTH', field: 'death_lunar_month' },
        );
      }
      if (anc.death_lunar_year != null) {
        const curYear = vietnamCurrentYear();
        if (
          !Number.isInteger(anc.death_lunar_year) ||
          anc.death_lunar_year < 1800 ||
          anc.death_lunar_year > curYear
        ) {
          throwV2Error(
            HttpStatus.BAD_REQUEST,
            `Năm mất âm lịch phải nằm trong khoảng 1800 đến ${curYear}.`,
            { code: 'INVALID_LUNAR_YEAR', field: 'death_lunar_year' },
          );
        }
      }
    }

    const familyId = randomUUID();
    const slug = slugifyFamily(name);

    try {
      await this.db.query(
        `INSERT INTO public.families (id, slug, name, lineage_name, hometown, region_dialect, owner_user_id)
         VALUES ($1, $2, $3, $4, $5, $6, $7)`,
        [
          familyId,
          slug,
          name,
          dto.lineage_name?.trim() || null,
          dto.hometown?.trim() || null,
          dialect,
          auth.user.id,
        ],
      );
      await this.db.query(
        `INSERT INTO public.family_subscriptions (family_id, plan_code, status)
         VALUES ($1, 'FREE', 'free')`,
        [familyId],
      );
      await this.db.query(
        `INSERT INTO public.family_memberships (family_id, user_id, role, status)
         VALUES ($1, $2, 'owner', 'active')`,
        [familyId, auth.user.id],
      );

      let firstMemorialPreview: ReturnType<typeof buildMemorials>['events'][number] | null =
        null;

      if (hasAncestor && anc) {
        const memberId = randomUUID();
        const gender = anc.gender === 'female' ? 'female' : 'male';
        const lDay = Number(anc.death_lunar_day);
        const lMonth = Number(anc.death_lunar_month);
        const lYear = anc.death_lunar_year ? Number(anc.death_lunar_year) : null;
        await this.db.query(
          `INSERT INTO public.family_members
             (id, family_id, full_name, honorific, gender, generation, death_year, is_deceased, created_by)
           VALUES ($1, $2, $3, $4, $5, 1, $6, true, $7)`,
          [
            memberId,
            familyId,
            anc.full_name!.trim(),
            anc.honorific?.trim() || null,
            gender,
            lYear,
            auth.user.id,
          ],
        );
        await this.db.query(
          `INSERT INTO public.deceased_profiles
             (member_id, family_id, death_lunar_day, death_lunar_month, death_lunar_year, death_lunar_is_leap, leap_month_policy)
           VALUES ($1, $2, $3, $4, $5, false, 'regular')`,
          [memberId, familyId, lDay, lMonth, lYear],
        );

        const curYear = vietnamCurrentYear();
        const previewMembers: FamilyMemberRecord[] = [
          {
            id: memberId,
            name: anc.full_name!.trim(),
            role: 'Tiền nhân',
            generation: 1,
            birth_year: null,
            death_year: lYear ?? 1990,
            southern_rank: null,
            father_id: null,
            mother_id: null,
            spouse_id: null,
            honorific: anc.honorific?.trim() || null,
            portrait_url: null,
            biography: '',
            grave_location: '',
            grave_map_url: null,
            is_hidden: false,
            lunar_day: lDay,
            lunar_month: lMonth,
            death_lunar_year: lYear,
            death_lunar_leap: false,
            leap_policy: 'regular',
            default_worship_time: '10:00',
            eve_worship_time: '17:00',
            favorite_foods: [],
          },
        ];
        const cal = [
          ...buildMemorials(previewMembers, curYear).events,
          ...buildMemorials(previewMembers, curYear + 1).events,
        ];
        firstMemorialPreview = cal[0] ?? null;
      }

      const family = (
        await this.db.query('SELECT * FROM public.families WHERE id = $1', [familyId])
      ).rows[0];

      return {
        family,
        first_memorial_preview: firstMemorialPreview,
      };
    } catch (err) {
      mapPgErrorToV2(err, 'Chưa thể tạo gia đình mới.');
    }
  }

  private async loadFamilyMembersForMemorials(
    familyId: string,
    includeHidden: boolean,
  ): Promise<FamilyMemberRecord[]> {
    const res = await this.db.query<{
      id: string;
      family_id: string;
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
      biography: string | null;
      grave_location: string | null;
      grave_map_url: string | null;
    }>(
      `SELECT m.id, m.family_id, m.full_name, m.gender, m.generation, m.birth_year, m.death_year,
              m.southern_rank, m.father_id, m.mother_id, m.honorific, m.is_hidden, m.is_deceased,
              dp.death_lunar_day, dp.death_lunar_month, dp.death_lunar_year,
              dp.death_lunar_is_leap, dp.leap_month_policy, dp.main_worship_time::text,
              dp.eve_worship_time::text, dp.biography, dp.grave_location, dp.grave_map_url
       FROM public.family_members m
       LEFT JOIN public.deceased_profiles dp ON dp.member_id = m.id
       WHERE m.family_id = $1 AND m.deleted_at IS NULL
         AND ($2 OR m.is_hidden = false)
       ORDER BY m.generation ASC, m.full_name ASC`,
      [familyId, includeHidden],
    );

    const foods = await this.db.query<{ member_id: string; food_name: string }>(
      'SELECT member_id, food_name FROM public.member_favorite_foods WHERE family_id = $1',
      [familyId],
    );
    const foodMap = new Map<string, string[]>();
    for (const f of foods.rows) {
      const list = foodMap.get(f.member_id) ?? [];
      list.push(f.food_name);
      foodMap.set(f.member_id, list);
    }

    return res.rows.map((r) => ({
      id: r.id,
      name: r.full_name,
      role: r.gender === 'female' ? 'Nữ' : 'Nam',
      generation: r.generation,
      birth_year: r.birth_year,
      death_year: r.is_deceased ? (r.death_year ?? r.death_lunar_year ?? 2000) : null,
      southern_rank: r.southern_rank,
      father_id: r.father_id,
      mother_id: r.mother_id,
      spouse_id: null,
      honorific: r.honorific,
      portrait_url: null,
      biography: r.biography ?? '',
      grave_location: r.grave_location ?? '',
      grave_map_url: r.grave_map_url,
      is_hidden: r.is_hidden,
      lunar_day: r.death_lunar_day,
      lunar_month: r.death_lunar_month,
      death_lunar_year: r.death_lunar_year,
      death_lunar_leap: Boolean(r.death_lunar_is_leap),
      // Fix QD-04: người mất tháng thường luôn cúng tháng chính
      leap_policy: r.death_lunar_is_leap ? (r.leap_month_policy ?? 'regular') : 'regular',
      default_worship_time: (r.main_worship_time ?? '10:00').slice(0, 5),
      eve_worship_time: (r.eve_worship_time ?? '17:00').slice(0, 5),
      favorite_foods: foodMap.get(r.id) ?? [],
    }));
  }

  async getOverview(familyId: string, userId: string, yearParam?: number) {
    const { role } = await this.requireMembership(familyId, userId);
    const family = (
      await this.db.query('SELECT * FROM public.families WHERE id = $1', [familyId])
    ).rows[0];
    if (!family) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy gia đình.', {
        code: 'FAMILY_NOT_FOUND',
      });
    }
    const entitlements = (
      await this.db.query(
        'SELECT * FROM public.v_family_entitlements WHERE family_id = $1',
        [familyId],
      )
    ).rows[0];

    const includeHidden = role === 'owner' || role === 'admin' || role === 'editor';
    const members = await this.loadFamilyMembersForMemorials(familyId, includeHidden);
    const targetYear = yearParam && yearParam >= 1801 && yearParam <= 2198
      ? yearParam
      : vietnamCurrentYear();
    const currentCal = buildMemorials(members, targetYear);
    const nextCal = buildMemorials(members, Math.min(2198, targetYear + 1));

    const placeLabel =
      (family.ancestral_house_name as string | null) ||
      'Nhà riêng gia đình';

    const upcoming = [...currentCal.events, ...nextCal.events].map((ev) => ({
      ...ev,
      place: placeLabel,
    }));

    return {
      family,
      role,
      entitlements,
      members,
      upcoming_memorials: upcoming,
      warnings: currentCal.warnings,
    };
  }

  async addMember(familyId: string, userId: string, dto: AddV2MemberDto) {
    await this.requireMembership(familyId, userId, ['owner', 'admin', 'editor']);
    const ent = (
      await this.db.query<{
        effective_profile_limit: number | null;
        used_profiles: number;
        is_downgraded: boolean;
        plan_name: string;
      }>('SELECT effective_profile_limit, used_profiles, is_downgraded, plan_name FROM public.v_family_entitlements WHERE family_id = $1', [
        familyId,
      ])
    ).rows[0];

    if (
      ent?.effective_profile_limit != null &&
      ent.used_profiles >= ent.effective_profile_limit
    ) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        `Gia đình đã đạt giới hạn ${ent.effective_profile_limit} hồ sơ phả hệ của ${ent.plan_name}. Vui lòng nâng cấp gói để thêm thành viên mới.`,
        { code: 'PROFILE_LIMIT_REACHED', field: 'full_name' },
      );
    }

    const fullName = dto.full_name?.trim() ?? '';
    if (fullName.length < 2 || fullName.length > 100 || /\d/.test(fullName)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Họ và tên thành viên cần từ 2 đến 100 chữ cái và không chứa chữ số (QD-01).',
        { code: 'INVALID_MEMBER_NAME', field: 'full_name' },
      );
    }
    const gender = dto.gender === 'female' ? 'female' : dto.gender === 'male' ? 'male' : null;
    if (!gender) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Vui lòng chọn giới tính Nam hoặc Nữ.', {
        code: 'GENDER_REQUIRED',
        field: 'gender',
      });
    }
    const isDeceased = Boolean(dto.is_deceased || dto.death_year || dto.death_lunar_day);
    if (isDeceased) {
      const lDay = Number(dto.death_lunar_day);
      const lMonth = Number(dto.death_lunar_month);
      if (!Number.isInteger(lDay) || lDay < 1 || lDay > 30) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Hồ sơ người đã khuất cần ngày mất âm lịch hợp lệ (1–30).',
          { code: 'INVALID_LUNAR_DAY', field: 'death_lunar_day' },
        );
      }
      if (!Number.isInteger(lMonth) || lMonth < 1 || lMonth > 12) {
        throwV2Error(
          HttpStatus.BAD_REQUEST,
          'Hồ sơ người đã khuất cần tháng mất âm lịch hợp lệ (1–12).',
          { code: 'INVALID_LUNAR_MONTH', field: 'death_lunar_month' },
        );
      }
    }

    const memberId = randomUUID();
    const generation = Math.max(1, Math.min(20, Math.floor(Number(dto.generation || 1))));
    try {
      await this.db.query(
        `INSERT INTO public.family_members
           (id, family_id, full_name, nickname, honorific, gender, generation, birth_year, death_year, is_deceased, father_id, mother_id, created_by)
         VALUES ($1, $2, $3, $4, $5, $6, $7, $8, $9, $10, $11, $12, $13)`,
        [
          memberId,
          familyId,
          fullName,
          dto.nickname?.trim() || null,
          dto.honorific?.trim() || null,
          gender,
          generation,
          dto.birth_year ?? null,
          dto.death_year ?? null,
          isDeceased,
          dto.father_id || null,
          dto.mother_id || null,
          userId,
        ],
      );

      if (isDeceased) {
        const isLeap = Boolean(dto.death_lunar_is_leap);
        const policy = isLeap ? (dto.leap_month_policy ?? 'regular') : 'regular';
        await this.db.query(
          `INSERT INTO public.deceased_profiles
             (member_id, family_id, death_lunar_day, death_lunar_month, death_lunar_year, death_lunar_is_leap, leap_month_policy, grave_location)
           VALUES ($1, $2, $3, $4, $5, $6, $7, $8)`,
          [
            memberId,
            familyId,
            Number(dto.death_lunar_day),
            Number(dto.death_lunar_month),
            dto.death_lunar_year ?? dto.death_year ?? null,
            isLeap,
            policy,
            dto.grave_location?.trim() || '',
          ],
        );
        for (const food of dto.favorite_foods ?? []) {
          const clean = food.trim();
          if (clean) {
            await this.db.query(
              `INSERT INTO public.member_favorite_foods (family_id, member_id, food_name)
               VALUES ($1, $2, $3) ON CONFLICT DO NOTHING`,
              [familyId, memberId, clean],
            );
          }
        }
      }
      return { id: memberId };
    } catch (err) {
      mapPgErrorToV2(err, 'Chưa lưu được hồ sơ thành viên.');
    }
  }

  async listMemberships(familyId: string, userId: string) {
    await this.requireMembership(familyId, userId, ['owner', 'admin']);
    const memberships = (
      await this.db.query(
        `SELECT fm.id, fm.user_id, up.email, up.full_name, fm.role, fm.status, fm.member_id, fm.joined_at
         FROM public.family_memberships fm
         JOIN public.user_profiles up ON up.id = fm.user_id
         WHERE fm.family_id = $1 AND fm.status <> 'removed'
         ORDER BY fm.joined_at ASC`,
        [familyId],
      )
    ).rows;
    const invitations = (
      await this.db.query(
        `SELECT id, invite_type, email, target_role, display_code, max_uses, used_count, expires_at, revoked_at, created_at
         FROM public.family_invitations
         WHERE family_id = $1 AND revoked_at IS NULL AND expires_at > now()
         ORDER BY created_at DESC LIMIT 20`,
        [familyId],
      )
    ).rows;
    const entitlements = (
      await this.db.query(
        'SELECT * FROM public.v_family_entitlements WHERE family_id = $1',
        [familyId],
      )
    ).rows[0];
    return { memberships, invitations, entitlements };
  }

  async createInvitation(
    familyId: string,
    actorId: string,
    dto: CreateV2InvitationDto,
  ) {
    await this.requireMembership(familyId, actorId, ['owner', 'admin']);
    const ent = (
      await this.db.query<{
        effective_seat_limit: number | null;
        used_active_seats: number;
        plan_name: string;
      }>(
        'SELECT effective_seat_limit, used_active_seats, plan_name FROM public.v_family_entitlements WHERE family_id = $1',
        [familyId],
      )
    ).rows[0];

    if (
      ent?.effective_seat_limit != null &&
      ent.used_active_seats >= ent.effective_seat_limit
    ) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        `Gia đình đã dùng hết ${ent.effective_seat_limit}/${ent.effective_seat_limit} tài khoản của ${ent.plan_name}. Hãy nâng cấp gói hoặc mua thêm gói ghế.`,
        { code: 'SEAT_LIMIT_REACHED', field: 'email' },
      );
    }

    const inviteType = dto.invite_type ?? 'join_code';
    const role = dto.role ?? 'member';

    if (inviteType === 'join_code') {
      const code = `HH-${randomBytes(3).toString('hex').toUpperCase()}`;
      const maxUses = Math.max(1, Math.min(50, Math.floor(Number(dto.max_uses ?? 10))));
      await this.db.query(
        `INSERT INTO public.family_invitations (family_id, invite_type, target_role, display_code, token_hash, max_uses, expires_at, created_by)
         VALUES ($1, 'join_code', $2, $3, $4, $5, now() + interval '7 days', $6)`,
        [familyId, role, code, hashToken(code), maxUses, actorId],
      );
      return { invite_type: 'join_code', join_code: code, role, max_uses: maxUses };
    }

    const email = dto.email?.trim().toLowerCase() ?? '';
    if (!email || !EMAIL_RE.test(email)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Vui lòng nhập email hợp lệ của người thân.',
        { code: 'INVALID_EMAIL', field: 'email' },
      );
    }

    const existing = (
      await this.db.query<{ id: string; email_verified_at: string | null }>(
        'SELECT id, email_verified_at::text FROM public.user_profiles WHERE lower(email) = $1',
        [email],
      )
    ).rows[0];

    if (existing?.email_verified_at) {
      const activeMember = (
        await this.db.query<{ status: string }>(
          'SELECT status FROM public.family_memberships WHERE family_id = $1 AND user_id = $2',
          [familyId, existing.id],
        )
      ).rows[0];
      if (activeMember && activeMember.status !== 'removed') {
        throwV2Error(
          HttpStatus.CONFLICT,
          'Người dùng với email này đã có mặt trong gia phả.',
          { code: 'ALREADY_MEMBER', field: 'email' },
        );
      }
    }

    const famInfo = (
      await this.db.query<{ name: string }>(
        'SELECT name FROM public.families WHERE id = $1',
        [familyId],
      )
    ).rows[0];
    const actorInfo = (
      await this.db.query<{ full_name: string }>(
        'SELECT full_name FROM public.user_profiles WHERE id = $1',
        [actorId],
      )
    ).rows[0];

    const code = `HH-${randomBytes(3).toString('hex').toUpperCase()}`;
    await this.db.query(
      `INSERT INTO public.family_invitations (family_id, invite_type, email, target_role, display_code, token_hash, max_uses, expires_at, created_by)
       VALUES ($1, 'email_link', $2, $3, $4, $5, 1, now() + interval '7 days', $6)`,
      [familyId, email, role, code, hashToken(code), actorId],
    );
    const inviteUrl = `${this.mail.getPublicAppUrl()}/invite?code=${code}`;
    const roleLabel = role === 'admin' ? 'Quản trị gia phả' : role === 'treasurer' ? 'Thủ quỹ' : role === 'editor' ? 'Biên tập' : 'Thành viên gia đình';
    const mailRes = await this.mail.sendFamilyInviteEmail({
      to: email,
      familyName: famInfo?.name ?? 'Gia phả Hương Hỏa',
      inviterName: actorInfo?.full_name ?? 'Ban quản trị gia phả',
      inviteUrl,
      code,
      roleLabel,
    });
    return {
      invite_type: 'email_link',
      join_code: code,
      invite_url: inviteUrl,
      email,
      email_sent: mailRes.sent,
      role,
    };
  }

  async previewInvitation(rawCode: string) {
    const trimmed = rawCode?.trim() ?? '';
    const extracted = trimmed.match(/HH-[A-Z0-9]{6}/i)?.[0];
    const code = (extracted ?? trimmed).toUpperCase();
    if (!code) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Liên kết mời không hợp lệ.', {
        code: 'INVITE_CODE_REQUIRED',
      });
    }
    const row = (
      await this.db.query<{
        family_name: string;
        hometown: string | null;
        target_role: V2Role;
        max_uses: number;
        used_count: number;
        expires_at: string;
        revoked_at: string | null;
      }>(
        `SELECT f.name AS family_name, f.hometown, fi.target_role,
                fi.max_uses, fi.used_count, fi.expires_at::text, fi.revoked_at::text
         FROM public.family_invitations fi
         JOIN public.families f ON f.id = fi.family_id
         WHERE fi.token_hash = $1 AND f.archived_at IS NULL`,
        [hashToken(code)],
      )
    ).rows[0];
    if (!row || row.revoked_at || new Date(row.expires_at).getTime() <= Date.now()) {
      throwV2Error(
        HttpStatus.NOT_FOUND,
        'Lời mời không tồn tại, đã bị thu hồi hoặc đã hết hạn.',
        { code: 'INVALID_OR_EXPIRED_INVITE' },
      );
    }
    if (row.used_count >= row.max_uses) {
      throwV2Error(
        HttpStatus.GONE,
        'Lời mời này đã được sử dụng. Hãy liên hệ người thân để nhận lời mời mới.',
        { code: 'INVITE_EXHAUSTED' },
      );
    }
    const roleMap: Record<V2Role, string> = {
      owner: 'Trưởng tộc',
      admin: 'Quản trị gia phả',
      treasurer: 'Thủ quỹ',
      editor: 'Biên tập',
      member: 'Thành viên gia đình',
    };
    return {
      code,
      family_name: row.family_name,
      hometown: row.hometown,
      role_label: roleMap[row.target_role] ?? 'Thành viên gia đình',
      expires_at: row.expires_at,
    };
  }

  async joinByCode(userId: string, rawCode: string) {
    const trimmed = rawCode?.trim() ?? '';
    const extracted = trimmed.match(/HH-[A-Z0-9]{6}/i)?.[0];
    const code = (extracted ?? trimmed).toUpperCase();
    if (!code) {
      throwV2Error(HttpStatus.BAD_REQUEST, 'Vui lòng nhập mã mời gia đình.', {
        code: 'INVITE_CODE_REQUIRED',
        field: 'code',
      });
    }
    const inv = (
      await this.db.query<{
        id: string;
        family_id: string;
        target_role: V2Role;
        target_member_id: string | null;
        max_uses: number;
        used_count: number;
        expires_at: string;
        revoked_at: string | null;
      }>(
        'SELECT * FROM public.family_invitations WHERE token_hash = $1',
        [hashToken(code)],
      )
    ).rows[0];

    if (!inv || inv.revoked_at || new Date(inv.expires_at).getTime() <= Date.now()) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mã mời không tồn tại, đã bị thu hồi hoặc đã hết hạn.',
        { code: 'INVALID_OR_EXPIRED_INVITE', field: 'code' },
      );
    }
    if (inv.used_count >= inv.max_uses) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mã mời này đã hết lượt sử dụng. Vui lòng xin Trưởng họ mã mới.',
        { code: 'INVITE_EXHAUSTED', field: 'code' },
      );
    }

    const existing = (
      await this.db.query<{ status: string }>(
        'SELECT status FROM public.family_memberships WHERE family_id = $1 AND user_id = $2',
        [inv.family_id, userId],
      )
    ).rows[0];
    if (existing && existing.status === 'active') {
      const fam = (await this.db.query('SELECT id, slug, name FROM public.families WHERE id = $1', [inv.family_id])).rows[0];
      return { already_member: true, family: fam };
    }

    const ent = (
      await this.db.query<{ effective_seat_limit: number | null; used_active_seats: number; plan_name: string }>(
        'SELECT effective_seat_limit, used_active_seats, plan_name FROM public.v_family_entitlements WHERE family_id = $1',
        [inv.family_id],
      )
    ).rows[0];
    if (ent?.effective_seat_limit != null && ent.used_active_seats >= ent.effective_seat_limit) {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        `Gia đình đã đủ tối đa ${ent.effective_seat_limit} tài khoản của ${ent.plan_name}. Nhờ Trưởng họ nâng cấp hoặc mua thêm ghế trước khi tham gia.`,
        { code: 'SEAT_LIMIT_REACHED', field: 'code' },
      );
    }

    await this.db.query(
      `INSERT INTO public.family_memberships (family_id, user_id, member_id, role, status)
       VALUES ($1, $2, $3, $4, 'active')
       ON CONFLICT (family_id, user_id) DO UPDATE SET role = EXCLUDED.role, status = 'active', updated_at = now()`,
      [inv.family_id, userId, inv.target_member_id, inv.target_role],
    );
    await this.db.query(
      'UPDATE public.family_invitations SET used_count = used_count + 1 WHERE id = $1',
      [inv.id],
    );
    const fam = (await this.db.query('SELECT id, slug, name FROM public.families WHERE id = $1', [inv.family_id])).rows[0];
    return { joined: true, family: fam };
  }

  async updateMembership(
    familyId: string,
    actorId: string,
    targetUserId: string,
    body: { role?: V2Role; status?: 'active' | 'locked' | 'removed' },
  ) {
    const { role: actorRole } = await this.requireMembership(familyId, actorId, [
      'owner',
      'admin',
    ]);
    this.assertUuid(targetUserId, 'Mã người dùng');

    const target = (
      await this.db.query<{ role: V2Role; status: string }>(
        'SELECT role, status FROM public.family_memberships WHERE family_id = $1 AND user_id = $2',
        [familyId, targetUserId],
      )
    ).rows[0];
    if (!target) {
      throwV2Error(HttpStatus.NOT_FOUND, 'Không tìm thấy thành viên trong gia đình.', {
        code: 'MEMBERSHIP_NOT_FOUND',
      });
    }
    if (target.role === 'owner' && actorRole !== 'owner') {
      throwV2Error(
        HttpStatus.FORBIDDEN,
        'Không thể thay đổi quyền hoặc khóa Trưởng tộc (Owner).',
        { code: 'CANNOT_MODIFY_OWNER' },
      );
    }
    if (body.role === 'owner') {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Vui lòng dùng chức năng Chuyển giao quyền Trưởng tộc để đổi Owner.',
        { code: 'USE_TRANSFER_OWNERSHIP' },
      );
    }

    const nextRole = body.role ?? target.role;
    const nextStatus = body.status ?? target.status;

    if (targetUserId === actorId && nextStatus !== 'active') {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Bạn không thể tự khóa hoặc xóa tài khoản của chính mình.',
        { code: 'CANNOT_LOCK_SELF' },
      );
    }

    if (target.role === 'owner' && nextStatus !== 'active') {
      throwV2Error(
        HttpStatus.CONFLICT,
        'Không thể khóa hoặc xóa Trưởng tộc duy nhất. Hãy chuyển giao quyền Owner trước.',
        { code: 'LAST_OWNER_PROTECTED' },
      );
    }

    await this.db.query(
      `UPDATE public.family_memberships SET role = $1, status = $2, updated_at = now()
       WHERE family_id = $3 AND user_id = $4`,
      [nextRole, nextStatus, familyId, targetUserId],
    );
    await this.db.query(
      `INSERT INTO public.audit_logs (family_id, actor_user_id, action, target_type, target_id, before_data, after_data)
       VALUES ($1, $2, 'membership_updated', 'family_memberships', $3, $4, $5)`,
      [
        familyId,
        actorId,
        targetUserId,
        JSON.stringify(target),
        JSON.stringify({ role: nextRole, status: nextStatus }),
      ],
    );
    return { ok: true };
  }

  async transferOwnership(
    familyId: string,
    actorId: string,
    newOwnerId: string,
    password: string,
  ) {
    await this.requireMembership(familyId, actorId, ['owner']);
    this.assertUuid(newOwnerId, 'Mã thành viên nhận bàn giao');
    if (newOwnerId === actorId) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Bạn đang là Trưởng tộc (Owner) của gia đình này rồi.',
        { code: 'SAME_OWNER' },
      );
    }

    const cred = (
      await this.db.query<{ password_hash: string }>(
        'SELECT password_hash FROM private.local_auth_credentials WHERE user_id = $1',
        [actorId],
      )
    ).rows[0];
    if (!cred || !verifyPasswordLocal(password || '', cred.password_hash)) {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Mật khẩu xác nhận chưa chính xác. Vui lòng nhập lại mật khẩu của bạn.',
        { code: 'WRONG_PASSWORD', field: 'password' },
      );
    }

    const target = (
      await this.db.query<{ status: string }>(
        'SELECT status FROM public.family_memberships WHERE family_id = $1 AND user_id = $2',
        [familyId, newOwnerId],
      )
    ).rows[0];
    if (!target || target.status !== 'active') {
      throwV2Error(
        HttpStatus.BAD_REQUEST,
        'Thành viên nhận bàn giao phải đang hoạt động trong gia đình.',
        { code: 'INVALID_TARGET_OWNER' },
      );
    }

    await this.db.query('UPDATE public.families SET owner_user_id = $1, updated_at = now() WHERE id = $2', [
      newOwnerId,
      familyId,
    ]);
    await this.db.query(
      "UPDATE public.family_memberships SET role = 'owner', updated_at = now() WHERE family_id = $1 AND user_id = $2",
      [familyId, newOwnerId],
    );
    await this.db.query(
      "UPDATE public.family_memberships SET role = 'admin', updated_at = now() WHERE family_id = $1 AND user_id = $2",
      [familyId, actorId],
    );
    await this.db.query(
      `INSERT INTO public.audit_logs (family_id, actor_user_id, action, target_type, target_id, after_data)
       VALUES ($1, $2, 'ownership_transferred', 'families', $1, $3)`,
      [familyId, actorId, JSON.stringify({ previous_owner: actorId, new_owner: newOwnerId })],
    );
    return { ok: true };
  }
}
