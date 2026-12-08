-- Complete missing memorial fields on the EXISTING family, after S2-03 migration.
-- Dates supplied below are sample data for acceptance, not verified biographical facts.
-- No members/accounts are created. Existing non-null values and relationships are preserved.
begin;
do $$
declare
  -- Leave empty if this database contains only one owner's family.
  -- Otherwise enter the email of the account already used to sign into the app.
  target_email text := '';
  target_user uuid;
  owner_count integer;
begin
  if nullif(trim(target_email), '') is not null then
    select id into target_user from auth.users where lower(email) = lower(trim(target_email));
  else
    select count(distinct owner_id) into owner_count from public.family_members;
    if owner_count <> 1 then
      raise exception 'Có nhiều gia phả hoặc chưa có dữ liệu. Điền email tài khoản hiện tại vào target_email để chọn đúng gia phả.';
    end if;
    select owner_id into target_user from public.family_members limit 1;
  end if;
  if target_user is null then raise exception 'Không tìm thấy tài khoản hiện tại.'; end if;
  if not exists (
    select 1 from information_schema.columns
    where table_schema = 'public' and table_name = 'deceased_profiles' and column_name = 'death_lunar_year'
  ) then
    raise exception 'Chạy migration 202612070001_s2_03_memorial_calendar.sql trước.';
  end if;

  insert into public.deceased_profiles (member_id, owner_id)
  select id, owner_id from public.family_members
  where owner_id = target_user and death_year is not null
  on conflict (member_id) do nothing;

  -- An: a day-30 example. Other incomplete seed profiles: 10/11 (always a valid day).
  update public.deceased_profiles p
  set lunar_day = case when m.name = 'Đoàn Văn An' and m.death_year = 1996 then 30 else 10 end,
      lunar_month = case when m.name = 'Đoàn Văn An' and m.death_year = 1996 then 6 else 11 end
  from public.family_members m
  where p.member_id = m.id and p.owner_id = target_user and m.death_year is not null
    and p.lunar_day is null and p.lunar_month is null;

  -- Day 10 exists in every lunar month; preserve any existing month.
  update public.deceased_profiles p set lunar_day = 10
  from public.family_members m
  where p.member_id = m.id and p.owner_id = target_user and m.death_year is not null
    and p.lunar_day is null and p.lunar_month is not null;

  -- These dates necessarily fall in the Gregorian year with the same number.
  -- Do not guess years for late lunar dates crossing January, or incomplete dates.
  update public.deceased_profiles p set death_lunar_year = m.death_year
  from public.family_members m
  where p.member_id = m.id and p.owner_id = target_user and m.death_year is not null
    and p.death_lunar_year is null and p.lunar_day is not null
    and (p.lunar_month between 1 and 10 or (p.lunar_month = 11 and p.lunar_day <= 10));
end;
$$;
commit;
