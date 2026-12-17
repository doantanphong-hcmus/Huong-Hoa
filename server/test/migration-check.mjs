// npm run test:migrations (fresh) or npm run test:migrations:upgrade (previous S2-03).
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite();
await db.exec(`
  create role anon; create role authenticated;
  create schema auth; create schema storage;
  create table auth.users(id uuid primary key);
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create table storage.buckets(id text primary key, name text, public boolean);
  create table storage.objects(id uuid, bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
  grant usage on schema public, auth to authenticated;
  grant execute on function auth.uid() to authenticated;
`);
for (const file of ['202611280001_mvp_family.sql', '202612010001_s2_04_deceased_profiles.sql', '202612030001_s2_05_family_rules.sql', '202612070001_s2_03_memorial_calendar.sql']) {
  const source = file === '202612070001_s2_03_memorial_calendar.sql' && process.argv.includes('--upgrade') ? new URL('./fixtures/s2-03-before-review.sql',import.meta.url) : new URL(`../../supabase/migrations/${file}`,import.meta.url);
  await db.exec(await readFile(source, 'utf8'));
  console.log(`PASS migration ${file}`);
}
const reviewedMigration = await readFile(new URL('../../supabase/migrations/202612080004_s2_03_review_validation.sql',import.meta.url),'utf8');
await db.exec(reviewedMigration);
const user = '00000000-0000-4000-8000-000000000001';
await db.exec(`insert into auth.users values ('${user}'); set role authenticated; set request.jwt.claim.sub='${user}'; select public.seed_mvp_family();`);
const save = `select public.save_family_member(null,'Test','Member',2::smallint,1950::smallint,2022::smallint,null,null,null,null,30::smallint,6::smallint,'09:30'::time,array['Tea'],null,null,'Bio','Grave',null,2022::smallint,false,'both','16:15'::time) as id`;
const id = (await db.query(save)).rows[0].id;
const profile = (await db.query('select * from public.deceased_profiles where member_id=$1', [id])).rows[0];
assert.equal(profile.leap_policy, 'both');
assert.equal(profile.death_lunar_year, 2022);
assert.equal(profile.eve_worship_time, '16:15:00');
assert.equal(profile.default_worship_time, '09:30:00');
assert.equal(profile.biography, 'Bio');
console.log('PASS RPC saves new configuration and existing profile together');
await assert.rejects(db.query(save.replace("'both'", "'invalid'")), /check constraint/);
await assert.rejects(db.query(`update public.deceased_profiles set leap_policy='regular' where member_id=$1`, [id]), /permission denied/);
await db.exec(`set request.jwt.claim.sub='00000000-0000-4000-8000-000000000002'`);
assert.equal((await db.query('select * from public.deceased_profiles')).rows.length, 0);
await db.exec('reset role; set role anon');
await assert.rejects(db.query(save), /permission denied/);
console.log('PASS invalid policy rejected, direct updates denied, owner isolation and anonymous RPC denied');
await db.exec(`reset role; alter table auth.users add column email text; update auth.users set email='s2-03-test@example.com' where id='${user}';`);
await db.exec(`insert into public.family_members (id,owner_id,name,generation,death_year) values ('00000000-0000-4000-8000-000000000003','${user}','Nguyễn Văn C',2,2024);`);
const beforeMembers = (await db.query('select * from public.family_members order by id')).rows;
const seed = await readFile(new URL('../../supabase/seeds/s2_03_complete_existing.sql', import.meta.url), 'utf8');
await db.exec(seed);
const once = (await db.query('select * from public.deceased_profiles order by member_id')).rows;
await db.exec(seed);
const afterMembers = (await db.query('select * from public.family_members order by id')).rows;
const afterProfiles = (await db.query('select * from public.deceased_profiles order by member_id')).rows;
assert.deepEqual(afterMembers, beforeMembers);
assert.deepEqual(afterProfiles, once);
for (const [name, day, month, year] of [['Đoàn Văn An',30,6,1996],['Nguyễn Thị Sen',26,9,2004],['Đoàn Văn Hải',10,11,2019],['Nguyễn Văn C',10,11,2024]]) {
  const member = afterMembers.find((row) => row.name === name);
  const p = afterProfiles.find((row) => row.member_id === member.id);
  assert.deepEqual([p.lunar_day,p.lunar_month,p.death_lunar_year], [day,month,year]);
}
const saved = afterProfiles.find((row) => row.member_id === id);
assert.equal(saved.leap_policy, 'both');
assert.equal(saved.eve_worship_time, '16:15:00');
assert.equal(saved.biography, 'Bio');
assert.equal(saved.default_worship_time, '09:30:00');
// Re-running must preserve dates and settings subsequently edited by the user.
await db.exec(`update public.deceased_profiles set lunar_day=20,lunar_month=4,eve_worship_time='18:00',biography='Edited' where member_id='${id}';`);
const edited = (await db.query('select * from public.deceased_profiles order by member_id')).rows;
await db.exec(seed);
assert.deepEqual((await db.query('select * from public.deceased_profiles order by member_id')).rows, edited);
// Multiple families require an explicit target. An unrelated family's profile stays untouched.
await db.exec(`insert into auth.users(id,email) values ('00000000-0000-4000-8000-000000000002','other@example.com'); insert into public.family_members (id,owner_id,name,generation,death_year) values ('00000000-0000-4000-8000-000000000004','00000000-0000-4000-8000-000000000002','Other',1,2020);`);
await assert.rejects(db.exec(seed), /target_email/);
await db.exec('rollback');
await db.exec(seed.replace("target_email text := '';", "target_email text := 's2-03-test@example.com';"));
assert.equal((await db.query("select * from public.deceased_profiles where owner_id='00000000-0000-4000-8000-000000000002'")).rows.length, 0);
console.log('PASS completes existing An/Sen/Hai/C profiles, no new members, repeatable, edits and other owners preserved');
const living = [null,'Living','Member',2,1950,null,null,null,null,null,null,null,'09:30',[],null,null,'','',null,2022,false,'regular','17:00'];
const call = values => db.query(`select public.save_family_member(${values.map((_,i)=>'$'+(i+1)).join(',')}) as id`,values);
await db.exec(`set role authenticated; set request.jwt.claim.sub='${user}'`);
await assert.rejects(call(living),/Memorial date requires/);
await assert.rejects(db.query(save.replace("'09:30'", "'24:00'")),/Giờ cúng/);
await assert.rejects(db.query(save.replace("'16:15'", "'24:00'")),/Giờ cúng/);
const selfParent=[id,'Test','Member',2,1950,2022,null,id,null,null,30,6,'09:30',[],null,null,'Bio','Grave',null,2022,false,'both','16:15'];
await assert.rejects(call(selfParent),/chính mình/);
await assert.rejects(call([null,'Too young','Member',3,1955,null,null,id,null,null,null,null,'10:00',[],null,null,'','',null,null,false,'regular','17:00']),/12 năm/);
const legacy = [id,'Test','Member',2,1950,2022,null,null,null,null,30,6,'09:30',[],null,null,'Bio','Grave',null];
await call(legacy);
assert.equal((await db.query('select leap_policy from deceased_profiles where member_id=$1',[id])).rows[0].leap_policy,'both');
await db.exec('reset role');
const beforeRepeat = (await db.query('select * from deceased_profiles order by member_id')).rows;
const currentMigration = await readFile(new URL('../../supabase/migrations/202612070001_s2_03_memorial_calendar.sql',import.meta.url),'utf8');
await db.exec(currentMigration); await db.exec(reviewedMigration);
assert.deepEqual((await db.query('select * from deceased_profiles order by member_id')).rows,beforeRepeat);
console.log('PASS living-profile validation, both worship times, S2-05 rules, old caller data preservation and repeatable migrations');

// Simulate S2-02's authoritative helper without duplicating its implementation.
await db.exec(`create schema private;
create function private.hh_family_owner(require_admin boolean default false) returns uuid language plpgsql as $$
begin
  if require_admin and current_setting('request.test.role',true)<>'Admin' then raise exception 'Admin required' using errcode='42501'; end if;
  return current_setting('request.test.family')::uuid;
end;$$;`);
await db.exec(currentMigration); await db.exec(reviewedMigration);
await db.exec(`set role authenticated; set request.jwt.claim.sub='00000000-0000-4000-8000-000000000002'; set request.test.family='${user}'; set request.test.role='Member';`);
await assert.rejects(db.query(save),/Admin required/);
await db.exec("set request.test.role='Admin'");
const sharedId=(await db.query(save)).rows[0].id;
await db.exec('reset role');
assert.equal((await db.query('select owner_id from family_members where id=$1',[sharedId])).rows[0].owner_id,user);
console.log('PASS migration replays preserve S2-02 Member denial and shared-family Admin ownership');
await db.close();

// Full migration chain check including S3-07 and S3-08 (fresh + idempotent replay).
const fullDb = new PGlite();
await fullDb.exec(`
  create role anon; create role authenticated; create role service_role;
  create schema auth; create schema storage;
  create table auth.users(id uuid primary key, email text, raw_user_meta_data jsonb default '{}');
  create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid $$;
  create function auth.jwt() returns jsonb language sql stable as $$ select jsonb_build_object('session_id', nullif(current_setting('request.jwt.claim.session_id',true),'')) $$;
  create table storage.buckets(id text primary key, name text, public boolean);
  create table storage.objects(id uuid primary key default gen_random_uuid(), bucket_id text, name text);
  alter table storage.objects enable row level security;
  create function storage.foldername(text) returns text[] language sql immutable as $$ select string_to_array($1,'/') $$;
  grant usage on schema auth, public, storage to authenticated;
  grant usage on schema auth, public to service_role;
  grant execute on function auth.uid(), auth.jwt() to authenticated;
  grant select, insert, update, delete on storage.objects to authenticated;
`);
for (const file of [
  '202611280001_mvp_family.sql',
  '202612010001_s2_04_deceased_profiles.sql',
  '202612030001_s2_05_family_rules.sql',
  '202612070001_s2_03_memorial_calendar.sql',
  '202612080001_s2_02_family_permissions.sql',
  '202612080002_s2_02_portrait_scope.sql',
  '202612080003_s2_02_review_hardening.sql',
  '202612080004_s2_03_review_validation.sql',
  '202612120001_plan_multi_family.sql',
  '202612130001_s3_07_preparations.sql',
  '202612130002_s3_08_memories.sql',
  '202612140001_payment_transactions.sql',
]) {
  await fullDb.exec(await readFile(new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8'));
}
// Replay S3-07, S3-08 and S3-01 to verify idempotency.
await fullDb.exec(await readFile(new URL('../../supabase/migrations/202612130001_s3_07_preparations.sql', import.meta.url), 'utf8'));
await fullDb.exec(await readFile(new URL('../../supabase/migrations/202612130002_s3_08_memories.sql', import.meta.url), 'utf8'));
await fullDb.exec(await readFile(new URL('../../supabase/migrations/202612140001_payment_transactions.sql', import.meta.url), 'utf8'));
const buckets = (await fullDb.query("select id, public from storage.buckets where id='memories'")).rows;
assert.deepEqual(buckets, [{ id: 'memories', public: false }]);
const tables = (await fullDb.query("select tablename from pg_tables where schemaname='public' and tablename in ('memorial_tasks','memorial_households','family_memories','family_memory_likes','payment_transactions') order by tablename")).rows.map(r => r.tablename);
assert.deepEqual(tables, ['family_memories', 'family_memory_likes', 'memorial_households', 'memorial_tasks', 'payment_transactions']);

// Check payment_transactions constraints reject invalid seat_count, amount_vnd, provider, status.
const txInsertBase = "insert into public.payment_transactions(idempotency_key, provider, plan_id, seat_count, amount_vnd, buyer_email, buyer_full_name, family_name, status, expires_at)";
await assert.rejects(fullDb.query(`${txInsertBase} values ('k-seat', 'mock', 'payg', 0, 3500, 'a@b.vn', 'Buyer', 'Họ A', 'pending', now() + interval '15 minutes')`), /check constraint/);
await assert.rejects(fullDb.query(`${txInsertBase} values ('k-amt', 'mock', 'small', 1, 0, 'a@b.vn', 'Buyer', 'Họ A', 'pending', now() + interval '15 minutes')`), /check constraint/);
await assert.rejects(fullDb.query(`${txInsertBase} values ('k-prov', 'unknown', 'small', 1, 99000, 'a@b.vn', 'Buyer', 'Họ A', 'pending', now() + interval '15 minutes')`), /check constraint/);
await assert.rejects(fullDb.query(`${txInsertBase} values ('k-stat', 'mock', 'small', 1, 99000, 'a@b.vn', 'Buyer', 'Họ A', 'bogus', now() + interval '15 minutes')`), /check constraint/);
console.log('PASS full migration chain including S3-07, S3-08 and S3-01 (fresh + idempotent replay)');
await fullDb.close();
