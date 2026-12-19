import {
  BadRequestException,
  Injectable,
  NotFoundException,
  ServiceUnavailableException,
  Logger,
  ForbiddenException,
} from '@nestjs/common';
import { buildMemorialsIcs } from './ics.js';
import { buildMemorials } from './memorial.js';
import { dateKey as dateKeyForValidation, lunarToSolar } from './lunar.js';
import { SupabaseService } from '../supabase/supabase.service.js';
import type {
  MemorialHouseholdItem,
  MemorialHouseholdRow,
  MemorialTaskItem,
  MemorialTaskRow,
} from '../preparations/dto/preparations.dto.js';
import {
  mapMemorialHousehold,
  mapMemorialTask,
} from '../preparations/preparations.mapper.js';
import type {
  FamilyMemberRecord,
  SaveFamilyMemberDto,
} from './dto/save-family-member.dto.js';

interface MemberRow {
  id: string;
  name: string;
  role: string;
  generation: number;
  birth_year: number | null;
  death_year: number | null;
  southern_rank: string | null;
  father_id: string | null;
  mother_id: string | null;
  spouse_id: string | null;
}

interface DeceasedProfileRow {
  member_id: string;
  death_lunar_year: number | null;
  death_lunar_leap: boolean;
  leap_policy: 'regular' | 'leap' | 'both';
  eve_worship_time: string;
  lunar_day: number | null;
  lunar_month: number | null;
  default_worship_time: string | null;
  honorific: string | null;
  portrait_url: string | null;
  biography: string | null;
  grave_location: string | null;
  grave_map_url: string | null;
  is_hidden: boolean | null;
}

interface FavoriteFoodRow {
  member_id: string;
  name: string;
}

export interface UploadedPortraitFile {
  buffer: Buffer;
  mimetype: string;
  originalname: string;
  size: number;
}

const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/gif',
]);
const MAX_PORTRAIT_BYTES = 5 * 1024 * 1024;

@Injectable()
export class FamilyService {
  private readonly logger = new Logger(FamilyService.name);
  constructor(private readonly supabaseService: SupabaseService) {}

  private fail(error: { code?: string; message: string }): never {
    if (error.code === '42501') throw new ForbiddenException(error.message);
    throw new BadRequestException(error.message);
  }
  private portraitPath(url: string, base?: string): string | null {
    if (!base) return null;
    try {
      const value = new URL(url),
        root = new URL(base);
      if (value.origin !== root.origin) return null;
      const match = value.pathname.match(
        /^\/storage\/v1\/object\/(?:public|sign)\/portraits\/(.+)$/,
      );
      return match ? decodeURIComponent(match[1]) : null;
    } catch {
      return null;
    }
  }
  private canonicalPortrait(url: string, base?: string): string {
    const path = this.portraitPath(url, base);
    return path && base
      ? base + path.split('/').map(encodeURIComponent).join('/')
      : url;
  }

  private validateMemberDates(member: SaveFamilyMemberDto): void {
    const currentYear = new Date().getFullYear();
    if (
      member.birth_year !== null &&
      (member.birth_year < 1800 || member.birth_year > currentYear)
    ) {
      throw new BadRequestException(
        `Năm sinh phải nằm trong khoảng 1800 – ${currentYear}.`,
      );
    }
    if (
      member.death_year !== null &&
      (member.death_year < 1800 || member.death_year > currentYear)
    ) {
      throw new BadRequestException(
        `Năm mất phải nằm trong khoảng 1800 – ${currentYear}.`,
      );
    }
    if (
      member.birth_year !== null &&
      member.death_year !== null &&
      member.death_year < member.birth_year
    ) {
      throw new BadRequestException('Năm mất phải lớn hơn hoặc bằng năm sinh.');
    }
    if (
      member.death_year === null &&
      (member.lunar_day !== null ||
        member.lunar_month !== null ||
        member.death_lunar_year != null ||
        member.death_lunar_leap)
    ) {
      throw new BadRequestException(
        'Chỉ nhập ngày giỗ âm lịch khi đã có năm mất.',
      );
    }
  }

  async loadFamily(
    accessToken: string,
    familyId?: string,
  ): Promise<FamilyMemberRecord[]> {
    const client = this.supabaseService.createUserClient(accessToken, familyId);

    const [members, profiles, foods] = await Promise.all([
      client
        .from('family_members')
        .select(
          'id,name,role,generation,birth_year,death_year,southern_rank,father_id,mother_id,spouse_id',
        )
        .order('generation')
        .order('birth_year'),
      client
        .from('deceased_profiles')
        // Map only the public fields below; old databases may not have S2-03 columns yet.
        .select('*'),
      client.from('favorite_foods').select('member_id,name').order('name'),
    ]);

    if (members.error) this.fail(members.error);
    if (profiles.error) this.fail(profiles.error);
    if (foods.error) this.fail(foods.error);

    const memberRows = (members.data ?? []) as MemberRow[];
    const profileRows = (profiles.data ?? []) as DeceasedProfileRow[];
    const foodRows = (foods.data ?? []) as FavoriteFoodRow[];

    const bucket = client.storage?.from('portraits');
    const base = bucket?.getPublicUrl('').data.publicUrl;
    const paths = profileRows
      .map((p) => p.portrait_url && this.portraitPath(p.portrait_url, base))
      .filter((p): p is string => Boolean(p));
    const urls = new Map<string, string>();
    if (paths.length) {
      try {
        const signed = await bucket!.createSignedUrls(paths, 300);
        if (signed.error)
          this.logger.warn(
            'Không ký được URL ảnh thờ; trả hồ sơ với ảnh mặc định.',
          );
        else
          for (const item of signed.data ?? []) {
            if (item.path && item.signedUrl && !item.error)
              urls.set(item.path, item.signedUrl);
            else
              this.logger.warn(
                'Một ảnh thờ không có bản xem được; dùng ảnh mặc định.',
              );
          }
      } catch {
        this.logger.warn(
          'Dịch vụ ảnh thờ không phản hồi; vẫn trả danh sách gia phả.',
        );
      }
    }
    return memberRows.map((member) => {
      const profile = profileRows.find((item) => item.member_id === member.id);
      return {
        ...member,
        death_lunar_year: profile?.death_lunar_year ?? null,
        death_lunar_leap: profile?.death_lunar_leap ?? false,
        leap_policy: profile?.leap_policy ?? 'regular',
        eve_worship_time: profile?.eve_worship_time ?? '17:00',
        lunar_day: profile?.lunar_day ?? null,
        lunar_month: profile?.lunar_month ?? null,
        default_worship_time: profile?.default_worship_time ?? null,
        honorific: profile?.honorific ?? null,
        portrait_url: profile?.portrait_url
          ? this.portraitPath(profile.portrait_url, base)
            ? (urls.get(this.portraitPath(profile.portrait_url, base)!) ?? null)
            : profile.portrait_url
          : null,
        biography: profile?.biography ?? '',
        grave_location: profile?.grave_location ?? '',
        grave_map_url: profile?.grave_map_url ?? null,
        is_hidden: profile?.is_hidden ?? false,
        favorite_foods: foodRows
          .filter((item) => item.member_id === member.id)
          .map((item) => item.name),
      };
    });
  }

  async loadMemorials(accessToken: string, year: number, familyId?: string) {
    const { calendars } = await this.loadMemorialCalendars(
      accessToken,
      [year],
      familyId,
    );
    const { events, warnings } = calendars[0];
    return { events, warnings };
  }

  async exportMemorialsIcs(
    accessToken: string,
    year: number,
    occasionKey?: string,
    familyId?: string,
  ): Promise<{ filename: string; content: string }> {
    const { events } = await this.loadMemorials(accessToken, year, familyId);
    const cleanKey = occasionKey?.trim();
    const filtered = cleanKey
      ? events.filter((event) => event.id === cleanKey)
      : events;
    if (cleanKey && filtered.length === 0) {
      throw new NotFoundException('Không tìm thấy dịp giỗ để xuất lịch.');
    }
    const safeSuffix = cleanKey
      ? cleanKey.replace(/[^A-Za-z0-9_-]+/g, '-')
      : String(year);
    return {
      filename: `huong-hoa-lich-gio-${safeSuffix}.ics`,
      content: buildMemorialsIcs(filtered, {
        calendarName: cleanKey
          ? filtered[0].title
          : `Lịch giỗ Hương Hỏa ${year}`,
      }),
    };
  }

  async loadMemorialCalendars(
    accessToken: string,
    years: number[],
    familyId?: string,
  ) {
    if (
      !years.length ||
      years.length > 3 ||
      years.some(
        (year) => !Number.isInteger(year) || year < 1801 || year > 2198,
      )
    )
      throw new BadRequestException(
        'Chọn từ 1 đến 3 năm nguyên trong khoảng 1801–2198.',
      );
    const members = await this.loadFamily(accessToken, familyId);
    const calendars = [...new Set(years)].map((year) => ({
      year,
      ...buildMemorials(members, year),
    }));

    const occasionKeys = Array.from(
      new Set(
        calendars.flatMap((calendar) =>
          calendar.events.map((event) => event.id),
        ),
      ),
    );
    if (
      occasionKeys.length > 0 &&
      typeof this.supabaseService?.createUserClient === 'function'
    ) {
      const client = this.supabaseService.createUserClient(
        accessToken,
        familyId,
      );
      const [tasksRes, householdsRes] = await Promise.all([
        client
          .from('memorial_tasks')
          .select(
            'id,occasion_key,title,due,done,assigned_to,created_by,created_at,updated_at',
          )
          .in('occasion_key', occasionKeys)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true }),
        client
          .from('memorial_households')
          .select(
            'id,occasion_key,name,invited,response,people,created_by,created_at,updated_at',
          )
          .in('occasion_key', occasionKeys)
          .order('created_at', { ascending: true })
          .order('id', { ascending: true }),
      ]);

      const tasksByOccasion = new Map<string, MemorialTaskItem[]>();
      if (tasksRes.error) {
        if (
          tasksRes.error.code === '42P01' ||
          tasksRes.error.code === 'PGRST205'
        ) {
          this.logger.warn(
            'Bảng memorial_tasks chưa tồn tại; trả danh sách công việc trống.',
          );
        } else {
          this.fail(tasksRes.error);
        }
      } else {
        const taskRows = (tasksRes.data ?? []) as MemorialTaskRow[];
        const assigneeNames = new Map<string, string>();
        const assigneeIds = Array.from(
          new Set(
            taskRows
              .map((row) => row.assigned_to)
              .filter((value): value is string => Boolean(value)),
          ),
        );
        if (
          assigneeIds.length > 0 &&
          typeof this.supabaseService?.createAdminClient === 'function'
        ) {
          try {
            const admin = this.supabaseService.createAdminClient();
            if (typeof admin?.auth?.admin?.getUserById === 'function') {
              const resolved = await Promise.all(
                assigneeIds.map(async (uid) => {
                  const { data } = await admin.auth.admin.getUserById(uid);
                  const rawName = data?.user?.user_metadata?.full_name;
                  const name =
                    typeof rawName === 'string' && rawName.trim()
                      ? rawName.trim()
                      : data?.user?.email?.split('@')[0]?.trim() || 'Thành viên';
                  return [uid, name] as const;
                }),
              );
              for (const [uid, name] of resolved) assigneeNames.set(uid, name);
            }
          } catch {
            // Bỏ qua nếu không tra cứu được tên hiển thị từ Auth admin.
          }
        }
        for (const row of taskRows) {
          const item = mapMemorialTask(row, assigneeNames);
          const list = tasksByOccasion.get(item.occasion_key);
          if (list) list.push(item);
          else tasksByOccasion.set(item.occasion_key, [item]);
        }
      }

      const householdsByOccasion = new Map<string, MemorialHouseholdItem[]>();
      if (householdsRes.error) {
        if (
          householdsRes.error.code === '42P01' ||
          householdsRes.error.code === 'PGRST205'
        ) {
          this.logger.warn(
            'Bảng memorial_households chưa tồn tại; trả danh sách hộ khách mời trống.',
          );
        } else {
          this.fail(householdsRes.error);
        }
      } else {
        for (const row of (householdsRes.data ?? []) as MemorialHouseholdRow[]) {
          const item = mapMemorialHousehold(row);
          const list = householdsByOccasion.get(item.occasion_key);
          if (list) list.push(item);
          else householdsByOccasion.set(item.occasion_key, [item]);
        }
      }

      for (const calendar of calendars) {
        for (const event of calendar.events) {
          event.tasks = tasksByOccasion.get(event.id) ?? [];
          event.households = householdsByOccasion.get(event.id) ?? [];
        }
      }
    }

    return {
      members,
      calendars,
    };
  }

  async saveMember(
    accessToken: string,
    member: SaveFamilyMemberDto,
    familyId?: string,
  ): Promise<{ id: string }> {
    this.validateMemberDates(member);
    if (
      (member.lunar_day != null) !== (member.lunar_month != null) ||
      (member.lunar_day != null &&
        (!Number.isInteger(member.lunar_day) ||
          member.lunar_day < 1 ||
          member.lunar_day > 30)) ||
      (member.lunar_month != null &&
        (!Number.isInteger(member.lunar_month) ||
          member.lunar_month < 1 ||
          member.lunar_month > 12)) ||
      (member.death_lunar_leap && member.death_lunar_year == null)
    ) {
      throw new BadRequestException(
        'Nhập đủ ngày tháng âm hợp lệ; tháng nhuận cần có năm mất âm lịch.',
      );
    }
    if (
      !['regular', 'leap', 'both'].includes(member.leap_policy ?? 'regular') ||
      (member.death_lunar_leap !== undefined &&
        typeof member.death_lunar_leap !== 'boolean') ||
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(
        member.eve_worship_time ?? '17:00',
      ) ||
      !/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/.test(
        member.default_worship_time ?? '10:00',
      )
    ) {
      throw new BadRequestException('Cấu hình lịch giỗ không hợp lệ.');
    }
    if (member.death_lunar_year != null) {
      try {
        if (
          member.death_year === null ||
          !member.lunar_day ||
          !member.lunar_month
        )
          throw new Error();
        const death = lunarToSolar(
          member.lunar_day,
          member.lunar_month,
          member.death_lunar_year,
          member.death_lunar_leap ?? false,
        );
        const todayVietnam = new Date(Date.now() + 7 * 3600000)
          .toISOString()
          .slice(0, 10);
        if (
          death.year !== member.death_year ||
          dateKeyForValidation(death) > todayVietnam
        )
          throw new Error();
      } catch {
        throw new BadRequestException(
          'Ngày mất âm lịch không tồn tại, ở tương lai hoặc không khớp năm mất dương lịch.',
        );
      }
    }

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const { data, error } = await client.rpc('save_family_member', {
      p_death_lunar_year: member.death_lunar_year ?? null,
      p_death_lunar_leap: member.death_lunar_leap ?? false,
      p_leap_policy: member.leap_policy ?? 'regular',
      p_eve_worship_time: member.eve_worship_time ?? '17:00',
      p_id: member.id ?? null,
      p_name: member.name,
      p_role: member.role,
      p_generation: member.generation,
      p_birth_year: member.birth_year,
      p_death_year: member.death_year,
      p_southern_rank: member.southern_rank,
      p_father_id: member.father_id,
      p_mother_id: member.mother_id,
      p_spouse_id: member.spouse_id,
      p_lunar_day: member.lunar_day,
      p_lunar_month: member.lunar_month,
      p_worship_time: member.default_worship_time,
      p_favorite_foods: member.favorite_foods,
      p_honorific: member.honorific ?? null,
      p_portrait_url: member.portrait_url
        ? this.canonicalPortrait(
            member.portrait_url,
            client.storage?.from('portraits').getPublicUrl('').data.publicUrl,
          )
        : null,
      p_biography: member.biography ?? '',
      p_grave_location: member.grave_location ?? '',
      p_grave_map_url: member.grave_map_url ?? null,
    });

    if (error) {
      if (error.code === 'PGRST202') {
        throw new ServiceUnavailableException(
          'Cơ sở dữ liệu chưa cập nhật S2-03. Cần chạy migration 202612070001_s2_03_memorial_calendar.sql trước khi lưu cấu hình lịch giỗ. Hồ sơ hiện có vẫn được giữ nguyên.',
        );
      }
      this.fail(error);
    }

    return { id: data as string };
  }

  async setDeceasedHidden(
    accessToken: string,
    memberId: string,
    hidden: boolean,
    familyId?: string,
  ): Promise<{ ok: boolean }> {
    if (!memberId?.trim()) {
      throw new BadRequestException('Thiếu mã hồ sơ thành viên.');
    }
    const client = this.supabaseService.createUserClient(accessToken, familyId);
    const { error } = await client.rpc('set_deceased_hidden', {
      p_member_id: memberId.trim(),
      p_hidden: Boolean(hidden),
    });

    if (error) {
      this.fail(error);
    }

    return { ok: true };
  }

  async uploadPortrait(
    accessToken: string,
    file?: UploadedPortraitFile,
    familyId?: string,
  ): Promise<{ url: string }> {
    if (!file) {
      throw new BadRequestException('Vui lòng chọn tệp ảnh thờ.');
    }
    if (!ALLOWED_IMAGE_TYPES.has(file.mimetype)) {
      throw new BadRequestException('Chỉ hỗ trợ ảnh JPG, PNG, WEBP hoặc GIF.');
    }
    if (file.size > MAX_PORTRAIT_BYTES) {
      throw new BadRequestException('Ảnh thờ không được vượt quá 5MB.');
    }

    const client = this.supabaseService.createUserClient(accessToken, familyId);
    // Ảnh nằm trong thư mục id gia đình: Storage policy xét quyền theo thư mục, không theo header.
    const { data: access, error: accessError } =
      await client.rpc('get_family_access');
    if (accessError || !access?.family_owner_id)
      throw new ForbiddenException(
        accessError?.message ?? 'Tài khoản chưa được cấp quyền gia đình.',
      );

    const ext = file.originalname.split('.').pop()?.toLowerCase() || 'jpg';
    const safeExt = ext.replace(/[^a-z0-9]/g, '') || 'jpg';
    const path = `${access.family_owner_id}/${Date.now()}-${Math.random().toString(36).slice(2, 8)}.${safeExt}`;

    const { error: uploadError } = await client.storage
      .from('portraits')
      .upload(path, file.buffer, {
        contentType: file.mimetype,
        upsert: true,
      });

    if (uploadError) {
      throw new BadRequestException(uploadError.message);
    }

    const { data: preview, error: previewError } = await client.storage
      .from('portraits')
      .createSignedUrl(path, 300);
    if (previewError || !preview)
      throw new BadRequestException(
        'Ảnh đã tải lên nhưng chưa tạo được bản xem trước.',
      );
    // saveMember removes the temporary signature before persisting this URL.
    return { url: preview.signedUrl };
  }
}
