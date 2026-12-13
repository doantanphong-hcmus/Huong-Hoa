-- Multi-family + gói dịch vụ. Run AFTER all S2-02/S2-03 migrations.
-- Một tài khoản có thể thuộc nhiều gia đình (nội/ngoại). Gia đình đang chọn đi theo header x-family-id.
-- family_accounts.family_owner_id giữ tên cũ nhưng giờ là families.id (gia đình cũ: id = uid người tạo).
begin;

create table public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null check (char_length(btrim(name)) between 1 and 120),
  plan text not null default 'payg' check (plan in ('small','big','payg')),
  member_limit int check (member_limit > 0),
  created_at timestamptz not null default now()
);
alter table public.families enable row level security;
revoke all on public.families from public, anon, authenticated;

-- Gia đình có sẵn: giữ id = uid chủ cũ, không giới hạn tài khoản để không chặn dữ liệu đang dùng.
insert into public.families(id, name)
select o.id, 'Gia đình ' || coalesce(nullif(btrim(u.raw_user_meta_data->>'full_name'),''), u.email, 'Hương Hỏa')
from (select family_owner_id as id from public.family_accounts union select owner_id from public.family_members) o
left join auth.users u on u.id = o.id;

alter table public.family_accounts drop constraint family_accounts_pkey;
alter table public.family_accounts add primary key (user_id, family_owner_id);
alter table public.family_accounts drop constraint family_accounts_family_owner_id_fkey;
alter table public.family_accounts add foreign key (family_owner_id) references public.families(id) on delete cascade;

-- Gia đình mới không trùng uid nào: gia phả trỏ về families, và không còn mặc định theo người đăng nhập.
alter table public.family_members drop constraint family_members_owner_id_fkey;
alter table public.family_members add foreign key (owner_id) references public.families(id) on delete cascade;
alter table public.family_members alter column owner_id drop default;
alter table public.deceased_profiles alter column owner_id drop default;
alter table public.favorite_foods alter column owner_id drop default;

create or replace function private.hh_session_revoked() returns boolean
language sql stable security definer set search_path='' as $$
  select exists (select 1 from private.hh_revoked_sessions where session_id = nullif(auth.jwt()->>'session_id','')::uuid and user_id = auth.uid());
$$;

create or replace function private.hh_family_owner(require_admin boolean default false)
returns uuid language plpgsql stable security definer set search_path = '' as $$
declare account public.family_accounts; picked text;
begin
  if auth.uid() is null then raise exception 'Vui lòng đăng nhập.' using errcode='42501'; end if;
  if private.hh_session_revoked() then raise exception 'Phiên đăng nhập đã kết thúc.' using errcode='42501'; end if;
  picked := nullif(nullif(current_setting('request.headers', true), '')::json->>'x-family-id', '');
  if picked is null then
    -- Client cũ chưa gửi header: chỉ tự chọn được khi tài khoản thuộc đúng một gia đình.
    if (select count(*) from public.family_accounts where user_id = auth.uid()) > 1 then
      raise exception 'Vui lòng chọn gia đình trước khi tiếp tục.' using errcode='42501';
    end if;
    select * into account from public.family_accounts where user_id = auth.uid();
  else
    select * into account from public.family_accounts where user_id = auth.uid() and family_owner_id::text = picked;
  end if;
  if not found then raise exception 'Tài khoản chưa được cấp quyền vào gia đình.' using errcode='42501'; end if;
  if account.is_locked then raise exception 'Tài khoản đã bị khóa.' using errcode='42501'; end if;
  if require_admin and account.role <> 'Admin' then raise exception 'Chỉ Admin được thực hiện thao tác này.' using errcode='42501'; end if;
  return account.family_owner_id;
end;
$$;

-- Admin ở gia đình này không được thành Admin ở gia đình khác.
create or replace function private.hh_is_admin() returns boolean language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.family_accounts where user_id = auth.uid() and family_owner_id = private.hh_family_owner(false) and role = 'Admin' and not is_locked);
$$;

create or replace function public.get_family_access() returns jsonb language plpgsql stable security definer set search_path='' as $$
declare owner uuid := private.hh_family_owner(false);
begin
  return (select jsonb_build_object('family_owner_id', owner, 'role', a.role, 'family_name', f.name, 'plan', f.plan, 'member_limit', f.member_limit)
    from public.family_accounts a join public.families f on f.id = a.family_owner_id
    where a.user_id = auth.uid() and a.family_owner_id = owner);
end;
$$;

-- Màn hình chọn gia phả: không cần header, chỉ liệt kê gia đình của chính người đăng nhập.
create function public.list_my_families()
returns table(family_id uuid, name text, role text, is_locked boolean, plan text, member_count int)
language sql stable security definer set search_path='' as $$
  select f.id, f.name, a.role, a.is_locked, f.plan, (select count(*)::int from public.family_members m where m.owner_id = f.id)
  from public.family_accounts a join public.families f on f.id = a.family_owner_id
  where a.user_id = auth.uid() and not private.hh_session_revoked()
  order by a.is_locked, f.name;
$$;

create or replace function public.add_family_account(p_user_id uuid, p_role text default 'Member') returns void
language plpgsql security definer set search_path='' as $$
declare owner uuid := private.hh_family_owner(true); seat_limit int;
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text,20261208));
  perform private.hh_family_owner(true);
  if p_role is null or p_role not in ('Admin','Member') then raise exception 'Vai trò không hợp lệ.'; end if;
  if exists(select 1 from public.family_accounts where user_id=p_user_id and family_owner_id=owner) then return; end if;
  -- Tài khoản bị khóa vẫn giữ chỗ trong gói.
  select member_limit into seat_limit from public.families where id = owner;
  if seat_limit is not null and (select count(*) from public.family_accounts where family_owner_id = owner) >= seat_limit then
    raise exception 'Gia đình đã dùng hết % tài khoản của gói. Hãy nâng cấp gói để mời thêm người thân.', seat_limit;
  end if;
  insert into public.family_accounts(user_id,family_owner_id,role) values(p_user_id,owner,p_role);
end;
$$;

create or replace function public.change_family_account(p_user_id uuid, p_role text default null, p_locked boolean default null) returns void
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
  -- Chỉ đổi quyền ở gia đình đang chọn, không đụng gia đình khác của người đó.
  update public.family_accounts set role=new_role,is_locked=new_locked where user_id=p_user_id and family_owner_id=owner;
end;
$$;

-- Chỉ backend (service_role) gọi sau khi thanh toán: tạo gia đình và cấp Admin.
create function public.provision_family(p_user_id uuid, p_name text, p_plan text, p_member_limit int) returns uuid
language plpgsql security definer set search_path='' as $$
declare family uuid;
begin
  insert into public.families(name, plan, member_limit) values (btrim(p_name), p_plan, p_member_limit) returning id into family;
  insert into public.family_accounts(user_id, family_owner_id, role) values (p_user_id, family, 'Admin');
  return family;
end;
$$;

revoke all on function private.hh_session_revoked(), public.list_my_families(), public.provision_family(uuid,text,text,int) from public, anon, authenticated;
grant execute on function private.hh_session_revoked(), public.list_my_families() to authenticated;
grant execute on function public.provision_family(uuid,text,text,int) to service_role;

-- Ảnh thờ: Storage không chắc chuyển header x-family-id vào policy, nên quyền xét theo thư mục gốc của ảnh.
-- Thư mục gốc = id gia đình (ảnh mới) hoặc uid người tải lên thuộc gia đình đó (ảnh cũ).
create function private.hh_portrait_family(object_name text, require_admin boolean) returns uuid
language sql stable security definer set search_path='' as $$
  select me.family_owner_id from public.family_accounts me
  where me.user_id = auth.uid() and not me.is_locked and not private.hh_session_revoked()
    and (not require_admin or me.role = 'Admin')
    and (split_part(object_name,'/',1) = me.family_owner_id::text
      or (not require_admin and exists(select 1 from public.family_accounts up where up.family_owner_id = me.family_owner_id and up.user_id::text = split_part(object_name,'/',1))))
    and (require_admin or me.role = 'Admin' or exists(
      select 1 from public.family_members m join public.deceased_profiles p on p.member_id = m.id
      where m.owner_id = me.family_owner_id and not p.is_hidden
        and split_part(split_part(p.portrait_url,'/portraits/',2),'?',1) = object_name))
  limit 1;
$$;
revoke all on function private.hh_portrait_family(text,boolean) from public, anon, authenticated;
grant execute on function private.hh_portrait_family(text,boolean) to authenticated;

drop policy portraits_family_read on storage.objects;
drop policy portraits_same_family on storage.objects;
drop policy portraits_admin_insert on storage.objects;
drop policy portraits_admin_update on storage.objects;
drop policy portraits_admin_delete on storage.objects;
drop function private.hh_owns_family_portrait(text);
create policy portraits_family_read on storage.objects for select to authenticated
  using (bucket_id='portraits' and private.hh_portrait_family(name, false) is not null);
create policy portraits_admin_insert on storage.objects for insert to authenticated
  with check (bucket_id='portraits' and private.hh_portrait_family(name, true) is not null);
create policy portraits_admin_update on storage.objects for update to authenticated
  using (bucket_id='portraits' and private.hh_portrait_family(name, true) is not null)
  with check (bucket_id='portraits' and private.hh_portrait_family(name, true) is not null);
create policy portraits_admin_delete on storage.objects for delete to authenticated
  using (bucket_id='portraits' and private.hh_portrait_family(name, true) is not null);
commit;
