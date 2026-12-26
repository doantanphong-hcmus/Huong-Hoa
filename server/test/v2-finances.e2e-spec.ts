import { Test } from '@nestjs/testing';
import type { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { randomUUID } from 'node:crypto';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { AppModule } from '../src/app.module.js';
import { LocalDbService } from '../src/local-db/local-db.service.js';

const FAMILY = '00000000-0000-4000-8000-000000000201';
const OWNER = '00000000-0000-4000-8000-000000000101';
const IMAGE =
  'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a8ioAAAAASUVORK5CYII=';

describe('S4-01 financial ledger (real Local DB + HTTP)', () => {
  let app: INestApplication, db: LocalDbService, base: string;
  const tokens: Record<string, string> = {};
  let contributionId: string, expenseId: string, receiptId: string;
  const oldDb = process.env.LOCAL_DB_DIR,
    oldThrottle = process.env.THROTTLE_DISABLED;
  const input = (extra: Record<string, unknown> = {}) => ({
    entry_type: 'contribution',
    title: 'Bác Hai hùn giỗ',
    actor_name: 'Bác Hai',
    amount_vnd: '1000000',
    payment_method: 'cash',
    occurred_at: '2026-01-10',
    note: '',
    request_id: randomUUID(),
    ...extra,
  });
  const get = (path = '', role = 'owner') =>
    request(app.getHttpServer())
      .get(base + path)
      .set('Authorization', `Bearer ${tokens[role]}`);
  const post = (path: string, body: object, role = 'owner') =>
    request(app.getHttpServer())
      .post(base + path)
      .set('Authorization', `Bearer ${tokens[role]}`)
      .send(body);
  const patch = (id: string, body: object, role = 'owner') =>
    request(app.getHttpServer())
      .patch(`${base}/${id}`)
      .set('Authorization', `Bearer ${tokens[role]}`)
      .send(body);

  beforeAll(async () => {
    process.env.LOCAL_DB_DIR = 'memory';
    process.env.THROTTLE_DISABLED = 'true';
    const module = await Test.createTestingModule({
      imports: [AppModule],
    }).compile();
    app = module.createNestApplication();
    app.useLogger(false);
    app.useBodyParser('json', { limit: '10mb' });
    await app.init();
    db = module.get(LocalDbService);
    for (const [role, email] of Object.entries({
      owner: 'truongho',
      admin: 'phoban',
      treasurer: 'thuquy',
      editor: 'bientap',
      member: 'conchau',
    })) {
      const login = await request(app.getHttpServer())
        .post('/api/v2/auth/login')
        .send({ email: `${email}@huonghoa.local`, password: 'HuongHoa@2026' })
        .expect(201);
      tokens[role] = login.body.session.access_token;
    }
    const event = (
      await db.query<{ id: string }>(
        'SELECT id FROM public.memorial_events WHERE family_id=$1 ORDER BY id LIMIT 1',
        [FAMILY],
      )
    ).rows[0];
    base = `/api/v2/families/${FAMILY}/events/${event.id}/finances`;
  });
  afterAll(async () => {
    await app?.close();
    if (oldDb === undefined) delete process.env.LOCAL_DB_DIR;
    else process.env.LOCAL_DB_DIR = oldDb;
    if (oldThrottle === undefined) delete process.env.THROTTLE_DISABLED;
    else process.env.THROTTLE_DISABLED = oldThrottle;
  });

  it('enforces authentication, all five roles and finance entitlement independently of event editing', async () => {
    await request(app.getHttpServer()).get(base).expect(401);
    for (const role of ['member', 'editor']) {
      expect((await get('', role).expect(200)).body.can_write).toBe(false);
      await post('', input(), role).expect(403);
    }
    for (const role of ['owner', 'admin', 'treasurer'])
      expect((await get('', role).expect(200)).body.can_write).toBe(true);
    await db.query(
      "UPDATE public.family_subscriptions SET plan_code='FREE' WHERE family_id=$1",
      [FAMILY],
    );
    expect((await get().expect(403)).body.code).toBe('FEATURE_REQUIRED');
    await post('', input(), 'treasurer').expect(403);
    await db.query(
      "UPDATE public.family_subscriptions SET plan_code='FAMILY_PRO' WHERE family_id=$1",
      [FAMILY],
    );
  });

  it('calculates actual cash totals, separates in-kind contributions and keeps totals unchanged by filters', async () => {
    contributionId = (await post('', input()).expect(201)).body.entry.id;
    await post(
      '',
      input({ amount_vnd: '800000', actor_name: 'Nhà cô Ba' }),
      'treasurer',
    ).expect(201);
    await post(
      '',
      input({
        entry_type: 'expense',
        title: 'Mua thực phẩm',
        amount_vnd: '1000000',
      }),
      'admin',
    ).expect(201);
    const expense = await post(
      '',
      input({
        entry_type: 'expense',
        title: 'Mua hoa',
        amount_vnd: '250000',
        receipt: { name: 'hoa.png', data_url: IMAGE },
      }),
    ).expect(201);
    expenseId = expense.body.entry.id;
    receiptId = expense.body.entry.receipt_path;
    await post(
      '',
      input({
        title: 'Gạo cô Tư mang đến',
        payment_method: 'in_kind',
        amount_vnd: null,
        in_kind_description: '5 kg gạo',
      }),
    ).expect(201);
    const list = (await get().expect(200)).body;
    expect(list.summary).toMatchObject({
      total_contribution: '1800000',
      total_expense: '1250000',
      balance: '550000',
      in_kind_count: 1,
    });
    expect(list.total).toBe(5);
    const filtered = (await get('?type=expense&q=Mua hoa').expect(200)).body;
    expect(filtered.total).toBe(1);
    expect(filtered.summary).toEqual(list.summary);
    const image = await get(
      `/${expenseId}/receipts/${receiptId}`,
      'member',
    ).expect(200);
    expect(image.body.data_url).toBe(IMAGE);
    const detail = (await get(`/${expenseId}`, 'member').expect(200)).body;
    expect(detail.history).toHaveLength(1);
    expect(detail.history[0].after_data.recorded_by_name).toBeTruthy();
    // FAMILY_PRO has finance=true and audit_logs=false, but transaction history remains visible.
    expect(detail.history[0].action).toBe('finance_created');
  });

  it('replays identical requests safely, rejects mismatched keys and concurrent stale edits', async () => {
    const body = input({ amount_vnd: '100', title: 'Thử chống ghi trùng' });
    const pair = await Promise.all([post('', body), post('', body)]);
    expect(pair.map((r) => r.status)).toEqual([201, 201]);
    expect(pair[0].body.entry.id).toBe(pair[1].body.entry.id);
    expect(
      (await get(`/${pair[0].body.entry.id}`).expect(200)).body.history,
    ).toHaveLength(1);
    await post('', { ...body, amount_vnd: '200' }).expect(409);
    const edits = await Promise.all([
      patch(pair[0].body.entry.id, {
        ...body,
        version: 1,
        amount_vnd: '200',
        reason: 'Bổ sung tiền',
      }),
      patch(pair[0].body.entry.id, {
        ...body,
        version: 1,
        amount_vnd: '300',
        reason: 'Sửa lại tiền',
      }),
    ]);
    expect(edits.map((r) => r.status).sort((a, b) => a - b)).toEqual([
      200, 409,
    ]);
    await post(`/${pair[0].body.entry.id}/void`, {
      version: 2,
      reason: 'Dọn khoản thử',
    }).expect(201);
  });

  it('preserves old receipts and records before/after values; cancellation never deletes history', async () => {
    const body = input({
      entry_type: 'expense',
      title: 'Mua hoa',
      amount_vnd: '260000',
      version: 1,
      reason: 'Bổ sung hoa huệ',
      receipt: { name: 'hoa-moi.png', data_url: IMAGE },
    });
    const updated = (await patch(expenseId, body).expect(200)).body.entry;
    expect(updated.version).toBe(2);
    expect(updated.receipt_path).not.toBe(receiptId);
    await get(`/${expenseId}/receipts/${receiptId}`, 'member').expect(200);
    const history = (await get(`/${expenseId}`).expect(200)).body.history;
    expect(history[1].before_data.amount_vnd).toBe('250000');
    expect(history[1].after_data.amount_vnd).toBe('260000');
    expect(history[1].after_data.change_reason).toBe('Bổ sung hoa huệ');
    await post(`/${expenseId}/void`, {
      version: 1,
      reason: 'Đã ghi trùng',
    }).expect(409);
    await post(
      `/${expenseId}/void`,
      { version: 2, reason: 'Đã ghi trùng' },
      'member',
    ).expect(403);
    await post(
      `/${expenseId}/void`,
      { version: 2, reason: 'Đã ghi trùng' },
      'treasurer',
    ).expect(201);
    await post(
      `/${expenseId}/void`,
      { version: 2, reason: 'Đã ghi trùng' },
      'treasurer',
    ).expect(201);
    expect((await get().expect(200)).body.summary.balance).toBe('800000');
    expect(
      (await get('?status=voided').expect(200)).body.entries.map(
        (e: { id: string }) => e.id,
      ),
    ).toContain(expenseId);
    expect(
      (await get(`/${expenseId}`, 'member').expect(200)).body.history,
    ).toHaveLength(3);
    await patch(expenseId, { ...body, version: 3 }).expect(409);
    await get(`/${contributionId}/receipts/${receiptId}`).expect(404);
    const deletion = await request(app.getHttpServer())
      .delete(base.replace('/finances', ''))
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(409);
    expect(deletion.body.code).toBe('EVENT_HAS_FINANCES');
  });

  it('rejects invalid money, future/invalid dates, forged receipt content and missing reasons', async () => {
    for (const amount_vnd of [
      '-1',
      '0',
      '1.2',
      '1e6',
      '9007199254740992',
      1000,
    ])
      await post('', input({ amount_vnd })).expect(400);
    for (const occurred_at of ['2026-02-30', '2099-01-01', 'not-a-date'])
      await post('', input({ occurred_at })).expect(400);
    await post(
      '',
      input({ payment_method: 'in_kind', amount_vnd: null }),
    ).expect(400);
    await post(
      '',
      input({
        entry_type: 'expense',
        payment_method: 'in_kind',
        in_kind_description: 'Gạo',
      }),
    ).expect(400);
    await post(
      '',
      input({
        receipt: { name: 'x.png', data_url: 'data:image/png;base64,aGVsbG8=' },
      }),
    ).expect(400);
    await post(
      '',
      input({
        receipt: {
          name: 'x.svg',
          data_url: 'data:image/svg+xml;base64,aGVsbG8=',
        },
      }),
    ).expect(400);
    await post(
      '',
      input({
        receipt: { name: 'too-big.png', data_url: 'a'.repeat(6990601) },
      }),
    ).expect(400);
    await patch(contributionId, input({ version: 1 })).expect(400);
    await post(`/${contributionId}/void`, { version: 1, reason: 'x' }).expect(
      400,
    );
  });

  it('keeps ledger/receipt/history isolated across events, families and locked memberships', async () => {
    const otherFamily = randomUUID();
    await db.query(
      `INSERT INTO public.families (id,slug,name,lineage_name,owner_user_id) VALUES ($1,$2,'Gia đình khác','Đoàn',$3)`,
      [otherFamily, otherFamily, OWNER],
    );
    const foreignBase = base.replace(FAMILY, otherFamily);
    await request(app.getHttpServer())
      .get(`${foreignBase}/${expenseId}`)
      .set('Authorization', `Bearer ${tokens.member}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(`${foreignBase}/${expenseId}/receipts/${receiptId}`)
      .set('Authorization', `Bearer ${tokens.member}`)
      .expect(403);
    await request(app.getHttpServer())
      .get(
        base.replace(/events\/[^/]+/, `events/${randomUUID()}`) +
          `/${expenseId}`,
      )
      .set('Authorization', `Bearer ${tokens.owner}`)
      .expect(404);
    await db.query(
      "UPDATE public.family_memberships SET status='locked' WHERE family_id=$1 AND user_id='00000000-0000-4000-8000-000000000102'",
      [FAMILY],
    );
    await get('', 'member').expect(403);
    await get(`/${expenseId}/receipts/${receiptId}`, 'member').expect(403);
  });

  it('rolls back the entry and receipt if history persistence fails', async () => {
    await db.query(`CREATE FUNCTION private.finance_test_audit_fail() RETURNS trigger LANGUAGE plpgsql AS $$
      BEGIN IF NEW.target_type='memorial_finances' AND NEW.after_data->>'title'='Reject audit' THEN RAISE EXCEPTION 'audit unavailable'; END IF; RETURN NEW; END $$`);
    await db.query(
      'CREATE TRIGGER finance_test_audit_fail BEFORE INSERT ON public.audit_logs FOR EACH ROW EXECUTE FUNCTION private.finance_test_audit_fail()',
    );
    const before = (
      await db.query<{ count: number }>(
        'SELECT count(*)::int AS count FROM public.finance_receipts',
      )
    ).rows[0].count;
    await post(
      '',
      input({
        title: 'Reject audit',
        receipt: { name: 'hoa.png', data_url: IMAGE },
      }),
    ).expect(500);
    expect(
      (
        await db.query(
          "SELECT id FROM public.memorial_finances WHERE title='Reject audit'",
        )
      ).rows,
    ).toHaveLength(0);
    expect(
      (
        await db.query<{ count: number }>(
          'SELECT count(*)::int AS count FROM public.finance_receipts',
        )
      ).rows[0].count,
    ).toBe(before);
    await db.query('DROP TRIGGER finance_test_audit_fail ON public.audit_logs');
    await db.query('DROP FUNCTION private.finance_test_audit_fail()');
  });
});
