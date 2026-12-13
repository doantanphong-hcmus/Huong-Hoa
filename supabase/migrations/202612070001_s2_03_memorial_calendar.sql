begin;
-- S2-03: configuration is saved atomically with the member; preserve S2-05 rules.
alter table public.deceased_profiles
  add column if not exists death_lunar_year smallint check (death_lunar_year between 1800 and 2199),
  add column if not exists death_lunar_leap boolean not null default false,
  add column if not exists leap_policy text not null default 'regular' check (leap_policy in ('regular','leap','both')),
  add column if not exists eve_worship_time time not null default '17:00';
-- Do not infer lunar death years from Gregorian years for existing records.
drop function if exists public.save_family_member(uuid, text, text, smallint, smallint, smallint, text,
  uuid, uuid, uuid, smallint, smallint, time, text[],
  text, text, text, text, text);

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
  owner uuid;
  saved_id uuid := coalesce(p_id, gen_random_uuid());
  current_yr int := extract(year from current_date)::int;
  food text;
  father_birth smallint;
  mother_birth smallint;
  has_cycle boolean;
begin
  -- Keep S2-02 authorization and shared ownership if it has already been installed.
  if to_regprocedure('private.hh_family_owner(boolean)') is not null then
    owner := private.hh_family_owner(true);
  else
    owner := auth.uid();
  end if;
  if coalesce(p_worship_time,'10:00') >= '24:00'::time or coalesce(p_eve_worship_time,'17:00') >= '24:00'::time then
    raise exception 'Giờ cúng không hợp lệ';
  end if;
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
  if p_death_year is null and (p_lunar_day is not null or p_lunar_month is not null or p_death_lunar_year is not null or coalesce(p_death_lunar_leap,false)) then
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
      honorific, portrait_url, biography, grave_location, grave_map_url,
      death_lunar_year, death_lunar_leap, leap_policy, eve_worship_time
    )
    values (
      saved_id, owner, p_lunar_day, p_lunar_month, coalesce(p_worship_time, '10:00'),
      nullif(trim(p_honorific), ''),
      nullif(trim(p_portrait_url), ''),
      coalesce(trim(p_biography), ''),
      coalesce(trim(p_grave_location), ''),
      nullif(trim(p_grave_map_url), ''),
      p_death_lunar_year, coalesce(p_death_lunar_leap, false), coalesce(p_leap_policy, 'regular'), coalesce(p_eve_worship_time, '17:00')
    )
    on conflict (member_id) do update set
      lunar_day = excluded.lunar_day,
      lunar_month = excluded.lunar_month,
      default_worship_time = excluded.default_worship_time,
      honorific = excluded.honorific,
      portrait_url = excluded.portrait_url,
      biography = excluded.biography,
      grave_location = excluded.grave_location,
      grave_map_url = excluded.grave_map_url,
      death_lunar_year = case when p_death_lunar_year is null and p_death_lunar_leap is null and p_leap_policy is null and p_eve_worship_time is null then public.deceased_profiles.death_lunar_year else excluded.death_lunar_year end,
      death_lunar_leap = case when p_death_lunar_year is null and p_death_lunar_leap is null and p_leap_policy is null and p_eve_worship_time is null then public.deceased_profiles.death_lunar_leap else excluded.death_lunar_leap end,
      leap_policy = case when p_death_lunar_year is null and p_death_lunar_leap is null and p_leap_policy is null and p_eve_worship_time is null then public.deceased_profiles.leap_policy else excluded.leap_policy end,
      eve_worship_time = case when p_death_lunar_year is null and p_death_lunar_leap is null and p_leap_policy is null and p_eve_worship_time is null then public.deceased_profiles.eve_worship_time else excluded.eve_worship_time end;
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

revoke all on function public.save_family_member(
  uuid, text, text, smallint, smallint, smallint, text,
  uuid, uuid, uuid, smallint, smallint, time, text[],
  text, text, text, text, text, smallint, boolean, text, time
) from public;
grant execute on function public.save_family_member(
  uuid, text, text, smallint, smallint, smallint, text,
  uuid, uuid, uuid, smallint, smallint, time, text[],
  text, text, text, text, text, smallint, boolean, text, time
) to authenticated;

commit;
