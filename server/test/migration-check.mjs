// Temporary PGlite installation: npm install --prefix .tmp/db --no-save @electric-sql/pglite
import { PGlite } from '../../.tmp/db/node_modules/@electric-sql/pglite/dist/index.js';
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
  await db.exec(await readFile(new URL(`../../supabase/migrations/${file}`, import.meta.url), 'utf8'));
  console.log(`PASS migration ${file}`);
}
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
await db.close();
