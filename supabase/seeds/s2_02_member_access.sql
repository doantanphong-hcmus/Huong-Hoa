-- Only needed when the Member was created through Auth outside the app.
-- Run AFTER 202612080001_s2_02_family_permissions.sql.
begin;
do $$
declare
  admin_email text := 'THAY_EMAIL_ADMIN';
  member_email text := 'test@example.com';
  owner uuid;
  member_id uuid;
begin
  select a.family_owner_id into owner from public.family_accounts a join auth.users u on u.id=a.user_id
  where lower(u.email)=lower(trim(admin_email)) and a.role='Admin' and not a.is_locked;
  if owner is null then raise exception 'Điền email Admin hiện tại vào admin_email.'; end if;
  select id into member_id from auth.users where lower(email)=lower(trim(member_email));
  if member_id is null then raise exception 'Tạo tài khoản Member trong Authentication > Users trước.'; end if;
  if exists(select 1 from public.family_accounts where user_id=member_id and (family_owner_id<>owner or role<>'Member')) then
    raise exception 'Tài khoản đã có quyền khác. Không tự ghi đè quyền hoặc gia phả hiện có.';
  end if;
  insert into public.family_accounts(user_id,family_owner_id,role) values(member_id,owner,'Member') on conflict(user_id) do nothing;
end;
$$;
commit;
