import { HttpStatus, Injectable } from '@nestjs/common';
import { createHash, randomUUID } from 'node:crypto';
import {
  LocalDbService,
  type QueryResultRow,
} from '../../local-db/local-db.service.js';
import type { V2AuthContext } from '../auth/v2-auth.dto.js';
import { throwV2Error } from '../common/v2-errors.js';

type Tx = Parameters<Parameters<LocalDbService['transaction']>[0]>[0];
type Entry = QueryResultRow & {
  id: string;
  family_id: string;
  event_id: string;
  entry_type: string;
  title: string;
  amount_vnd: string | null;
  actor_name: string;
  payment_method: string;
  in_kind_description: string | null;
  note: string;
  occurred_at: string;
  receipt_path: string | null;
  recorded_by_name: string;
  version: number;
  voided_at: string | null;
  void_reason: string | null;
};
export interface FinanceBody {
  entry_type?: unknown;
  title?: unknown;
  amount_vnd?: unknown;
  actor_name?: unknown;
  payment_method?: unknown;
  in_kind_description?: unknown;
  note?: unknown;
  occurred_at?: unknown;
  request_id?: unknown;
  version?: unknown;
  reason?: unknown;
  receipt?: unknown;
}
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const COLUMNS =
  'f.*, f.amount_vnd::text AS amount_vnd, f.occurred_at::text AS occurred_at';
const fail = (
  message: string,
  code: string,
  field?: string,
  status = HttpStatus.BAD_REQUEST,
): never =>
  throwV2Error(status, message, { code, ...(field ? { field } : {}) });

@Injectable()
export class V2FinancesService {
  constructor(private readonly db: LocalDbService) {}

  private id(value: string) {
    if (!UUID.test(value ?? '')) fail('Mã dữ liệu không hợp lệ.', 'INVALID_ID');
  }

  private text(
    value: unknown,
    field: string,
    max: number,
    required = true,
  ): string {
    if (!required && (value === undefined || value === null)) return '';
    if (
      typeof value !== 'string' ||
      value.trim().length > max ||
      (required && !value.trim())
    )
      fail('Vui lòng kiểm tra thông tin đã nhập.', 'INVALID_FIELD', field);
    return (value as string).trim();
  }

  private async access(
    tx: Tx,
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    write = false,
  ) {
    this.id(familyId);
    this.id(eventId);
    const row = (
      await tx.query<{ role: string; features: Record<string, boolean> }>(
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
        undefined,
        HttpStatus.FORBIDDEN,
      );
    if (!row.features?.finance)
      fail(
        'Gói hiện tại chưa có Sổ thu chi.',
        'FEATURE_REQUIRED',
        undefined,
        HttpStatus.FORBIDDEN,
      );
    const canWrite = ['owner', 'admin', 'treasurer'].includes(row.role);
    if (write && !canWrite)
      fail(
        'Chỉ Trưởng tộc, Phó ban và Thủ quỹ được ghi sổ.',
        'INSUFFICIENT_ROLE',
        undefined,
        HttpStatus.FORBIDDEN,
      );
    const event = (
      await tx.query(
        'SELECT id FROM public.memorial_events WHERE id = $1 AND family_id = $2 FOR KEY SHARE',
        [eventId, familyId],
      )
    ).rows[0];
    if (!event)
      fail(
        'Không tìm thấy dịp giỗ.',
        'EVENT_NOT_FOUND',
        undefined,
        HttpStatus.NOT_FOUND,
      );
    return canWrite;
  }

  private normalize(body: FinanceBody) {
    const type = body.entry_type;
    const method = body.payment_method;
    if (!['contribution', 'expense'].includes(String(type)))
      fail('Chọn loại giao dịch.', 'INVALID_FIELD', 'entry_type');
    if (!['cash', 'bank_transfer', 'in_kind'].includes(String(method)))
      fail('Chọn hình thức hợp lệ.', 'INVALID_FIELD', 'payment_method');
    const inKind = method === 'in_kind';
    if (inKind && type !== 'contribution')
      fail(
        'Hiện vật chỉ dùng cho đóng góp.',
        'INVALID_FIELD',
        'payment_method',
      );
    let amount: string | null = null;
    if (!inKind) {
      if (
        typeof body.amount_vnd !== 'string' ||
        !/^[1-9]\d{0,15}$/.test(body.amount_vnd) ||
        BigInt(body.amount_vnd) > 9007199254740991n
      )
        fail(
          'Nhập số tiền nguyên dương, tối đa 9.007.199.254.740.991 đ.',
          'INVALID_FIELD',
          'amount_vnd',
        );
      amount = body.amount_vnd as string;
    }
    const date = this.text(body.occurred_at, 'occurred_at', 10);
    const today = new Date(Date.now() + 7 * 3600000).toISOString().slice(0, 10);
    const parsed = new Date(`${date}T00:00:00Z`);
    if (
      !/^\d{4}-\d{2}-\d{2}$/.test(date) ||
      !Number.isFinite(parsed.getTime()) ||
      parsed.toISOString().slice(0, 10) !== date ||
      date > today
    )
      fail(
        'Ngày nhận/chi phải tồn tại và không ở tương lai.',
        'INVALID_FIELD',
        'occurred_at',
      );
    return {
      entry_type: type as string,
      payment_method: method as string,
      title: this.text(body.title, 'title', 160),
      actor_name: this.text(body.actor_name, 'actor_name', 120),
      amount_vnd: amount,
      occurred_at: date,
      note: this.text(body.note, 'note', 2000, false),
      in_kind_description: inKind
        ? this.text(body.in_kind_description, 'in_kind_description', 500)
        : null,
    };
  }

  private receipt(
    value: unknown,
  ): { name: string; data_url: string } | null | undefined {
    if (value === undefined || value === null) return value;
    if (typeof value !== 'object' || Array.isArray(value))
      fail('Ảnh chứng từ không hợp lệ.', 'INVALID_RECEIPT', 'receipt');
    const raw = value as Record<string, unknown>;
    const name = this.text(raw.name, 'receipt', 200);
    if (typeof raw.data_url !== 'string' || raw.data_url.length > 6990600)
      fail('Ảnh chứng từ tối đa 5MB.', 'INVALID_RECEIPT', 'receipt');
    const match = (raw.data_url as string).match(
      /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/,
    );
    if (!match)
      fail('Chỉ hỗ trợ ảnh JPG, PNG hoặc WEBP.', 'INVALID_RECEIPT', 'receipt');
    const bytes = Buffer.from(match![2], 'base64');
    const valid =
      match![1] === 'image/jpeg'
        ? bytes.subarray(0, 3).equals(Buffer.from([255, 216, 255]))
        : match![1] === 'image/png'
          ? bytes
              .subarray(0, 8)
              .equals(Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]))
          : bytes.toString('ascii', 0, 4) === 'RIFF' &&
            bytes.toString('ascii', 8, 12) === 'WEBP';
    if (
      !valid ||
      bytes.length > 5 * 1024 * 1024 ||
      bytes.toString('base64') !== match![2]
    )
      fail(
        'Nội dung ảnh không hợp lệ hoặc vượt quá 5MB.',
        'INVALID_RECEIPT',
        'receipt',
      );
    return { name, data_url: raw.data_url as string };
  }

  private async entry(
    tx: Tx,
    familyId: string,
    eventId: string,
    id: string,
    lock = false,
  ) {
    this.id(id);
    const row = (
      await tx.query<Entry>(
        `SELECT ${COLUMNS} FROM public.memorial_finances f
      WHERE f.id = $1 AND f.family_id = $2 AND f.event_id = $3 ${lock ? 'FOR UPDATE' : ''}`,
        [id, familyId, eventId],
      )
    ).rows[0];
    if (!row)
      fail(
        'Không tìm thấy giao dịch.',
        'FINANCE_NOT_FOUND',
        undefined,
        HttpStatus.NOT_FOUND,
      );
    return row;
  }

  private async attach(
    tx: Tx,
    row: Entry,
    receipt: ReturnType<V2FinancesService['receipt']>,
  ) {
    if (receipt === undefined) return;
    const receiptId = receipt ? randomUUID() : null;
    if (receipt)
      await tx.query(
        `INSERT INTO public.finance_receipts (id, finance_id, family_id, name, data_url)
      VALUES ($1, $2, $3, $4, $5)`,
        [receiptId, row.id, row.family_id, receipt.name, receipt.data_url],
      );
    await tx.query(
      'UPDATE public.memorial_finances SET receipt_path = $1 WHERE id = $2',
      [receiptId, row.id],
    );
  }

  private async audit(
    tx: Tx,
    auth: V2AuthContext,
    action: string,
    before: Entry | null,
    after: Entry,
    reason: string,
  ) {
    await tx.query(
      `INSERT INTO public.audit_logs (family_id, actor_user_id, action, target_type, target_id, before_data, after_data)
      VALUES ($1, $2, $3, 'memorial_finances', $4, $5, $6)`,
      [
        after.family_id,
        auth.user.id,
        action,
        after.id,
        before ? JSON.stringify(before) : null,
        JSON.stringify({
          ...after,
          change_reason: reason,
          changed_by_name: auth.user.full_name,
        }),
      ],
    );
  }

  async list(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    query: { type?: string; q?: string; page?: string; status?: string },
  ) {
    const page = query.page === undefined ? 1 : Number(query.page);
    if (!Number.isSafeInteger(page) || page < 1 || page > 100000)
      fail('Trang không hợp lệ.', 'INVALID_PAGE');
    const type = query.type ?? 'all',
      status = query.status ?? 'active';
    if (
      !['all', 'contribution', 'expense'].includes(type) ||
      !['active', 'voided', 'all'].includes(status)
    )
      fail('Bộ lọc không hợp lệ.', 'INVALID_FILTER');
    const q = this.text(query.q, 'q', 160, false).toLocaleLowerCase('vi');
    return this.db.transaction(async (tx) => {
      const canWrite = await this.access(tx, auth, familyId, eventId);
      const summary = (
        await tx.query(
          `SELECT
        COALESCE(sum(amount_vnd) FILTER (WHERE entry_type='contribution' AND payment_method<>'in_kind' AND voided_at IS NULL),0)::text AS total_contribution,
        COALESCE(sum(amount_vnd) FILTER (WHERE entry_type='expense' AND payment_method<>'in_kind' AND voided_at IS NULL),0)::text AS total_expense,
        count(*) FILTER (WHERE entry_type='contribution' AND voided_at IS NULL)::int AS contribution_count,
        count(*) FILTER (WHERE entry_type='expense' AND voided_at IS NULL)::int AS expense_count,
        count(*) FILTER (WHERE payment_method='in_kind' AND voided_at IS NULL)::int AS in_kind_count,
        count(*) FILTER (WHERE voided_at IS NOT NULL)::int AS voided_count
        FROM public.memorial_finances WHERE family_id=$1 AND event_id=$2`,
          [familyId, eventId],
        )
      ).rows[0];
      const filter = `f.family_id=$1 AND f.event_id=$2 AND ($3='all' OR f.entry_type=$3)
        AND ($4='all' OR ($4='active' AND f.voided_at IS NULL) OR ($4='voided' AND f.voided_at IS NOT NULL))
        AND ($5='' OR position($5 in lower(f.title || ' ' || f.actor_name || ' ' || coalesce(f.note,'') || ' ' || f.recorded_by_name)) > 0)`;
      const params = [familyId, eventId, type, status, q];
      const total = (
        await tx.query<{ count: number }>(
          `SELECT count(*)::int AS count FROM public.memorial_finances f WHERE ${filter}`,
          params,
        )
      ).rows[0].count;
      const entries = (
        await tx.query<Entry>(
          `SELECT ${COLUMNS} FROM public.memorial_finances f WHERE ${filter}
        ORDER BY f.occurred_at DESC, f.created_at DESC, f.id DESC LIMIT 20 OFFSET $6`,
          [...params, (page - 1) * 20],
        )
      ).rows;
      return {
        entries,
        total,
        page,
        limit: 20,
        can_write: canWrite,
        summary: {
          ...summary,
          balance: (
            BigInt(String(summary.total_contribution)) -
            BigInt(String(summary.total_expense))
          ).toString(),
        },
      };
    });
  }

  async detail(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    id: string,
  ) {
    return this.db.transaction(async (tx) => {
      const canWrite = await this.access(tx, auth, familyId, eventId);
      const entry = await this.entry(tx, familyId, eventId, id);
      const history = (
        await tx.query(
          `SELECT id, action, before_data, after_data, created_at FROM public.audit_logs
        WHERE family_id=$1 AND target_type='memorial_finances' AND target_id=$2 ORDER BY created_at, id`,
          [familyId, id],
        )
      ).rows;
      return { entry, history, can_write: canWrite };
    });
  }

  async save(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    body: FinanceBody,
    id?: string,
  ) {
    return this.db.transaction(async (tx) => {
      await this.access(tx, auth, familyId, eventId, true);
      const values = this.normalize(body);
      const receipt = this.receipt(body.receipt);
      let before: Entry | null = null;
      let reason = '';
      const savedId = id ?? randomUUID();
      if (id) {
        before = await this.entry(tx, familyId, eventId, id, true);
        if (before.voided_at)
          fail(
            'Giao dịch đã hủy, không thể sửa.',
            'FINANCE_VOIDED',
            undefined,
            HttpStatus.CONFLICT,
          );
        if (body.version !== before.version)
          fail(
            'Khoản này vừa được thay đổi. Mở lại chi tiết trước khi sửa.',
            'STALE_VERSION',
            undefined,
            HttpStatus.CONFLICT,
          );
        if (values.entry_type !== before.entry_type)
          fail(
            'Không thể đổi khoản thu thành khoản chi.',
            'INVALID_FIELD',
            'entry_type',
          );
        reason = this.text(body.reason, 'reason', 500);
        if (reason.length < 3)
          fail('Lý do cần ít nhất 3 ký tự.', 'INVALID_FIELD', 'reason');
        await tx.query(
          `UPDATE public.memorial_finances SET title=$1, amount_vnd=$2, actor_name=$3,
          payment_method=$4, in_kind_description=$5, note=$6, occurred_at=$7, version=version+1, updated_at=now() WHERE id=$8`,
          [
            values.title,
            values.amount_vnd,
            values.actor_name,
            values.payment_method,
            values.in_kind_description,
            values.note,
            values.occurred_at,
            id,
          ],
        );
      } else {
        const requestId = this.text(body.request_id, 'request_id', 36);
        this.id(requestId);
        const fingerprint = {
          ...values,
          receipt: receipt
            ? {
                name: receipt.name,
                digest: createHash('sha256')
                  .update(receipt.data_url)
                  .digest('hex'),
              }
            : null,
        };
        const inserted = (
          await tx.query<{ id: string }>(
            `INSERT INTO public.memorial_finances
          (id,family_id,event_id,entry_type,category,title,amount_vnd,actor_name,payment_method,in_kind_description,note,occurred_at,recorded_by,recorded_by_name,request_id,request_payload)
          VALUES ($1,$2,$3,$4,'other',$5,$6,$7,$8,$9,$10,$11,$12,$13,$14,$15)
          ON CONFLICT (family_id,event_id,request_id) WHERE request_id IS NOT NULL DO NOTHING RETURNING id`,
            [
              savedId,
              familyId,
              eventId,
              values.entry_type,
              values.title,
              values.amount_vnd,
              values.actor_name,
              values.payment_method,
              values.in_kind_description,
              values.note,
              values.occurred_at,
              auth.user.id,
              auth.user.full_name,
              requestId,
              JSON.stringify(fingerprint),
            ],
          )
        ).rows[0];
        if (!inserted) {
          const prior = (
            await tx.query<{ id: string; matches: boolean }>(
              `SELECT id, request_payload=$4::jsonb AS matches FROM public.memorial_finances
            WHERE family_id=$1 AND event_id=$2 AND request_id=$3`,
              [familyId, eventId, requestId, JSON.stringify(fingerprint)],
            )
          ).rows[0];
          if (!prior?.matches)
            fail(
              'Yêu cầu đã dùng cho nội dung khác. Mở form mới để ghi khoản khác.',
              'IDEMPOTENCY_CONFLICT',
              undefined,
              HttpStatus.CONFLICT,
            );
          return {
            entry: await this.entry(tx, familyId, eventId, prior.id),
            replayed: true,
          };
        }
      }
      await this.attach(
        tx,
        await this.entry(tx, familyId, eventId, savedId),
        receipt,
      );
      const after = await this.entry(tx, familyId, eventId, savedId);
      await this.audit(
        tx,
        auth,
        id ? 'finance_updated' : 'finance_created',
        before,
        after,
        reason,
      );
      return { entry: after, replayed: false };
    });
  }

  async void(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    id: string,
    body: FinanceBody,
  ) {
    return this.db.transaction(async (tx) => {
      await this.access(tx, auth, familyId, eventId, true);
      const before = await this.entry(tx, familyId, eventId, id, true);
      const reason = this.text(body.reason, 'reason', 500);
      if (reason.length < 3)
        fail('Lý do cần ít nhất 3 ký tự.', 'INVALID_FIELD', 'reason');
      if (before.voided_at) return { entry: before };
      if (body.version !== before.version)
        fail(
          'Khoản này vừa thay đổi. Mở lại chi tiết trước khi hủy.',
          'STALE_VERSION',
          undefined,
          HttpStatus.CONFLICT,
        );
      await tx.query(
        `UPDATE public.memorial_finances SET voided_at=now(),voided_by=$1,void_reason=$2,version=version+1,updated_at=now() WHERE id=$3`,
        [auth.user.id, reason, id],
      );
      const after = await this.entry(tx, familyId, eventId, id);
      await this.audit(tx, auth, 'finance_voided', before, after, reason);
      return { entry: after };
    });
  }

  async getReceipt(
    auth: V2AuthContext,
    familyId: string,
    eventId: string,
    id: string,
    receiptId: string,
  ) {
    this.id(receiptId);
    return this.db.transaction(async (tx) => {
      await this.access(tx, auth, familyId, eventId);
      await this.entry(tx, familyId, eventId, id);
      const receipt = (
        await tx.query(
          `SELECT name,data_url FROM public.finance_receipts
        WHERE id=$1 AND finance_id=$2 AND family_id=$3`,
          [receiptId, id, familyId],
        )
      ).rows[0];
      if (!receipt)
        fail(
          'Không tìm thấy chứng từ.',
          'RECEIPT_NOT_FOUND',
          undefined,
          HttpStatus.NOT_FOUND,
        );
      return receipt;
    });
  }
}
