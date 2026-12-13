-- Existing databases: apply this after 202612080001 and 202612080002. No reseed.
begin;
-- Explicit RPC definitions support old 19-field callers and S2-03's 23 fields.
drop function if exists public.save_family_member(uuid,text,text,smallint,smallint,smallint,text,uuid,uuid,uuid,smallint,smallint,time,text[],text,text,text,text,text);

create or replace function public.save_family_member(
  p_id uuid,
  p_name text,
  p_role text,
  p_generation smallint,
  p_birth_year smallint,
  p_death_year smallint,
  p_southern_rank text,
  p_father_id uuid,
  p_mother_id uuid,
  p_spouse_id uuid,
  p_lunar_day smallint,
  p_lunar_month smallint,
  p_worship_time time,
  p_favorite_foods text[],
  p_honorific text default null,
  p_portrait_url text default null,
  p_biography text default '',
  p_grave_location text default '',
  p_grave_map_url text default null,
  p_death_lunar_year smallint default null,
  p_death_lunar_leap boolean default null,
  p_leap_policy text default null,
  p_eve_worship_time time default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := private.hh_family_owner(true);
  saved_id uuid := coalesce(p_id, gen_random_uuid());
  current_yr int := extract(year from current_date)::int;
  food text;
  father_birth smallint;
  mother_birth smallint;
  has_cycle boolean;
begin
  if owner is null then raise exception 'Authentication required'; end if;
  if nullif(trim(p_name), '') is null or length(trim(p_name)) > 120 then raise exception 'Invalid name'; end if;
  if p_generation not between 1 and 20 then raise exception 'Invalid generation'; end if;
  if p_birth_year is not null and (p_birth_year < 1800 or p_birth_year > current_yr) then
    raise exception 'Năm sinh không hợp lệ';
  end if;
  if p_death_year is not null and (p_death_year < 1800 or p_death_year > current_yr) then
    raise exception 'Năm mất không hợp lệ';
  end if;
  if p_birth_year is not null and p_death_year is not null and p_death_year < p_birth_year then
    raise exception 'Năm mất phải lớn hơn hoặc bằng năm sinh';
  end if;
  if p_death_year is null and (p_lunar_day is not null or p_lunar_month is not null) then
    raise exception 'Memorial date requires a deceased member';
  end if;
  if p_id is not null and not exists (select 1 from public.family_members where id = p_id and owner_id = owner) then
    raise exception 'Member not found';
  end if;
  if p_father_id = saved_id or p_mother_id = saved_id or p_spouse_id = saved_id then
    raise exception 'Không thể tự chọn chính mình làm cha, mẹ hoặc vợ/chồng';
  end if;
  if p_father_id is not null and p_mother_id is not null and p_father_id = p_mother_id then
    raise exception 'Cha và mẹ không thể là cùng một người';
  end if;

  -- 1. Kiểm tra tuổi cha/mẹ lớn hơn con ít nhất 12 năm
  if p_birth_year is not null then
    if p_father_id is not null then
      select birth_year into father_birth
      from public.family_members
      where id = p_father_id and owner_id = owner;

      if father_birth is not null and (p_birth_year - father_birth) < 12 then
        raise exception 'Tuổi của cha phải lớn hơn con ít nhất 12 năm';
      end if;
    end if;

    if p_mother_id is not null then
      select birth_year into mother_birth
      from public.family_members
      where id = p_mother_id and owner_id = owner;

      if mother_birth is not null and (p_birth_year - mother_birth) < 12 then
        raise exception 'Tuổi của mẹ phải lớn hơn con ít nhất 12 năm';
      end if;
    end if;

    if p_id is not null and exists (
      select 1
      from public.family_members
      where owner_id = owner
        and (father_id = saved_id or mother_id = saved_id)
        and birth_year is not null
        and (birth_year - p_birth_year) < 12
    ) then
      raise exception 'Tuổi của cha/mẹ phải lớn hơn con ít nhất 12 năm';
    end if;
  end if;

  -- 2. Chặn vòng lặp tổ tiên: saved_id không được là tổ tiên của p_father_id hoặc p_mother_id
  if p_father_id is not null or p_mother_id is not null then
    with recursive ancestors as (
      select id, father_id, mother_id
      from public.family_members
      where owner_id = owner
        and id in (p_father_id, p_mother_id)
        and id is not null
      union
      select fm.id, fm.father_id, fm.mother_id
      from public.family_members fm
      join ancestors a on fm.id = a.father_id or fm.id = a.mother_id
      where fm.owner_id = owner
    )
    select exists (select 1 from ancestors where id = saved_id) into has_cycle;

    if has_cycle then
      raise exception 'Phát hiện vòng lặp tổ tiên: không thể gắn người đang là tổ tiên làm con';
    end if;
  end if;

  insert into public.family_members (
    id, owner_id, name, role, generation, birth_year, death_year,
    southern_rank, father_id, mother_id, spouse_id
  )
  values (
    saved_id, owner, trim(p_name), coalesce(nullif(trim(p_role), ''), 'Thành viên'), p_generation,
    p_birth_year, p_death_year, nullif(trim(p_southern_rank), ''), p_father_id, p_mother_id, p_spouse_id
  )
  on conflict (id) do update set
    name = excluded.name,
    role = excluded.role,
    generation = excluded.generation,
    birth_year = excluded.birth_year,
    death_year = excluded.death_year,
    southern_rank = excluded.southern_rank,
    father_id = excluded.father_id,
    mother_id = excluded.mother_id,
    spouse_id = excluded.spouse_id;

  update public.family_members
    set spouse_id = null
    where owner_id = owner and spouse_id = saved_id and id is distinct from p_spouse_id;

  if p_spouse_id is not null then
    update public.family_members
      set spouse_id = null
      where owner_id = owner and spouse_id = p_spouse_id and id <> saved_id;
    update public.family_members
      set spouse_id = saved_id
      where owner_id = owner and id = p_spouse_id;
  end if;

  if p_death_year is null then
    delete from public.deceased_profiles where member_id = saved_id and owner_id = owner;
  else
    insert into public.deceased_profiles (
      member_id, owner_id, lunar_day, lunar_month, default_worship_time,
      honorific, portrait_url, biography, grave_location, grave_map_url
    )
    values (
      saved_id, owner, p_lunar_day, p_lunar_month, coalesce(p_worship_time, '10:00'),
      nullif(trim(p_honorific), ''),
      nullif(trim(p_portrait_url), ''),
      coalesce(trim(p_biography), ''),
      coalesce(trim(p_grave_location), ''),
      nullif(trim(p_grave_map_url), '')
    )
    on conflict (member_id) do update set
      lunar_day = excluded.lunar_day,
      lunar_month = excluded.lunar_month,
      default_worship_time = excluded.default_worship_time,
      honorific = excluded.honorific,
      portrait_url = excluded.portrait_url,
      biography = excluded.biography,
      grave_location = excluded.grave_location,
      grave_map_url = excluded.grave_map_url;
  end if;

  -- Omitted calendar fields preserve S2-03 data when an older client saves a profile.
  if p_death_year is not null and (p_death_lunar_year is not null or p_death_lunar_leap is not null
      or p_leap_policy is not null or p_eve_worship_time is not null) then
    if not exists (select 1 from pg_attribute where attrelid='public.deceased_profiles'::regclass
        and attname='death_lunar_year' and not attisdropped) then
      raise exception 'Cần chạy migration S2-03 trước khi lưu cấu hình lịch giỗ.';
    end if;
    execute 'update public.deceased_profiles set death_lunar_year=$1,
      death_lunar_leap=coalesce($2,death_lunar_leap), leap_policy=coalesce($3,leap_policy),
      eve_worship_time=coalesce($4,eve_worship_time) where member_id=$5 and owner_id=$6'
    using p_death_lunar_year,p_death_lunar_leap,p_leap_policy,p_eve_worship_time,saved_id,owner;
  end if;

  delete from public.favorite_foods where member_id = saved_id and owner_id = owner;
  foreach food in array coalesce(p_favorite_foods, array[]::text[]) loop
    if length(trim(food)) between 1 and 100 then
      insert into public.favorite_foods (member_id, owner_id, name)
      values (saved_id, owner, trim(food))
      on conflict do nothing;
    end if;
  end loop;

  return saved_id;
end;
$$;

create or replace function public.set_deceased_hidden(
  p_member_id uuid,
  p_hidden boolean
)
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := private.hh_family_owner(true);
begin
  if owner is null then raise exception 'Authentication required'; end if;

  update public.deceased_profiles
  set is_hidden = coalesce(p_hidden, false)
  where member_id = p_member_id and owner_id = owner;

  if not found then
    raise exception 'Không tìm thấy hồ sơ người quá cố.';
  end if;
end;
$$;

create or replace function public.seed_mvp_family()
returns void
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := private.hh_family_owner(true);
  ancestor uuid := gen_random_uuid();
  sen uuid := gen_random_uuid();
  hai uuid := gen_random_uuid();
  mai uuid := gen_random_uuid();
  ba uuid := gen_random_uuid();
  tu uuid := gen_random_uuid();
  lien uuid := gen_random_uuid();
  khang uuid := gen_random_uuid();
  phong uuid := gen_random_uuid();
  huong uuid := gen_random_uuid();
  bao uuid := gen_random_uuid();
begin
  if owner is null then raise exception 'Authentication required'; end if;
  perform pg_advisory_xact_lock(hashtextextended(owner::text, 0));
  if exists (select 1 from public.family_members where owner_id = owner) then return; end if;

  insert into public.family_members (id, owner_id, name, role, generation, birth_year, death_year, southern_rank, father_id, mother_id) values
    (ancestor, owner, 'Đoàn Văn An', 'Thủy tổ', 1, 1918, 1996, null, null, null),
    (sen, owner, 'Nguyễn Thị Sen', 'Thủy tổ', 1, 1922, 2004, null, null, null),
    (hai, owner, 'Đoàn Văn Hải', 'Trưởng nam', 2, 1945, 2019, 'Hai', ancestor, sen),
    (mai, owner, 'Lê Thị Mai', 'Hôn phối', 2, 1948, null, null, null, null),
    (ba, owner, 'Đoàn Thị Ba', 'Trưởng nữ', 2, 1950, null, 'Ba', ancestor, sen),
    (tu, owner, 'Đoàn Văn Tư', 'Thứ nam', 2, 1954, null, 'Tư', ancestor, sen),
    (lien, owner, 'Phạm Thị Liên', 'Hôn phối', 2, 1956, null, null, null, null),
    (khang, owner, 'Đoàn Minh Khang', 'Con trưởng', 3, 1974, null, 'Hai', hai, mai),
    (phong, owner, 'Đoàn Tấn Phong', 'Thành viên', 4, 1998, null, null, khang, null),
    (huong, owner, 'Đoàn Thu Hương', 'Thành viên', 4, 2001, null, null, khang, null),
    (bao, owner, 'Đoàn Gia Bảo', 'Thành viên', 3, 2005, null, null, tu, lien);

  update public.family_members set spouse_id = case id
    when ancestor then sen when sen then ancestor
    when hai then mai when mai then hai
    when tu then lien when lien then tu
    else null end
  where owner_id = owner and id in (ancestor, sen, hai, mai, tu, lien);

  insert into public.deceased_profiles (member_id, owner_id, lunar_day, lunar_month, default_worship_time) values
    (ancestor, owner, null, null, '10:00'),
    (sen, owner, 26, 9, '10:00'),
    (hai, owner, null, null, '10:00');

  insert into public.favorite_foods (member_id, owner_id, name) values
    (ancestor, owner, 'Bánh tét'),
    (sen, owner, 'Chè trôi nước'),
    (hai, owner, 'Canh khổ qua');
end;
$$;

revoke all on function public.save_family_member(uuid,text,text,smallint,smallint,smallint,text,uuid,uuid,uuid,smallint,smallint,time,text[],text,text,text,text,text,smallint,boolean,text,time), public.set_deceased_hidden(uuid,boolean), public.seed_mvp_family() from public;
grant execute on function public.save_family_member(uuid,text,text,smallint,smallint,smallint,text,uuid,uuid,uuid,smallint,smallint,time,text[],text,text,text,text,text,smallint,boolean,text,time), public.set_deceased_hidden(uuid,boolean), public.seed_mvp_family() to authenticated;

-- Keep the family filter visible to the planner; fixed helpers become initPlans.
alter policy family_members_select on public.family_members using (owner_id=(select private.hh_family_owner(false)) and ((select private.hh_is_admin()) or private.hh_can_read_member(id)));
alter policy deceased_profiles_select on public.deceased_profiles using (owner_id=(select private.hh_family_owner(false)) and (not is_hidden or (select private.hh_is_admin())));
alter policy favorite_foods_select on public.favorite_foods using (owner_id=(select private.hh_family_owner(false)) and ((select private.hh_is_admin()) or private.hh_can_read_member(member_id)));

-- Retries preserve existing roles/locks and never move an account between families.
create or replace function public.add_family_account(p_user_id uuid, p_role text default 'Member') returns void
language plpgsql security definer set search_path='' as $$
declare owner uuid := private.hh_family_owner(true);
begin
  perform pg_advisory_xact_lock(hashtextextended(owner::text,20261208));
  perform private.hh_family_owner(true);
  if p_role is null or p_role not in ('Admin','Member') then raise exception 'Vai trò không hợp lệ.'; end if;
  if exists(select 1 from public.family_accounts where user_id=p_user_id and family_owner_id=owner) then return; end if;
  if exists(select 1 from public.family_accounts where user_id=p_user_id) then raise exception 'Tài khoản đã được cấp quyền gia đình.'; end if;
  insert into public.family_accounts(user_id,family_owner_id,role) values(p_user_id,owner,p_role);
end;
$$;
commit;
