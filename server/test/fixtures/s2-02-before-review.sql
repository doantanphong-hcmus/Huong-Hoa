-- Apply after existing family migrations (including S2-03 when present).
begin;
create schema if not exists private;
create table public.family_accounts (
  user_id uuid primary key references auth.users(id) on delete cascade,
  family_owner_id uuid not null references auth.users(id) on delete restrict,
  role text not null default 'Member' check (role in ('Admin','Member')),
  is_locked boolean not null default false
);
create index family_accounts_owner_idx on public.family_accounts(family_owner_id);
-- Preserve each existing family. New users never become admins by signing up.
insert into public.family_accounts(user_id, family_owner_id, role)
select distinct owner_id, owner_id, 'Admin' from public.family_members;
alter table public.family_accounts enable row level security;
revoke all on public.family_accounts from public, anon, authenticated;
grant select on public.family_accounts to authenticated;
create policy account_self_read on public.family_accounts for select to authenticated using (user_id = auth.uid());

create table private.hh_revoked_sessions (
  session_id uuid primary key,
  user_id uuid not null references auth.users(id) on delete cascade
);
revoke all on private.hh_revoked_sessions from public, anon, authenticated;

create function private.hh_family_owner(require_admin boolean default false)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare account public.family_accounts;
begin
  if auth.uid() is null then raise exception 'Vui lòng đăng nhập.' using errcode='42501'; end if;
  if exists (select 1 from private.hh_revoked_sessions where session_id = nullif(auth.jwt()->>'session_id','')::uuid and user_id=auth.uid()) then
    raise exception 'Phiên đăng nhập đã kết thúc.' using errcode='42501';
  end if;
  select * into account from public.family_accounts where user_id=auth.uid();
  if not found then raise exception 'Tài khoản chưa được cấp quyền vào gia đình.' using errcode='42501'; end if;
  if account.is_locked then raise exception 'Tài khoản đã bị khóa.' using errcode='42501'; end if;
  if require_admin and account.role <> 'Admin' then raise exception 'Chỉ Admin được thực hiện thao tác này.' using errcode='42501'; end if;
  return account.family_owner_id;
end;
$$;
create function private.hh_is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.family_accounts where user_id=auth.uid() and role='Admin' and not is_locked);
$$;
create function private.hh_can_read_member(member uuid) returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.family_members m where m.id=member and m.owner_id=private.hh_family_owner(false)
    and (private.hh_is_admin() or not exists(select 1 from public.deceased_profiles p where p.member_id=m.id and p.is_hidden)));
$$;
revoke all on function private.hh_family_owner(boolean), private.hh_is_admin(), private.hh_can_read_member(uuid) from public;
grant usage on schema private to authenticated;
grant execute on function private.hh_family_owner(boolean), private.hh_is_admin(), private.hh_can_read_member(uuid) to authenticated;

drop policy family_members_select on public.family_members;
drop policy deceased_profiles_select on public.deceased_profiles;
drop policy favorite_foods_select on public.favorite_foods;
create policy family_members_select on public.family_members for select to authenticated using (private.hh_can_read_member(id));
create policy deceased_profiles_select on public.deceased_profiles for select to authenticated using (private.hh_can_read_member(member_id));
create policy favorite_foods_select on public.favorite_foods for select to authenticated using (private.hh_can_read_member(member_id));

-- Retain the deployed save signature and genealogy rules, including S2-03 if installed.
do $$
declare fn record; source text;
begin
  for fn in select p.oid from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname in ('save_family_member','set_deceased_hidden','seed_mvp_family')
  loop
    source := pg_get_functiondef(fn.oid);
    if position('owner uuid := auth.uid();' in source)=0 then raise exception 'Không nhận diện được hàm gia phả. Kiểm tra thứ tự migration.'; end if;
    execute replace(source, 'owner uuid := auth.uid();', 'owner uuid := private.hh_family_owner(true);');
  end loop;
end;
$$;

create function public.get_family_access() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner uuid := private.hh_family_owner(false);
begin
  return (select jsonb_build_object('family_owner_id',owner,'role',role) from public.family_accounts where user_id=auth.uid());
end;
$$;
create function public.list_family_accounts() returns table(user_id uuid, email text, full_name text, role text, is_locked boolean)
language plpgsql stable security definer set search_path='' as $$
declare owner uuid := private.hh_family_owner(true);
begin
  return query select a.user_id,u.email::text,coalesce(u.raw_user_meta_data->>'full_name',''),a.role,a.is_locked
  from public.family_accounts a join auth.users u on u.id=a.user_id where a.family_owner_id=owner order by u.email;
end;
$$;
create function public.add_family_account(p_user_id uuid, p_role text default 'Member') returns void
language plpgsql security definer set search_path='' as $$
declare owner uuid := private.hh_family_owner(true);
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text,20261208));
  perform private.hh_family_owner(true);
  if p_role is null or p_role not in ('Admin','Member') then raise exception 'Vai trò không hợp lệ.'; end if;
  if exists(select 1 from public.family_accounts where user_id=p_user_id) then raise exception 'Tài khoản đã được cấp quyền gia đình.'; end if;
  insert into public.family_accounts(user_id,family_owner_id,role) values(p_user_id,owner,p_role);
end;
$$;
create function public.change_family_account(p_user_id uuid, p_role text default null, p_locked boolean default null) returns void
language plpgsql security definer set search_path='' as $$
declare owner uuid := private.hh_family_owner(true); target public.family_accounts; new_role text; new_locked boolean;
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text,20261208));
  perform private.hh_family_owner(true);
  select * into target from public.family_accounts where user_id=p_user_id and family_owner_id=owner for update;
  if not found then raise exception 'Không tìm thấy tài khoản trong gia đình.'; end if;
  new_role := coalesce(p_role,target.role); new_locked := coalesce(p_locked,target.is_locked);
  if new_role not in ('Admin','Member') then raise exception 'Vai trò không hợp lệ.'; end if;
  if target.role='Admin' and not target.is_locked and (new_role<>'Admin' or new_locked) and
    (select count(*) from public.family_accounts where family_owner_id=owner and role='Admin' and not is_locked)<=1 then
    raise exception 'Gia đình phải còn ít nhất một Admin đang hoạt động.';
  end if;
  update public.family_accounts set role=new_role,is_locked=new_locked where user_id=p_user_id;
end;
$$;
create function public.revoke_family_session() returns void language plpgsql security definer set search_path='' as $$
begin
  if auth.uid() is null then raise exception 'Vui lòng đăng nhập.' using errcode='42501'; end if;
  if nullif(auth.jwt()->>'session_id','') is not null then
    insert into private.hh_revoked_sessions(session_id,user_id) values ((auth.jwt()->>'session_id')::uuid,auth.uid()) on conflict do nothing;
  end if;
end;
$$;
revoke all on function public.get_family_access(), public.list_family_accounts(), public.add_family_account(uuid,text), public.change_family_account(uuid,text,boolean), public.revoke_family_session() from public;
grant execute on function public.get_family_access(), public.list_family_accounts(), public.add_family_account(uuid,text), public.change_family_account(uuid,text,boolean), public.revoke_family_session() to authenticated;

-- Private portrait objects: readers must belong to the same family as the uploader.
update storage.buckets set public=false where id='portraits';
drop policy portraits_public_read on storage.objects;
drop policy portraits_owner_insert on storage.objects;
drop policy portraits_owner_update on storage.objects;
drop policy portraits_owner_delete on storage.objects;
create policy portraits_family_read on storage.objects for select to authenticated using (
  bucket_id='portraits' and private.hh_family_owner(false) is not null and (
    (private.hh_is_admin() and (storage.foldername(name))[1]=auth.uid()::text) or exists(select 1 from public.family_members m join public.deceased_profiles p on p.member_id=m.id
    where m.owner_id=private.hh_family_owner(false) and private.hh_can_read_member(m.id)
    and split_part(split_part(p.portrait_url,'/portraits/',2),'?',1)=storage.objects.name)
  )
);
create policy portraits_admin_insert on storage.objects for insert to authenticated with check (
  bucket_id='portraits' and private.hh_family_owner(true) is not null and (storage.foldername(name))[1]=auth.uid()::text
);
create policy portraits_admin_update on storage.objects for update to authenticated using (
  bucket_id='portraits' and private.hh_family_owner(true) is not null and (storage.foldername(name))[1]=auth.uid()::text
) with check (bucket_id='portraits' and (storage.foldername(name))[1]=auth.uid()::text);
create policy portraits_admin_delete on storage.objects for delete to authenticated using (
  bucket_id='portraits' and private.hh_family_owner(true) is not null and (storage.foldername(name))[1]=auth.uid()::text
);
commit;
