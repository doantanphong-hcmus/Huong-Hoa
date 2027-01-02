import { HttpStatus, Injectable } from '@nestjs/common';
import { LocalDbService } from '../../local-db/local-db.service.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { throwV2Error } from '../common/v2-errors.js';

export interface JournalBody {
  summary?: unknown;
  lessons_learned?: unknown;
  leftover_notes?: unknown;
  recommended_trays_next_year?: unknown;
  is_sealed?: unknown;
}

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS = `j.id, j.event_id, j.summary, j.lessons_learned, j.leftover_notes,
  j.recommended_trays_next_year::int, j.is_sealed, j.updated_at`;

const fail = (
  message: string,
  code: string,
  status = HttpStatus.BAD_REQUEST,
): never => throwV2Error(status, message, { code });

@Injectable()
export class V2JournalsService {
  constructor(private readonly db: LocalDbService) {}

  private id(value: string) {
    if (!UUID.test(value ?? '')) fail('Mã dữ liệu không hợp lệ.', 'INVALID_ID');
  }

  private async role(auth: V2AuthContext, familyId: string) {
    this.id(familyId);
    const row = (
      await this.db.query<{ role: string }>(
        `SELECT role FROM public.family_memberships
         WHERE family_id = $1 AND user_id = $2 AND status = 'active'`,
        [familyId, auth.user.id],
      )
    ).rows[0];
    if (!row)
      fail(
        'Bạn không có quyền vào gia phả này.',
        'ACCESS_REVOKED',
        HttpStatus.FORBIDDEN,
      );
    return row.role;
  }

  private async load(familyId: string, eventId: string) {
    this.id(eventId);
    const event = (
      await this.db.query<{ status: string; is_locked_history: boolean }>(
        `SELECT status, is_locked_history FROM public.memorial_events
         WHERE id = $1 AND family_id = $2`,
        [eventId, familyId],
      )
    ).rows[0];
    if (!event)
      fail('Không tìm thấy dịp giỗ.', 'EVENT_NOT_FOUND', HttpStatus.NOT_FOUND);
    const journal =
      (
        await this.db.query<{ is_sealed: boolean }>(
          `SELECT ${COLUMNS} FROM public.memorial_journals j
           WHERE j.event_id = $1 AND j.family_id = $2`,
          [eventId, familyId],
        )
      ).rows[0] ?? null;
    return { event, journal };
  }

  // Trigger trong DB dựa vào phiên Supabase nên API phải tự kiểm tra khóa.
  private canWrite(
    role: string,
    locked: boolean,
  ): boolean {
    return locked ? role === 'owner' : ['owner', 'admin', 'editor'].includes(role);
  }

  async get(auth: V2AuthContext, familyId: string, eventId: string) {
    const role = await this.role(auth, familyId);
    const { event, journal } = await this.load(familyId, eventId);
    const locked = event.is_locked_history || Boolean(journal?.is_sealed);
    const ready =
      Boolean(journal) || ['preparing', 'completed'].includes(event.status);
    return { journal, ready, can_write: ready && this.canWrite(role, locked) };
  }

  async save(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    body: JournalBody,
  ) {
    const role = await this.role(auth, familyId);
    const { event, journal } = await this.load(familyId, eventId);
    const locked = event.is_locked_history || Boolean(journal?.is_sealed);
    if (!this.canWrite(role, locked))
      fail(
        locked
          ? 'Sổ đã niêm phong, chỉ Trưởng tộc được sửa.'
          : 'Bạn không có quyền ghi đúc kết.',
        locked ? 'JOURNAL_SEALED' : 'INSUFFICIENT_ROLE',
        HttpStatus.FORBIDDEN,
      );
    if (!journal && !['preparing', 'completed'].includes(event.status))
      fail(
        'Chỉ ghi đúc kết khi giỗ đang chuẩn bị hoặc đã hoàn tất.',
        'EVENT_NOT_READY',
        HttpStatus.CONFLICT,
      );

    const text = (value: unknown) => {
      if (value === undefined || value === null) return '';
      if (typeof value !== 'string' || value.trim().length > 3000)
        fail('Mỗi mục tối đa 3000 ký tự.', 'INVALID_FIELD');
      return (value as string).trim();
    };
    const summary = text(body.summary);
    if (!summary) fail('Vui lòng nhập phần tóm tắt.', 'INVALID_FIELD');
    const trays = body.recommended_trays_next_year ?? null;
    if (
      trays !== null &&
      (!Number.isInteger(trays) || Number(trays) < 0 || Number(trays) > 1000)
    )
      fail('Số mâm không hợp lệ.', 'INVALID_FIELD');
    if (body.is_sealed !== undefined && typeof body.is_sealed !== 'boolean')
      fail('Trạng thái niêm phong không hợp lệ.', 'INVALID_FIELD');
    const nextSealed =
      body.is_sealed === undefined
        ? Boolean(journal?.is_sealed)
        : body.is_sealed;

    await this.db.query(
      `INSERT INTO public.memorial_journals
         (event_id, family_id, author_id, summary, lessons_learned,
          leftover_notes, recommended_trays_next_year, is_sealed)
       VALUES ($1, $2, $3, $4, $5, $6, $7, $8)
       ON CONFLICT (event_id) DO UPDATE SET
         summary = EXCLUDED.summary,
         lessons_learned = EXCLUDED.lessons_learned,
         leftover_notes = EXCLUDED.leftover_notes,
         recommended_trays_next_year = EXCLUDED.recommended_trays_next_year,
         is_sealed = EXCLUDED.is_sealed,
         updated_at = now()`,
      [
        eventId,
        familyId,
        auth.user.id,
        summary,
        text(body.lessons_learned),
        text(body.leftover_notes),
        trays,
        nextSealed,
      ],
    );
    return this.get(auth, familyId, eventId);
  }

  async suggestion(
    auth: V2AuthContext,
    familyId: string,
    query: { member_ids?: string; source_event_id?: string },
  ) {
    await this.role(auth, familyId);
    const members = query.member_ids
      ? query.member_ids
          .split(',')
          .map((m) => m.trim())
          .filter(Boolean)
      : [];
    const sourceEventId = query.source_event_id?.trim() || null;
    members.forEach((m) => this.id(m));
    if (sourceEventId) this.id(sourceEventId);
    if (members.length === 0 && !sourceEventId) return { suggestion: null };
    const suggestion = (
      await this.db.query(
        `SELECT ${COLUMNS}, e.title, e.solar_year::int
         FROM public.memorial_journals j
         JOIN public.memorial_events e
           ON e.id = j.event_id AND e.family_id = j.family_id
         WHERE j.family_id = $1
           AND (e.id = $2::uuid OR EXISTS (
             SELECT 1 FROM public.memorial_event_subjects s
             WHERE s.event_id = e.id AND s.family_id = j.family_id AND s.member_id = ANY($3::uuid[])))
         ORDER BY COALESCE(e.id = $2::uuid, false) DESC, e.main_solar_date DESC
         LIMIT 1`,
        [familyId, sourceEventId, members],
      )
    ).rows[0];
    return { suggestion: suggestion ?? null };
  }
}
