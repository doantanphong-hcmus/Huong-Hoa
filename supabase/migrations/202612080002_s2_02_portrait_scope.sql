-- A profile URL alone must never grant access to another family's uploaded image.
begin;
create function private.hh_owns_family_portrait(object_name text) returns boolean
language sql stable security definer set search_path='' as $$
  select exists(select 1 from public.family_accounts
    where user_id::text=split_part(object_name,'/',1)
      and family_owner_id=private.hh_family_owner(false));
$$;
revoke all on function private.hh_owns_family_portrait(text) from public;
grant execute on function private.hh_owns_family_portrait(text) to authenticated;
create policy portraits_same_family on storage.objects as restrictive for select to authenticated
using (bucket_id<>'portraits' or private.hh_owns_family_portrait(name));
commit;
