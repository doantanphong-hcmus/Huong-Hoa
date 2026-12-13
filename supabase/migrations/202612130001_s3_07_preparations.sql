-- S3-07: Preparation tasks & guest households scoped by family_owner_id + occasion_key.
begin;

create or replace function private.hh_can_read_family(target_family_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_family_owner_id = private.hh_family_owner(false);
$$;

create or replace function private.hh_is_family_admin(target_family_owner_id uuid)
returns boolean
language sql
stable
security definer
set search_path = ''
as $$
  select target_family_owner_id = private.hh_family_owner(false)
    and private.hh_is_admin();
$$;

revoke all on function private.hh_can_read_family(uuid), private.hh_is_family_admin(uuid) from public, anon, authenticated;
grant execute on function private.hh_can_read_family(uuid), private.hh_is_family_admin(uuid) to authenticated;

create or replace function private.hh_touch_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

create table if not exists public.memorial_tasks (
  id uuid primary key default gen_random_uuid(),
  family_owner_id uuid not null references public.families(id) on delete cascade,
  occasion_key text not null check (char_length(btrim(occasion_key)) between 1 and 160),
  title text not null check (char_length(btrim(title)) between 1 and 120),
  due text not null default '' check (char_length(due) <= 30),
  done boolean not null default false,
  assigned_to uuid references auth.users(id) on delete set null,
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists memorial_tasks_family_occasion_idx
  on public.memorial_tasks(family_owner_id, occasion_key, created_at);

create or replace function private.hh_guard_memorial_task_write()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.assigned_to is not null and not exists (
    select 1
    from public.family_accounts
    where user_id = new.assigned_to
      and family_owner_id = new.family_owner_id
  ) then
    raise exception 'Người được giao việc không thuộc gia đình này.' using errcode = '23514';
  end if;

  if tg_op = 'UPDATE' then
    new.updated_at := now();
    if coalesce(current_setting('role', true), '') in ('authenticated', 'anon')
      and not private.hh_is_family_admin(old.family_owner_id) then
      if old.assigned_to is not null and old.assigned_to <> auth.uid() then
        raise exception 'Bạn chỉ có thể cập nhật trạng thái công việc được giao cho mình.' using errcode = '42501';
      end if;
      if new.id is distinct from old.id
        or new.family_owner_id is distinct from old.family_owner_id
        or new.occasion_key is distinct from old.occasion_key
        or new.title is distinct from old.title
        or new.due is distinct from old.due
        or new.assigned_to is distinct from old.assigned_to
        or new.created_by is distinct from old.created_by
        or new.created_at is distinct from old.created_at then
        raise exception 'Chỉ Admin được chỉnh sửa nội dung công việc.' using errcode = '42501';
      end if;
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists memorial_tasks_guard_write on public.memorial_tasks;
create trigger memorial_tasks_guard_write
  before insert or update on public.memorial_tasks
  for each row execute function private.hh_guard_memorial_task_write();

create table if not exists public.memorial_households (
  id uuid primary key default gen_random_uuid(),
  family_owner_id uuid not null references public.families(id) on delete cascade,
  occasion_key text not null check (char_length(btrim(occasion_key)) between 1 and 160),
  name text not null check (char_length(btrim(name)) between 1 and 100),
  invited boolean not null default false,
  response text not null default '' check (response in ('', 'Chưa trả lời', 'Có về', 'Không về')),
  people integer check (people is null or people between 1 and 50),
  created_by uuid references auth.users(id) on delete set null default auth.uid(),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint memorial_households_people_requires_yes check (
    (response = 'Có về' and people between 1 and 50)
    or (response <> 'Có về' and people is null)
  )
);

create index if not exists memorial_households_family_occasion_idx
  on public.memorial_households(family_owner_id, occasion_key, created_at);

drop trigger if exists memorial_households_touch_updated_at on public.memorial_households;
create trigger memorial_households_touch_updated_at
  before update on public.memorial_households
  for each row execute function private.hh_touch_updated_at();

alter table public.memorial_tasks enable row level security;
revoke all on public.memorial_tasks from public, anon, authenticated;
grant select, insert, update, delete on public.memorial_tasks to authenticated;

drop policy if exists memorial_tasks_select on public.memorial_tasks;
create policy memorial_tasks_select on public.memorial_tasks
  for select to authenticated
  using (family_owner_id = (select private.hh_family_owner(false)) and private.hh_can_read_family(family_owner_id));

drop policy if exists memorial_tasks_admin_insert on public.memorial_tasks;
create policy memorial_tasks_admin_insert on public.memorial_tasks
  for insert to authenticated
  with check (private.hh_is_family_admin(family_owner_id));

drop policy if exists memorial_tasks_admin_update on public.memorial_tasks;
create policy memorial_tasks_admin_update on public.memorial_tasks
  for update to authenticated
  using (private.hh_is_family_admin(family_owner_id))
  with check (private.hh_is_family_admin(family_owner_id));

drop policy if exists memorial_tasks_member_status_update on public.memorial_tasks;
create policy memorial_tasks_member_status_update on public.memorial_tasks
  for update to authenticated
  using (
    private.hh_can_read_family(family_owner_id)
    and (assigned_to is null or assigned_to = auth.uid())
  )
  with check (
    private.hh_can_read_family(family_owner_id)
    and (assigned_to is null or assigned_to = auth.uid())
  );

drop policy if exists memorial_tasks_admin_delete on public.memorial_tasks;
create policy memorial_tasks_admin_delete on public.memorial_tasks
  for delete to authenticated
  using (private.hh_is_family_admin(family_owner_id));

alter table public.memorial_households enable row level security;
revoke all on public.memorial_households from public, anon, authenticated;
grant select, insert, update, delete on public.memorial_households to authenticated;

drop policy if exists memorial_households_select on public.memorial_households;
create policy memorial_households_select on public.memorial_households
  for select to authenticated
  using (family_owner_id = (select private.hh_family_owner(false)) and private.hh_can_read_family(family_owner_id));

drop policy if exists memorial_households_admin_insert on public.memorial_households;
create policy memorial_households_admin_insert on public.memorial_households
  for insert to authenticated
  with check (private.hh_is_family_admin(family_owner_id));

drop policy if exists memorial_households_admin_update on public.memorial_households;
create policy memorial_households_admin_update on public.memorial_households
  for update to authenticated
  using (private.hh_is_family_admin(family_owner_id))
  with check (private.hh_is_family_admin(family_owner_id));

drop policy if exists memorial_households_admin_delete on public.memorial_households;
create policy memorial_households_admin_delete on public.memorial_households
  for delete to authenticated
  using (private.hh_is_family_admin(family_owner_id));

commit;
