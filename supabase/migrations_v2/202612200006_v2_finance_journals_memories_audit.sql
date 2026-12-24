-- Hương Hỏa v2 — Migration 06: Finances, Journals, Memories, Notifications, Audit & Entitlements View
CREATE TABLE IF NOT EXISTS public.memorial_finances (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  event_id       uuid,
  entry_type     text NOT NULL CHECK (entry_type IN ('contribution', 'expense')),
  category       text NOT NULL,
  title          text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 160),
  amount_vnd     bigint NOT NULL CHECK (amount_vnd > 0),
  actor_name     text NOT NULL CHECK (char_length(btrim(actor_name)) BETWEEN 1 AND 120),
  actor_user_id  uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  payment_method text NOT NULL DEFAULT 'cash' CHECK (payment_method IN ('cash', 'bank_transfer', 'in_kind')),
  receipt_path   text,
  note           text DEFAULT '',
  occurred_at    date NOT NULL DEFAULT current_date,
  recorded_by    uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memorial_finances_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE RESTRICT
);

CREATE INDEX IF NOT EXISTS memorial_finances_family_idx ON public.memorial_finances(family_id, occurred_at DESC);
CREATE INDEX IF NOT EXISTS memorial_finances_event_idx ON public.memorial_finances(event_id) WHERE event_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.memorial_journals (
  id                           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id                     uuid NOT NULL UNIQUE,
  family_id                    uuid NOT NULL,
  author_id                    uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  summary                      text NOT NULL CHECK (char_length(btrim(summary)) BETWEEN 1 AND 3000),
  lessons_learned              text NOT NULL DEFAULT '',
  leftover_notes               text NOT NULL DEFAULT '',
  recommended_trays_next_year  smallint CHECK (recommended_trays_next_year IS NULL OR recommended_trays_next_year >= 0),
  is_sealed                    boolean NOT NULL DEFAULT false,
  created_at                   timestamptz NOT NULL DEFAULT now(),
  updated_at                   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memorial_journals_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE RESTRICT
);

CREATE TABLE IF NOT EXISTS public.family_memories (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  event_id    uuid,
  author_id   uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  author_name text NOT NULL CHECK (char_length(btrim(author_name)) BETWEEN 1 AND 120),
  title       text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 140),
  content     text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 2000),
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_memories_id_family_uniq UNIQUE (id, family_id),
  CONSTRAINT family_memories_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS family_memories_family_created_idx ON public.family_memories(family_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.family_memory_media (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_id    uuid NOT NULL,
  family_id    uuid NOT NULL,
  uploader_id  uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  kind         text NOT NULL CHECK (kind IN ('image', 'video', 'audio')),
  storage_path text NOT NULL,
  mime_type    text NOT NULL,
  size_bytes   bigint NOT NULL CHECK (size_bytes > 0),
  sort_order   smallint NOT NULL DEFAULT 0,
  created_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_memory_media_memory_fk FOREIGN KEY (memory_id, family_id) REFERENCES public.family_memories(id, family_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS family_memory_media_family_idx ON public.family_memory_media(family_id);

CREATE TABLE IF NOT EXISTS public.family_memory_likes (
  memory_id  uuid NOT NULL,
  family_id  uuid NOT NULL,
  user_id    uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (memory_id, user_id),
  CONSTRAINT family_memory_likes_memory_fk FOREIGN KEY (memory_id, family_id) REFERENCES public.family_memories(id, family_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.family_memory_comments (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  memory_id  uuid NOT NULL,
  family_id  uuid NOT NULL,
  author_id  uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  content    text NOT NULL CHECK (char_length(btrim(content)) BETWEEN 1 AND 500),
  created_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_memory_comments_memory_fk FOREIGN KEY (memory_id, family_id) REFERENCES public.family_memories(id, family_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS family_memory_comments_memory_idx ON public.family_memory_comments(memory_id, created_at);

CREATE TABLE IF NOT EXISTS public.notifications (
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  family_id  uuid REFERENCES public.families(id) ON DELETE CASCADE,
  type       text NOT NULL,
  title      text NOT NULL,
  body       text NOT NULL,
  link_path  text,
  is_read    boolean NOT NULL DEFAULT false,
  read_at    timestamptz,
  created_at timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS notifications_user_unread_idx ON public.notifications(user_id, is_read, created_at DESC);

CREATE TABLE IF NOT EXISTS public.audit_logs (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id     uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  actor_user_id uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  action        text NOT NULL,
  target_type   text NOT NULL,
  target_id     text NOT NULL,
  before_data   jsonb,
  after_data    jsonb,
  ip_address    inet,
  created_at    timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS audit_logs_family_created_idx ON public.audit_logs(family_id, created_at DESC);

CREATE OR REPLACE VIEW public.v_family_entitlements AS
SELECT
  fs.family_id,
  fs.plan_code,
  pc.name AS plan_name,
  fs.status,
  pc.seat_limit AS base_seat_limit,
  CASE WHEN pc.seat_limit IS NULL THEN NULL ELSE pc.seat_limit + fs.extra_seats END AS effective_seat_limit,
  (SELECT count(*)::int FROM public.family_memberships fm WHERE fm.family_id = fs.family_id AND fm.status = 'active') AS used_active_seats,
  pc.profile_limit AS effective_profile_limit,
  (SELECT count(*)::int FROM public.family_members m WHERE m.family_id = fs.family_id AND m.deleted_at IS NULL) AS used_profiles,
  (pc.storage_mb_limit + fs.extra_storage_mb) AS effective_storage_mb,
  COALESCE((SELECT ceil(sum(fmm.size_bytes) / 1048576.0)::int FROM public.family_memory_media fmm WHERE fmm.family_id = fs.family_id), 0) AS used_storage_mb,
  pc.features,
  fs.current_period_start,
  fs.current_period_end,
  fs.grace_period_end,
  (fs.status = 'downgraded') AS is_downgraded
FROM public.family_subscriptions fs
JOIN public.plan_catalog pc ON pc.code = fs.plan_code;
