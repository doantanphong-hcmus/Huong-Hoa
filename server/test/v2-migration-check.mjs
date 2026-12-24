import assert from 'node:assert/strict';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { PGlite } from '@electric-sql/pglite';

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(here, '../../supabase/migrations_v2');
const seedsDir = resolve(here, '../../supabase/seeds_v2');

const db = new PGlite();

// Minimal Supabase role & auth stub for standalone PGlite verification
await db.exec(`
  DO $$
  BEGIN
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon; END IF;
    IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated; END IF;
  END $$;
  CREATE SCHEMA IF NOT EXISTS auth;
  CREATE TABLE IF NOT EXISTS auth.users (id uuid PRIMARY KEY);
  CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
    SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid
  $$;
  GRANT USAGE ON SCHEMA public, auth TO authenticated;
  GRANT EXECUTE ON FUNCTION auth.uid() TO authenticated;
`);

const migrationFiles = readdirSync(migrationsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();

for (const file of migrationFiles) {
  await db.exec(readFileSync(resolve(migrationsDir, file), 'utf8'));
  console.log(`PASS v2 migration ${file}`);
}

// Re-run idempotently to ensure safe re-application
for (const file of migrationFiles) {
  await db.exec(readFileSync(resolve(migrationsDir, file), 'utf8'));
}
console.log('PASS v2 migrations idempotent replay');

const seedFiles = readdirSync(seedsDir)
  .filter((f) => f.endsWith('.sql'))
  .sort();
for (const file of seedFiles) {
  await db.exec(readFileSync(resolve(seedsDir, file), 'utf8'));
  console.log(`PASS v2 seed ${file}`);
}

// Re-run seeds idempotently
for (const file of seedFiles) {
  await db.exec(readFileSync(resolve(seedsDir, file), 'utf8'));
}
console.log('PASS v2 seeds idempotent replay');

// Check v_family_entitlements on seeded FAMILY_PRO demo family
const ent = (
  await db.query(
    `SELECT * FROM public.v_family_entitlements WHERE family_id = '00000000-0000-4000-8000-000000000201'`,
  )
).rows[0];
assert.equal(ent.plan_code, 'FAMILY_PRO');
assert.equal(ent.effective_seat_limit, 25);
assert.equal(ent.used_active_seats, 5);
assert.equal(ent.effective_profile_limit, 150);
assert.equal(ent.used_profiles, 14);

// Check QD-01: Future death_date blocked
await assert.rejects(
  db.query(`
    INSERT INTO public.family_members (family_id, full_name, gender, generation, death_date)
    VALUES ('00000000-0000-4000-8000-000000000201', 'Test Future', 'male', 5, '2099-01-01')
  `),
  /QD-01/,
);

// Check QD-02: Father must be male, age >= 12, auto-generation = parent + 1
await assert.rejects(
  db.query(`
    INSERT INTO public.family_members (family_id, full_name, gender, generation, father_id)
    VALUES ('00000000-0000-4000-8000-000000000201', 'Bad Father', 'male', 3, '00000000-0000-4000-8000-000000000302')
  `),
  /QD-02/,
);

const childRes = await db.query(`
  INSERT INTO public.family_members (family_id, full_name, gender, generation, birth_year, father_id)
  VALUES ('00000000-0000-4000-8000-000000000201', 'Đoàn Gia Bảo', 'male', 1, 2022, '00000000-0000-4000-8000-000000000306')
  RETURNING generation
`);
assert.equal(childRes.rows[0].generation, 5); // Auto computed as father(4) + 1

// Check QD-04: Non-leap death cannot have leap_policy != 'regular'
await assert.rejects(
  db.query(`
    INSERT INTO public.deceased_profiles (member_id, family_id, death_lunar_day, death_lunar_month, death_lunar_is_leap, leap_month_policy)
    VALUES ('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000201', 10, 5, false, 'both')
  `),
  /deceased_profiles_leap_rule/,
);

// Check QD-08: Task due_date > main_solar_date blocked
const ev = (
  await db.query(`
    INSERT INTO public.memorial_events (family_id, lunar_year, solar_year, event_type, anniversary_kind, title, eve_solar_date, main_solar_date)
    VALUES ('00000000-0000-4000-8000-000000000201', 2026, 2026, 'individual', 'cat_ky', 'Giỗ Ông Cố Hai', '2026-08-11', '2026-08-12')
    RETURNING id
  `)
).rows[0];
await assert.rejects(
  db.query(`
    INSERT INTO public.memorial_tasks (event_id, family_id, title, due_date)
    VALUES ($1, '00000000-0000-4000-8000-000000000201', 'Late task', '2026-08-15')
  `, [ev.id]),
  /QD-08/,
);

// Check apply_paid_order idempotency & add-on seat stacking
const order = (
  await db.query(`
    INSERT INTO public.payment_orders (public_token, idempotency_key, family_id, buyer_user_id, order_type, target_plan_code, subtotal_vnd, total_vnd, provider, expires_at)
    VALUES ('tok-upgrade-1', 'idem-upgrade-1', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', 'upgrade', 'FAMILY_PRO', 149000, 149000, 'mock', now() + interval '30 minutes')
    RETURNING order_code
  `)
).rows[0];
const r1 = (await db.query(`SELECT public.apply_paid_order($1, 149000, 'tx-1') AS res`, [order.order_code])).rows[0].res;
const r2 = (await db.query(`SELECT public.apply_paid_order($1, 149000, 'tx-1') AS res`, [order.order_code])).rows[0].res;
assert.equal(r1.applied, true);
assert.equal(r2.already_paid, true);

const addonOrder = (
  await db.query(`
    INSERT INTO public.payment_orders (public_token, idempotency_key, family_id, buyer_user_id, order_type, addon_code, quantity, subtotal_vnd, total_vnd, provider, expires_at)
    VALUES ('tok-addon-1', 'idem-addon-1', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', 'addon_seat', 'SEAT_PACK_10', 1, 39000, 39000, 'mock', now() + interval '30 minutes')
    RETURNING order_code
  `)
).rows[0];
await db.query(`SELECT public.apply_paid_order($1, 39000, 'tx-2')`, [addonOrder.order_code]);
const upgradedEnt = (
  await db.query(
    `SELECT * FROM public.v_family_entitlements WHERE family_id = '00000000-0000-4000-8000-000000000201'`,
  )
).rows[0];
assert.equal(upgradedEnt.plan_code, 'FAMILY_PRO');
assert.equal(upgradedEnt.effective_seat_limit, 35); // 25 + 10

// Check S4-05 notification dedup constraints & user_profiles.email_reminders_enabled default
const prefRow = (
  await db.query(
    `SELECT email_reminders_enabled FROM public.user_profiles WHERE id = '00000000-0000-4000-8000-000000000101'`,
  )
).rows[0];
assert.equal(prefRow.email_reminders_enabled, true);

await db.query(
  `INSERT INTO public.notifications (user_id, family_id, event_id, reminder_stage, dedup_key, type, title, body)
   VALUES ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', $1, 7, 'memorial_reminder:u1:e1:7', 'memorial_reminder', 'Nhắc giỗ', 'Còn 7 ngày')`,
  [ev.id],
);
await assert.rejects(
  db.query(
    `INSERT INTO public.notifications (user_id, family_id, event_id, reminder_stage, dedup_key, type, title, body)
     VALUES ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', $1, 7, 'memorial_reminder:u1:e1:7', 'memorial_reminder', 'Nhắc giỗ', 'Còn 7 ngày')`,
    [ev.id],
  ),
);
await assert.rejects(
  db.query(
    `INSERT INTO public.notifications (user_id, family_id, event_id, reminder_stage, dedup_key, type, title, body)
     VALUES ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', $1, 7, 'memorial_reminder:u1:e1:7-alt', 'memorial_reminder', 'Nhắc giỗ', 'Trùng mốc')`,
    [ev.id],
  ),
);
await assert.rejects(
  db.query(
    `INSERT INTO public.notifications (user_id, family_id, event_id, reminder_stage, dedup_key, type, title, body)
     VALUES ('00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000201', $1, 5, 'memorial_reminder:u1:e1:5', 'memorial_reminder', 'Sai mốc', 'Không hợp lệ')`,
    [ev.id],
  ),
  /notifications_reminder_stage_chk/,
);

console.log('PASS all v2 schema, QD rules, billing RPC, and notification dedup assertions!');
