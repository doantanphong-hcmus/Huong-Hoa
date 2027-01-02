import { HttpStatus, Injectable } from '@nestjs/common';
import { LocalDbService } from '../../local-db/local-db.service.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { throwV2Error } from '../common/v2-errors.js';
import { lunarDateText, renderPrayer } from './render-prayer.js';

export interface PrayerBody {
  ritual_kind?: unknown;
  region_dialect?: unknown;
  title?: unknown;
  body_template?: unknown;
}

type Template = {
  id: string;
  family_id: string | null;
  ritual_kind: string;
  region_dialect: string;
  title: string;
  body_template: string;
};

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const KINDS = [
  'tien_thuong',
  'tieu_tuong',
  'dai_tuong',
  'cat_ky',
  'hiep_ky',
  'thanh_minh',
  'chap_ma',
  'tat_nien',
];
const REGIONS = ['all', 'north', 'central', 'south'];
const COLUMNS =
  'id, family_id, ritual_kind, region_dialect, title, body_template';

const fail = (
  message: string,
  code: string,
  status = HttpStatus.BAD_REQUEST,
): never => throwV2Error(status, message, { code });

@Injectable()
export class V2PrayersService {
  constructor(private readonly db: LocalDbService) {}

  private id(value: string) {
    if (!UUID.test(value ?? '')) fail('Mã dữ liệu không hợp lệ.', 'INVALID_ID');
  }

  private async access(auth: V2AuthContext, familyId: string, write = false) {
    this.id(familyId);
    const row = (
      await this.db.query<{
        role: string;
        features: Record<string, boolean>;
      }>(
        `SELECT m.role, e.features FROM public.family_memberships m
         JOIN public.v_family_entitlements e ON e.family_id = m.family_id
         WHERE m.family_id = $1 AND m.user_id = $2 AND m.status = 'active'`,
        [familyId, auth.user.id],
      )
    ).rows[0];
    if (!row)
      fail(
        'Bạn không có quyền vào gia phả này.',
        'ACCESS_REVOKED',
        HttpStatus.FORBIDDEN,
      );
    if (!row.features?.prayer_book)
      fail(
        'Gói hiện tại chưa có Kho văn khấn.',
        'FEATURE_REQUIRED',
        HttpStatus.FORBIDDEN,
      );
    const canWrite = ['owner', 'admin', 'editor'].includes(row.role);
    if (write && !canWrite)
      fail(
        'Chỉ Trưởng tộc, Phó ban và Biên tập được sửa văn khấn.',
        'INSUFFICIENT_ROLE',
        HttpStatus.FORBIDDEN,
      );
    return canWrite;
  }

  private normalize(body: PrayerBody) {
    const kind =
      typeof body.ritual_kind === 'string' ? body.ritual_kind : '';
    const region =
      body.region_dialect === undefined || body.region_dialect === null
        ? 'all'
        : typeof body.region_dialect === 'string'
          ? body.region_dialect
          : '';
    const title = typeof body.title === 'string' ? body.title.trim() : '';
    const text =
      typeof body.body_template === 'string' ? body.body_template.trim() : '';
    if (
      !KINDS.includes(kind) ||
      !REGIONS.includes(region) ||
      title.length < 2 ||
      title.length > 140 ||
      !text ||
      text.length > 10000
    )
      fail('Vui lòng kiểm tra thông tin đã nhập.', 'INVALID_FIELD');
    return [kind, region, title, text];
  }

  async list(
    auth: V2AuthContext,
    familyId: string,
    query: { ritual_kind?: string; region_dialect?: string },
  ) {
    const canWrite = await this.access(auth, familyId);
    const kind = query.ritual_kind ?? '';
    const region = query.region_dialect ?? '';
    if (
      (kind && !KINDS.includes(kind)) ||
      (region && !REGIONS.includes(region))
    )
      fail('Bộ lọc không hợp lệ.', 'INVALID_FILTER');
    const templates = (
      await this.db.query<Template>(
        `SELECT ${COLUMNS} FROM public.ritual_prayer_templates
         WHERE (family_id IS NULL OR family_id = $1)
           AND ($2 = '' OR ritual_kind = $2)
           AND ($3 = '' OR region_dialect IN ($3, 'all'))
         ORDER BY family_id NULLS LAST, title, id`,
        [familyId, kind, region],
      )
    ).rows;
    return { templates, can_write: canWrite };
  }

  async create(auth: V2AuthContext, familyId: string, body: PrayerBody) {
    await this.access(auth, familyId, true);
    const template = (
      await this.db.query<Template>(
        `INSERT INTO public.ritual_prayer_templates
           (family_id, ritual_kind, region_dialect, title, body_template)
         VALUES ($1, $2, $3, $4, $5) RETURNING ${COLUMNS}`,
        [familyId, ...this.normalize(body)],
      )
    ).rows[0];
    return { template };
  }

  // Mẫu hệ thống có family_id NULL nên không bao giờ khớp điều kiện sửa/xóa.
  async update(
    auth: V2AuthContext,
    familyId: string,
    id: string,
    body: PrayerBody,
  ) {
    await this.access(auth, familyId, true);
    this.id(id);
    const template = (
      await this.db.query<Template>(
        `UPDATE public.ritual_prayer_templates
         SET ritual_kind = $3, region_dialect = $4, title = $5,
             body_template = $6, updated_at = now()
         WHERE id = $1 AND family_id = $2 RETURNING ${COLUMNS}`,
        [id, familyId, ...this.normalize(body)],
      )
    ).rows[0];
    if (!template) this.notFound();
    return { template };
  }

  async remove(auth: V2AuthContext, familyId: string, id: string) {
    await this.access(auth, familyId, true);
    this.id(id);
    const row = (
      await this.db.query(
        `DELETE FROM public.ritual_prayer_templates
         WHERE id = $1 AND family_id = $2 RETURNING id`,
        [id, familyId],
      )
    ).rows[0];
    if (!row) this.notFound();
    return { deleted: true };
  }

  async render(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    templateId: string,
  ) {
    await this.access(auth, familyId);
    this.id(eventId);
    this.id(templateId);
    const template = (
      await this.db.query<Template>(
        `SELECT ${COLUMNS} FROM public.ritual_prayer_templates
         WHERE id = $1 AND (family_id IS NULL OR family_id = $2)`,
        [templateId, familyId],
      )
    ).rows[0];
    if (!template) this.notFound();
    const event = (
      await this.db.query<{
        lunar_day: number | null;
        lunar_month: number | null;
        lunar_year: number;
        is_lunar_leap: boolean;
        location_address: string | null;
        location_name: string | null;
        family_name: string;
        lineage_name: string | null;
        hometown: string | null;
      }>(
        `SELECT e.lunar_day::int, e.lunar_month::int, e.lunar_year::int,
                e.is_lunar_leap, e.location_address, e.location_name,
                f.name AS family_name, f.lineage_name, f.hometown
         FROM public.memorial_events e
         JOIN public.families f ON f.id = e.family_id
         WHERE e.id = $1 AND e.family_id = $2`,
        [eventId, familyId],
      )
    ).rows[0];
    if (!event)
      fail('Không tìm thấy dịp giỗ.', 'EVENT_NOT_FOUND', HttpStatus.NOT_FOUND);
    const ancestors = (
      await this.db.query<{ full_name: string; honorific: string | null }>(
        `SELECT m.full_name, m.honorific
         FROM public.memorial_event_subjects s
         JOIN public.family_members m ON m.id = s.member_id
         WHERE s.event_id = $1 AND s.family_id = $2
         ORDER BY s.is_primary DESC, m.full_name`,
        [eventId, familyId],
      )
    ).rows;
    return {
      template,
      text: renderPrayer(template.body_template, {
        family_name: event.lineage_name || event.family_name,
        address:
          event.location_address || event.location_name || event.hometown,
        ancestors_list: ancestors
          .map((a) => [a.honorific, a.full_name].filter(Boolean).join(' '))
          .join(', '),
        lunar_date_text: lunarDateText(
          event.lunar_day,
          event.lunar_month,
          event.lunar_year,
          event.is_lunar_leap,
          template.ritual_kind === 'tien_thuong',
        ),
      }),
    };
  }

  private notFound(): never {
    return fail(
      'Không tìm thấy bài văn khấn.',
      'PRAYER_NOT_FOUND',
      HttpStatus.NOT_FOUND,
    );
  }
}
