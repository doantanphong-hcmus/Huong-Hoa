-- Hương Hỏa v2 — Migration 05: Task Templates, Checklist & RSVP Links
CREATE TABLE IF NOT EXISTS public.task_templates (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      uuid REFERENCES public.families(id) ON DELETE CASCADE,
  region_dialect text NOT NULL DEFAULT 'all' CHECK (region_dialect IN ('all', 'north', 'central', 'south')),
  name           text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  items          jsonb NOT NULL CHECK (jsonb_typeof(items) = 'array'),
  created_at     timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.memorial_tasks (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id     uuid NOT NULL,
  family_id    uuid NOT NULL,
  title        text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 1 AND 140),
  description  text DEFAULT '',
  category     text NOT NULL DEFAULT 'other' CHECK (category IN ('altar', 'market', 'cooking', 'logistics', 'cleanup', 'other')),
  status       text NOT NULL DEFAULT 'todo' CHECK (status IN ('todo', 'in_progress', 'done')),
  due_date     date,
  assigned_to  uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  completed_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  completed_at timestamptz,
  sort_order   integer NOT NULL DEFAULT 0,
  created_by   uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at   timestamptz NOT NULL DEFAULT now(),
  updated_at   timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memorial_tasks_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS memorial_tasks_event_idx ON public.memorial_tasks(event_id, sort_order, created_at);
CREATE INDEX IF NOT EXISTS memorial_tasks_assignee_idx ON public.memorial_tasks(family_id, assigned_to, status);

CREATE TABLE IF NOT EXISTS public.memorial_task_assignees (
  task_id     uuid NOT NULL REFERENCES public.memorial_tasks(id) ON DELETE CASCADE,
  family_id   uuid NOT NULL,
  user_id     uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  assigned_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (task_id, user_id)
);

CREATE INDEX IF NOT EXISTS memorial_task_assignees_user_idx ON public.memorial_task_assignees(family_id, user_id);

CREATE TABLE IF NOT EXISTS public.memorial_invite_links (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id             uuid NOT NULL,
  family_id            uuid NOT NULL,
  token_hash           text NOT NULL UNIQUE,
  label                text DEFAULT 'Mời qua Zalo dòng họ',
  allow_rsvp           boolean NOT NULL DEFAULT true,
  allow_tribute        boolean NOT NULL DEFAULT true,
  show_contribution_qr boolean NOT NULL DEFAULT false,
  expires_at           timestamptz NOT NULL,
  revoked_at           timestamptz,
  created_by           uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memorial_invite_links_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE CASCADE
);

CREATE TABLE IF NOT EXISTS public.memorial_rsvps (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id               uuid NOT NULL,
  family_id              uuid NOT NULL,
  user_id                uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  household_name         text NOT NULL CHECK (char_length(btrim(household_name)) BETWEEN 1 AND 100),
  contact_phone          text,
  rsvp_status            text NOT NULL DEFAULT 'pending' CHECK (rsvp_status IN ('pending', 'confirmed', 'maybe', 'declined')),
  guest_count            smallint,
  remote_tribute_message text CHECK (remote_tribute_message IS NULL OR char_length(remote_tribute_message) <= 500),
  responded_via          text NOT NULL DEFAULT 'admin_manual' CHECK (responded_via IN ('in_app', 'guest_link', 'admin_manual')),
  invite_link_id         uuid REFERENCES public.memorial_invite_links(id) ON DELETE SET NULL,
  responded_at           timestamptz,
  updated_at             timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memorial_rsvps_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE CASCADE,
  CONSTRAINT memorial_rsvps_guest_count_rule CHECK (
    (rsvp_status = 'confirmed' AND guest_count BETWEEN 1 AND 50)
    OR (rsvp_status <> 'confirmed' AND (guest_count IS NULL OR guest_count >= 0))
  )
);

CREATE INDEX IF NOT EXISTS memorial_rsvps_event_idx ON public.memorial_rsvps(event_id, rsvp_status);
