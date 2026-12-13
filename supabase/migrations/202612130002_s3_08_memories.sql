-- S3-08: Family memories table, likes, and private Storage bucket 'memories' with family-scoped RLS.
begin;

create table if not exists public.family_memories (
  id uuid primary key default gen_random_uuid(),
  family_owner_id uuid not null references public.families(id) on delete cascade,
  author_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  author_name text not null check (char_length(btrim(author_name)) between 1 and 120),
  occasion_key text not null check (char_length(btrim(occasion_key)) between 1 and 160),
  occasion_title text not null check (char_length(btrim(occasion_title)) between 1 and 160),
  title text not null check (char_length(btrim(title)) between 1 and 140),
  content text not null check (char_length(btrim(content)) between 1 and 2000),
  media jsonb not null default '[]'::jsonb check (jsonb_typeof(media) = 'array'),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists family_memories_family_created_idx
  on public.family_memories(family_owner_id, created_at desc);

create index if not exists family_memories_family_occasion_created_idx
  on public.family_memories(family_owner_id, occasion_key, created_at desc);

create or replace function private.hh_guard_family_memory_update()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  new.updated_at := now();
  if coalesce(current_setting('role', true), '') in ('authenticated', 'anon') then
    if new.id is distinct from old.id
      or new.family_owner_id is distinct from old.family_owner_id
      or new.created_at is distinct from old.created_at
      or (new.author_id is distinct from old.author_id and not private.hh_is_family_admin(old.family_owner_id)) then
      raise exception 'Không thể thay đổi thông tin chủ sở hữu ký ức.' using errcode = '42501';
    end if;
  end if;
  return new;
end;
$$;

drop trigger if exists family_memories_guard_update on public.family_memories;
create trigger family_memories_guard_update
  before update on public.family_memories
  for each row execute function private.hh_guard_family_memory_update();

create table if not exists public.family_memory_likes (
  memory_id uuid not null references public.family_memories(id) on delete cascade,
  family_owner_id uuid not null references public.families(id) on delete cascade,
  user_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
  created_at timestamptz not null default now(),
  primary key (memory_id, user_id)
);

create index if not exists family_memory_likes_family_idx
  on public.family_memory_likes(family_owner_id, memory_id);

alter table public.family_memories enable row level security;
revoke all on public.family_memories from public, anon, authenticated;
grant select, insert, update, delete on public.family_memories to authenticated;

drop policy if exists family_memories_select on public.family_memories;
create policy family_memories_select on public.family_memories
  for select to authenticated
  using (family_owner_id = (select private.hh_family_owner(false)) and private.hh_can_read_family(family_owner_id));

drop policy if exists family_memories_insert on public.family_memories;
create policy family_memories_insert on public.family_memories
  for insert to authenticated
  with check (
    private.hh_can_read_family(family_owner_id)
    and author_id = auth.uid()
  );

drop policy if exists family_memories_update on public.family_memories;
create policy family_memories_update on public.family_memories
  for update to authenticated
  using (
    private.hh_can_read_family(family_owner_id)
    and (author_id = auth.uid() or private.hh_is_family_admin(family_owner_id))
  )
  with check (
    private.hh_can_read_family(family_owner_id)
    and (author_id = auth.uid() or private.hh_is_family_admin(family_owner_id))
  );

drop policy if exists family_memories_delete on public.family_memories;
create policy family_memories_delete on public.family_memories
  for delete to authenticated
  using (
    private.hh_can_read_family(family_owner_id)
    and (author_id = auth.uid() or private.hh_is_family_admin(family_owner_id))
  );

alter table public.family_memory_likes enable row level security;
revoke all on public.family_memory_likes from public, anon, authenticated;
grant select, insert, delete on public.family_memory_likes to authenticated;

drop policy if exists family_memory_likes_select on public.family_memory_likes;
create policy family_memory_likes_select on public.family_memory_likes
  for select to authenticated
  using (family_owner_id = (select private.hh_family_owner(false)) and private.hh_can_read_family(family_owner_id));

drop policy if exists family_memory_likes_insert on public.family_memory_likes;
create policy family_memory_likes_insert on public.family_memory_likes
  for insert to authenticated
  with check (
    private.hh_can_read_family(family_owner_id)
    and user_id = auth.uid()
    and exists (
      select 1
      from public.family_memories m
      where m.id = memory_id
        and m.family_owner_id = family_owner_id
    )
  );

drop policy if exists family_memory_likes_delete on public.family_memory_likes;
create policy family_memory_likes_delete on public.family_memory_likes
  for delete to authenticated
  using (
    private.hh_can_read_family(family_owner_id)
    and user_id = auth.uid()
  );

-- Private Storage bucket 'memories': path layout <family_owner_id>/<author_id>/<filename>
insert into storage.buckets (id, name, public)
values ('memories', 'memories', false)
on conflict (id) do update set public = false;

create or replace function private.hh_memories_family(object_name text, require_write boolean)
returns uuid
language sql
stable
security definer
set search_path = ''
as $$
  select me.family_owner_id
  from public.family_accounts me
  where me.user_id = auth.uid()
    and not me.is_locked
    and not private.hh_session_revoked()
    and split_part(object_name, '/', 1) = me.family_owner_id::text
    and (
      not require_write
      or me.role = 'Admin'
      or split_part(object_name, '/', 2) = auth.uid()::text
    )
  limit 1;
$$;

revoke all on function private.hh_memories_family(text, boolean) from public, anon, authenticated;
grant execute on function private.hh_memories_family(text, boolean) to authenticated;

drop policy if exists memories_family_read on storage.objects;
create policy memories_family_read on storage.objects
  for select to authenticated
  using (bucket_id = 'memories' and private.hh_memories_family(name, false) is not null);

drop policy if exists memories_family_insert on storage.objects;
create policy memories_family_insert on storage.objects
  for insert to authenticated
  with check (
    bucket_id = 'memories'
    and private.hh_memories_family(name, true) is not null
    and split_part(name, '/', 2) = auth.uid()::text
  );

drop policy if exists memories_family_update on storage.objects;
create policy memories_family_update on storage.objects
  for update to authenticated
  using (bucket_id = 'memories' and private.hh_memories_family(name, true) is not null)
  with check (bucket_id = 'memories' and private.hh_memories_family(name, true) is not null);

drop policy if exists memories_family_delete on storage.objects;
create policy memories_family_delete on storage.objects
  for delete to authenticated
  using (bucket_id = 'memories' and private.hh_memories_family(name, true) is not null);

commit;
