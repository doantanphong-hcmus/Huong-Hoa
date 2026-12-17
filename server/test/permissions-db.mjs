// npm run test:db, or npm run test:db:memorials for the S2-03 compatibility fixture.
import { PGlite } from '@electric-sql/pglite';
import { readFile } from 'node:fs/promises';
import assert from 'node:assert/strict';
const db = new PGlite();
const memorialPath = process.argv.slice(2).find(arg => !arg.startsWith('--'));
const A='00000000-0000-4000-8000-000000000001', B='00000000-0000-4000-8000-000000000002', C='00000000-0000-4000-8000-000000000003', O='00000000-0000-4000-8000-000000000004';
const S='00000000-0000-4000-8000-000000000010', S2='00000000-0000-4000-8000-000000000011';
await db.exec(`create role anon; create role authenticated; create role service_role; create schema auth; create schema storage;
create table auth.users(id uuid primary key,email text,raw_user_meta_data jsonb default '{}');
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select jsonb_build_object('session_id',nullif(current_setting('request.jwt.claim.session_id',true),''),'user_metadata',jsonb_build_object('role','Admin'))$$;
create table storage.buckets(id text primary key,name text,public boolean);
create table storage.objects(id uuid primary key default gen_random_uuid(),bucket_id text,name text);
alter table storage.objects enable row level security;
create function storage.foldername(text) returns text[] language sql immutable as $$select string_to_array($1,'/')$$;
grant usage on schema auth,public,storage to authenticated; grant usage on schema auth,public to service_role;
grant execute on function auth.uid(),auth.jwt() to authenticated;
grant select,insert,update,delete on storage.objects to authenticated;
insert into auth.users(id,email) values ('${A}','admin@example.com'),('${B}','member@example.com'),('${C}','unassigned@example.com'),('${O}','outside@example.com');`);
for (const name of ['202611280001_mvp_family.sql','202612010001_s2_04_deceased_profiles.sql','202612030001_s2_05_family_rules.sql']) await db.exec(await readFile(new URL(`../../supabase/migrations/${name}`,import.meta.url),'utf8'));
await db.exec(`set role authenticated; set request.jwt.claim.sub='${A}'; select seed_mvp_family(); set request.jwt.claim.sub='${O}'; select seed_mvp_family(); reset role;`);
// Also exercise the deployed S2-03 signature when supplied by the integration check.
if (memorialPath) await db.exec((await readFile(memorialPath,'utf8')).replace(/^\uFEFF/,''));
const initialMigration = process.argv.includes('--upgrade') ? './fixtures/s2-02-before-review.sql' : '../../supabase/migrations/202612080001_s2_02_family_permissions.sql';
await db.exec(await readFile(new URL(initialMigration,import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../../supabase/migrations/202612080002_s2_02_portrait_scope.sql',import.meta.url),'utf8'));
await db.exec(await readFile(new URL('../../supabase/migrations/202612080003_s2_02_review_hardening.sql',import.meta.url),'utf8'));
if (memorialPath) await db.exec(await readFile(new URL('../../supabase/migrations/202612080004_s2_03_review_validation.sql',import.meta.url),'utf8'));
const act = async (id, session=S) => db.exec(`reset role; set role authenticated; set request.jwt.claim.sub='${id}'; set request.jwt.claim.session_id='${session}';`);
const query = async (sql,args=[]) => (await db.query(sql,args)).rows;
const denied = async (sql,pattern=/permission denied|Admin|khóa|kết thúc|cấp quyền/) => assert.rejects(db.query(sql),pattern);
await act(A);
assert.equal((await query('select get_family_access() as access'))[0].access.role,'Admin');
await db.exec(`select add_family_account('${B}','Member')`);
await db.exec(`select add_family_account('${B}','Member')`);
assert.equal((await query('select * from list_family_accounts()')).length,2);
await denied(`select change_family_account('${A}',null,true)`,/ít nhất một Admin/);
await denied(`select change_family_account('${A}','Member',null)`,/ít nhất một Admin/);
const members=await query('select * from family_members order by id');
const hidden=members.find((m)=>m.death_year!==null);
await db.exec(`select set_deceased_hidden('${hidden.id}',true)`);
console.log('PASS admin bootstrap, account list, last active Admin protected');

await act(B);
const visible=await query('select * from family_members');
assert.equal(visible.length,members.length-1);
assert.ok(visible.every((m)=>m.owner_id===A));
await db.exec('set enable_seqscan=off');
const plan = (await query('explain (costs off) select * from family_members')).map(row => row['QUERY PLAN']).join('\n');
assert.match(plan,/Index Cond:.*owner_id/);
assert.match(plan,/InitPlan/);
await db.exec('reset enable_seqscan');
await denied('select * from list_family_accounts()');
await denied(`select change_family_account('${B}','Admin',null)`);
await denied(`select seed_mvp_family()`);
await denied(`select set_deceased_hidden('${hidden.id}',false)`);
await denied(`update family_accounts set role='Admin' where user_id='${B}'`);
const saveArgs = `null,'Unauthorized','Member',1::smallint,1950::smallint,null::smallint,null,null::uuid,null::uuid,null::uuid,null::smallint,null::smallint,'10:00'::time,array[]::text[],null,null,'','',null`;
await denied(`select save_family_member(${saveArgs})`);
console.log('PASS Member reads shared family, hidden profiles excluded, writes and metadata role forgery denied');

await act(A);
await db.exec(`select change_family_account('${B}','Admin',null)`);
await db.exec(`select add_family_account('${B}','Member')`);
await act(B);
assert.equal((await query('select get_family_access() as access'))[0].access.role,'Admin');
const legacyValues = [hidden.id,hidden.name,hidden.role,hidden.generation,hidden.birth_year,hidden.death_year,hidden.southern_rank,hidden.father_id,hidden.mother_id,hidden.spouse_id,null,null,'10:00',[],null,null,'','',null];
if (memorialPath) await db.exec(`reset role; update deceased_profiles set death_lunar_year=${hidden.death_year},leap_policy='both' where member_id='${hidden.id}';`);
await act(B);
await query(`select save_family_member(${legacyValues.map((_,i)=>'$'+(i+1)).join(',')})`,legacyValues);
if (memorialPath) {
  assert.equal((await query('select death_lunar_year,leap_policy from deceased_profiles where member_id=$1',[hidden.id]))[0].leap_policy,'both');
  const calendarValues=[...legacyValues,hidden.death_year,false,'regular','19:00'];
  await query(`select save_family_member(${calendarValues.map((_,i)=>'$'+(i+1)).join(',')})`,calendarValues);
  assert.equal((await query('select eve_worship_time from deceased_profiles where member_id=$1',[hidden.id]))[0].eve_worship_time,'19:00:00');
}
await db.exec(`select change_family_account('${A}','Member',null)`);
await denied(`select change_family_account('${B}',null,true)`,/ít nhất một Admin/);
await act(A);
await denied('select * from list_family_accounts()');
await act(B);
await db.exec(`select change_family_account('${A}','Admin',null); select change_family_account('${B}','Member',null);`);
await act(A);
await db.exec(`select change_family_account('${B}',null,true)`);
await db.exec(`select add_family_account('${B}','Admin')`);
const stillLocked = (await query('select * from list_family_accounts()')).find(a => a.user_id === B);
assert.equal(stillLocked.role,'Member'); assert.equal(stillLocked.is_locked,true);
await act(B);
await denied('select * from family_members');
await denied('select get_family_access()');
await act(A);
await db.exec(`select change_family_account('${B}',null,false)`);
await act(B);
assert.equal((await query('select get_family_access() as access'))[0].access.role,'Member');
await db.exec('select revoke_family_session()');
await denied('select * from family_members');
await act(B,S2);
assert.ok((await query('select * from family_members')).length>0);
console.log('PASS live role changes, locking/unlocking and revoked sessions enforced on existing tokens');

await act(C);
await denied('select get_family_access()');
await act(O);
assert.ok((await query('select * from family_members')).every((m)=>m.owner_id===O));
await act(A);
await denied(`select change_family_account('${O}',null,true)`,/Không tìm thấy/);
await denied(`select add_family_account('${O}','Member')`,/đã được cấp quyền/);
await db.exec('reset role; set role anon');
await denied('select * from family_members');
await denied('select get_family_access()');
console.log('PASS unrelated accounts, unassigned accounts and anonymous users blocked');

await act(A);
const path=A+'/portrait.png';
await db.exec(`insert into storage.objects(bucket_id,name) values ('portraits','${path}'); select set_deceased_hidden('${hidden.id}',false);`);
await db.exec(`reset role; update deceased_profiles set portrait_url='https://example.supabase.co/storage/v1/object/public/portraits/${path}' where member_id='${hidden.id}';`);
await act(B,S2);
assert.equal((await query('select * from storage.objects')).length,1);
await denied(`insert into storage.objects(bucket_id,name) values ('portraits','${B}/bad.png')`);
await act(A);
await db.exec(`select set_deceased_hidden('${hidden.id}',true)`);
await act(B,S2);
assert.equal((await query('select * from storage.objects')).length,0);
// A copied URL in this family's profile must not grant access to another family's object.
const foreignPath=O+'/private.png';
await db.exec(`reset role; insert into storage.objects(bucket_id,name) values ('portraits','${foreignPath}'); update deceased_profiles set portrait_url='https://example.supabase.co/storage/v1/object/public/portraits/${foreignPath}',is_hidden=false where member_id='${hidden.id}';`);
await act(A);
assert.equal((await query('select * from storage.objects where name=$1',[foreignPath])).length,0,'Admin must not read a copied foreign-family portrait');
await act(B,S2);
assert.equal((await query('select * from storage.objects where name=$1',[foreignPath])).length,0,'Member must not read a copied foreign-family portrait');
await act(O);
assert.equal((await query('select * from storage.objects where name=$1',[foreignPath])).length,1);
await act(A);
await db.exec(`select change_family_account('${B}',null,true)`);
await act(B,S2);
await denied('select * from storage.objects');
console.log('PASS private portrait reads scoped to family and hidden status; Member uploads and locked reads denied');
// Multi-family upgrade: the same account can be Admin in one family and Member in another.
await db.exec('reset role');
await db.exec(await readFile(new URL('../../supabase/migrations/202612120001_plan_multi_family.sql',import.meta.url),'utf8'));
const pick = async (id, family, session=S) => { await act(id, session); await db.exec(family ? `set request.headers='{"x-family-id":"${family}"}'` : 'reset request.headers'); };
await pick(A);
const accessA=(await query('select get_family_access() as access'))[0].access;
assert.equal(accessA.role,'Admin'); assert.equal(accessA.family_owner_id,A); assert.match(accessA.family_name,/^Gia đình/);
assert.equal((await query('select * from family_members')).length,members.length);
await db.exec(`select change_family_account('${B}',null,false)`);
await denied(`select provision_family('${A}','Hack','payg',null)`);
await db.exec('reset role; set role service_role');
const F=(await query(`select provision_family('${B}','Họ ngoại','small',2) as id`))[0].id;
await pick(B,undefined,S2);
await denied('select get_family_access()',/chọn gia đình/);
assert.deepEqual((await query('select role from list_my_families() order by role')).map(r=>r.role),['Admin','Member']);
await pick(B,O,S2);
await denied('select get_family_access()',/cấp quyền/);
await pick(B,F,S2);
assert.equal((await query('select get_family_access() as access'))[0].access.role,'Admin');
assert.equal((await query('select * from family_members')).length,0);
await db.exec('select seed_mvp_family()');
assert.ok((await query('select * from family_members')).every(m=>m.owner_id===F));
await pick(A);
await db.exec(`select set_deceased_hidden('${hidden.id}',true)`);
await pick(B,A,S2);
assert.ok((await query('select * from family_members')).every(m=>m.owner_id===A && m.id!==hidden.id),'Admin of another family must not see hidden profiles here');
await denied('select * from list_family_accounts()');
await denied(`select set_deceased_hidden('${hidden.id}',false)`);
console.log('PASS multi-family: header picks the family, Admin rights do not leak across families, provisioning is backend-only');

await pick(B,F,S2);
await db.exec(`select add_family_account('${C}','Member'); select add_family_account('${C}','Member');`);
await denied(`select add_family_account('${O}','Member')`,/hết 2 tài khoản/);
await pick(A);
await db.exec(`select change_family_account('${B}',null,true)`);
await pick(B,F,S2);
assert.equal((await query('select get_family_access() as access'))[0].access.role,'Admin','locking in one family must not lock the other');
assert.equal((await query('select * from list_my_families() where is_locked')).length,1);
await pick(B,A,S2);
await denied('select * from family_members',/khóa/);
console.log('PASS plan seat limit enforced; locks stay inside one family');

await pick(B,F,S2);
await db.exec(`insert into storage.objects(bucket_id,name) values ('portraits','${F}/p.png')`);
await denied(`insert into storage.objects(bucket_id,name) values ('portraits','${A}/x.png')`,/row-level security/);
await denied(`insert into storage.objects(bucket_id,name) values ('portraits','${B}/legacy.png')`,/row-level security/);
assert.equal((await query('select * from storage.objects where name=$1',[`${F}/p.png`])).length,1);
await pick(C);
assert.equal((await query('select * from storage.objects')).length,0,'Member sees only portraits referenced by visible profiles');
await pick(A);
assert.equal((await query('select * from storage.objects where name=$1',[`${F}/p.png`])).length,0);
console.log('PASS portraits scoped by family folder without relying on request headers');

// S3-07 & S3-08: Preparations + Memories cross-family & role isolation.
await db.exec('reset role');
await db.exec(await readFile(new URL('../../supabase/migrations/202612130001_s3_07_preparations.sql', import.meta.url), 'utf8'));
await db.exec(await readFile(new URL('../../supabase/migrations/202612130002_s3_08_memories.sql', import.meta.url), 'utf8'));

await pick(B, F, S2);
const taskIdC = (await query(`insert into public.memorial_tasks(family_owner_id, occasion_key, title, due, assigned_to) values ($1, 'm1:2026:regular', 'Mua hoa huệ', '12/12/2026', $2) returning id`, [F, C]))[0].id;
const taskIdB = (await query(`insert into public.memorial_tasks(family_owner_id, occasion_key, title, assigned_to) values ($1, 'm1:2026:regular', 'Việc của Admin', $2) returning id`, [F, B]))[0].id;
const houseIdF = (await query(`insert into public.memorial_households(family_owner_id, occasion_key, name, invited, response, people) values ($1, 'm1:2026:regular', 'Nhà cô Sáu', true, 'Có về', 4) returning id`, [F]))[0].id;

await pick(C, F, S2);
assert.equal((await query('select * from public.memorial_tasks')).length, 2);
assert.equal((await query('select * from public.memorial_households')).length, 1);
await db.exec(`update public.memorial_tasks set done = true where id = '${taskIdC}'`);
assert.equal((await query('select done from public.memorial_tasks where id=$1', [taskIdC]))[0].done, true);
await denied(`update public.memorial_tasks set title = 'Hacked' where id = '${taskIdC}'`, /Admin/);
assert.equal((await query(`update public.memorial_tasks set done = true where id = '${taskIdB}' returning id`)).length, 0);
assert.equal((await query('select done from public.memorial_tasks where id=$1', [taskIdB]))[0].done, false);
await denied(`insert into public.memorial_tasks(family_owner_id, occasion_key, title) values ('${F}', 'm1:2026:regular', 'Unauthorized')`, /row-level security/);
assert.equal((await query(`delete from public.memorial_tasks where id = '${taskIdC}' returning id`)).length, 0);
await denied(`insert into public.memorial_households(family_owner_id, occasion_key, name) values ('${F}', 'm1:2026:regular', 'Unauthorized')`, /row-level security/);
assert.equal((await query(`update public.memorial_households set name = 'Hacked' where id = '${houseIdF}' returning id`)).length, 0);

await pick(A);
assert.equal((await query('select * from public.memorial_tasks')).length, 0, 'Family A must not see family F tasks');
assert.equal((await query('select * from public.memorial_households')).length, 0, 'Family A must not see family F households');
await denied(`insert into public.memorial_tasks(family_owner_id, occasion_key, title) values ('${F}', 'm1:2026:regular', 'Cross family')`, /row-level security/);
await denied(`insert into public.memorial_households(family_owner_id, occasion_key, name) values ('${F}', 'm1:2026:regular', 'Cross family')`, /row-level security/);
const taskIdA = (await query(`insert into public.memorial_tasks(family_owner_id, occasion_key, title) values ($1, 'm2:2026:regular', 'Việc họ A') returning id`, [A]))[0].id;
await pick(C, F, S2);
assert.equal((await query('select * from public.memorial_tasks where id=$1', [taskIdA])).length, 0);
console.log('PASS S3-07 preparations: cross-family isolation, Admin CRUD, and safe Member status-only update');

// S3-08 Memories & private 'memories' bucket isolation.
await pick(C, F, S2);
const memIdC = (await query(`insert into public.family_memories(family_owner_id, author_id, author_name, occasion_key, occasion_title, title, content, media) values ($1, $2, 'Member C', 'Giỗ Tổ', 'Giỗ Tổ', 'Kỷ niệm C', 'Nội dung C', '[]'::jsonb) returning id`, [F, C]))[0].id;
await denied(`insert into public.family_memories(family_owner_id, author_id, author_name, occasion_key, occasion_title, title, content) values ('${F}', '${B}', 'Spoof', 'Giỗ Tổ', 'Giỗ Tổ', 'Spoof', 'Body')`, /row-level security/);
await denied(`insert into public.family_memories(family_owner_id, author_id, author_name, occasion_key, occasion_title, title, content) values ('${A}', '${C}', 'Cross', 'Giỗ Tổ', 'Giỗ Tổ', 'Cross', 'Body')`, /row-level security/);

await pick(B, F, S2);
const memIdB = (await query(`insert into public.family_memories(family_owner_id, author_id, author_name, occasion_key, occasion_title, title, content) values ($1, $2, 'Admin B', 'Giỗ Tổ', 'Giỗ Tổ', 'Kỷ niệm B', 'Nội dung B') returning id`, [F, B]))[0].id;
assert.equal((await query('select * from public.family_memories')).length, 2);
await db.exec(`insert into public.family_memory_likes(memory_id, family_owner_id, user_id) values ('${memIdC}', '${F}', '${B}')`);
await db.exec(`update public.family_memories set title = 'Đã duyệt bởi Admin' where id = '${memIdC}'`);

await pick(C, F, S2);
assert.equal((await query('select * from public.family_memories')).length, 2);
await db.exec(`update public.family_memories set title = 'Sửa bởi C' where id = '${memIdC}'`);
await denied(`update public.family_memories set author_id = '${B}' where id = '${memIdC}'`, /chủ sở hữu/);
assert.equal((await query(`update public.family_memories set title = 'Sửa trộm B' where id = '${memIdB}' returning id`)).length, 0);
assert.equal((await query(`delete from public.family_memories where id = '${memIdB}' returning id`)).length, 0);

await pick(A);
assert.equal((await query('select * from public.family_memories')).length, 0, 'Family A must not see family F memories');
assert.equal((await query('select * from public.family_memory_likes')).length, 0);
await denied(`insert into public.family_memory_likes(memory_id, family_owner_id, user_id) values ('${memIdC}', '${F}', '${A}')`, /row-level security/);
const memIdA = (await query(`insert into public.family_memories(family_owner_id, author_id, author_name, occasion_key, occasion_title, title, content) values ($1, $2, 'Admin A', 'Giỗ A', 'Giỗ A', 'Kỷ niệm A', 'Nội dung A') returning id`, [A, A]))[0].id;
await pick(C, F, S2);
await denied(`insert into public.family_memory_likes(memory_id, family_owner_id, user_id) values ('${memIdA}', '${F}', '${C}')`, /row-level security/);

// Storage 'memories' bucket RLS checks.
await pick(C, F, S2);
const memObjC = `${F}/${C}/photo.jpg`;
await db.exec(`insert into storage.objects(bucket_id, name) values ('memories', '${memObjC}')`);
await denied(`insert into storage.objects(bucket_id, name) values ('memories', '${F}/${B}/spoof.jpg')`, /row-level security/);
await denied(`insert into storage.objects(bucket_id, name) values ('memories', '${A}/${C}/leak.jpg')`, /row-level security/);
await pick(B, F, S2);
assert.equal((await query('select * from storage.objects where bucket_id=$1 and name=$2', ['memories', memObjC])).length, 1);
await pick(A);
assert.equal((await query('select * from storage.objects where bucket_id=$1 and name=$2', ['memories', memObjC])).length, 0, 'Family A must not read family F memory media');
assert.equal((await query(`delete from storage.objects where bucket_id='memories' and name='${memObjC}' returning id`)).length, 0);
await pick(B, F, S2);
await db.exec(`delete from storage.objects where bucket_id='memories' and name='${memObjC}'`);
assert.equal((await query('select * from storage.objects where bucket_id=$1 and name=$2', ['memories', memObjC])).length, 0);
console.log('PASS S3-08 memories & private storage bucket: cross-family isolation, author/Admin checks, and likes enforced');

// S3-01 payment_transactions RLS (service_role only) and idempotent completion RPC.
await db.exec('reset role');
await db.exec(await readFile(new URL('../../supabase/migrations/202612140001_payment_transactions.sql', import.meta.url), 'utf8'));

await db.exec('reset role; set role anon');
await denied('select * from public.payment_transactions');
await denied(`insert into public.payment_transactions(idempotency_key, provider, plan_id, amount_vnd, buyer_email, buyer_full_name, family_name, expires_at) values ('anon-1','mock','small',99000,'x@y.vn','X','Họ X',now() + interval '15 minutes')`);
await denied(`select * from public.complete_payment_transaction(100001, '${A}', 31)`);

await pick(C, F, S2);
await denied('select * from public.payment_transactions');
await denied(`insert into public.payment_transactions(idempotency_key, provider, plan_id, amount_vnd, buyer_email, buyer_full_name, family_name, expires_at) values ('member-1','mock','small',99000,'x@y.vn','X','Họ X',now() + interval '15 minutes')`);
await denied(`select * from public.complete_payment_transaction(100001, '${C}', 31)`);

await pick(B, F, S2);
await denied('select * from public.payment_transactions');
await denied(`insert into public.payment_transactions(idempotency_key, provider, plan_id, amount_vnd, buyer_email, buyer_full_name, family_name, expires_at) values ('admin-1','mock','small',99000,'x@y.vn','X','Họ X',now() + interval '15 minutes')`);
await denied(`select * from public.complete_payment_transaction(100001, '${B}', 31)`);

await db.exec('reset role');
const familyCountBefore = Number((await query('select count(*) as cnt from public.families'))[0].cnt);
await db.exec('set role service_role');
const insertedTx = (await query(`
  insert into public.payment_transactions(idempotency_key, provider, plan_id, seat_count, amount_vnd, buyer_email, buyer_full_name, family_name, expires_at)
  values ('s3-01-idem-1', 'payos', 'small', 1, 99000, 'buyer@example.com', 'Nguyễn Văn Mua', 'Họ Nguyễn Mua', now() + interval '15 minutes')
  returning order_code, status
`))[0];
assert.equal(insertedTx.status, 'pending');

const firstComplete = (await query(`select * from public.complete_payment_transaction($1, $2, $3, 'payos-tx-1', '{"code":"00"}'::jsonb, true)`, [insertedTx.order_code, C, 31]))[0];
assert.equal(firstComplete.already_provisioned, false);
assert.equal(firstComplete.status, 'paid');
assert.ok(firstComplete.family_id);

const secondComplete = (await query(`select * from public.complete_payment_transaction($1, $2, $3, 'payos-tx-1', '{"code":"00"}'::jsonb, true)`, [insertedTx.order_code, C, 31]))[0];
assert.equal(secondComplete.already_provisioned, true);
assert.equal(secondComplete.family_id, firstComplete.family_id);
assert.equal(secondComplete.status, 'paid');

await db.exec('reset role');
const familyCountAfter = Number((await query('select count(*) as cnt from public.families'))[0].cnt);
assert.equal(familyCountAfter, familyCountBefore + 1, 'idempotent webhook completion must provision exactly one family');
console.log('PASS S3-01 payment_transactions RLS (service_role only) and idempotent complete_payment_transaction RPC');
await db.close();
