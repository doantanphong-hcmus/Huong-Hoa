-- S2-04: Hoàn thiện hồ sơ người quá cố (tôn xưng Nam Bộ, ảnh thờ, tiểu sử, vị trí mộ, ẩn hồ sơ)

alter table public.deceased_profiles
  add column if not exists honorific text,
  add column if not exists portrait_url text,
  add column if not exists biography text not null default '',
  add column if not exists grave_location text not null default '',
  add column if not exists grave_map_url text,
  add column if not exists is_hidden boolean not null default false;

create index if not exists deceased_profiles_owner_hidden_idx
  on public.deceased_profiles(owner_id, is_hidden);

drop function if exists public.save_family_member(
  uuid, text, text, smallint, smallint, smallint, text,
  uuid, uuid, uuid, smallint, smallint, time, text[]
);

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
  p_grave_map_url text default null
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  owner uuid := auth.uid();
  saved_id uuid := coalesce(p_id, gen_random_uuid());
  current_yr int := extract(year from current_date)::int;
  food text;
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
    raise exception 'Self relationship is invalid';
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
  owner uuid := auth.uid();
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

revoke all on function public.save_family_member(
  uuid, text, text, smallint, smallint, smallint, text,
  uuid, uuid, uuid, smallint, smallint, time, text[],
  text, text, text, text, text
) from public;
grant execute on function public.save_family_member(
  uuid, text, text, smallint, smallint, smallint, text,
  uuid, uuid, uuid, smallint, smallint, time, text[],
  text, text, text, text, text
) to authenticated;

revoke all on function public.set_deceased_hidden(uuid, boolean) from public;
grant execute on function public.set_deceased_hidden(uuid, boolean) to authenticated;

-- Storage bucket cho ảnh thờ (mỗi user lưu trong thư mục riêng <owner_id>/...)
insert into storage.buckets (id, name, public)
values ('portraits', 'portraits', true)
on conflict (id) do nothing;

create policy portraits_public_read on storage.objects
  for select to public
  using (bucket_id = 'portraits');

create policy portraits_owner_insert on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portraits' and (storage.foldername(name))[1] = auth.uid()::text);

create policy portraits_owner_update on storage.objects
  for update to authenticated
  using (bucket_id = 'portraits' and (storage.foldername(name))[1] = auth.uid()::text);

create policy portraits_owner_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'portraits' and (storage.foldername(name))[1] = auth.uid()::text);

