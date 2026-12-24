-- Hương Hỏa v2 — Migration 01: Identity, Families & Multi-Role Memberships
CREATE SCHEMA IF NOT EXISTS private;

CREATE TABLE IF NOT EXISTS public.user_profiles (
  id                uuid PRIMARY KEY,
  email             text NOT NULL UNIQUE,
  full_name         text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 1 AND 120),
  phone             text,
  avatar_path       text,
  ui_preferences    jsonb NOT NULL DEFAULT '{"elderlyMode": false, "highContrast": false}'::jsonb,
  email_verified_at timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.families (
  id                      uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  slug                    text NOT NULL UNIQUE CHECK (slug ~ '^[a-z0-9]+(?:-[a-z0-9]+)*$'),
  name                    text NOT NULL CHECK (char_length(btrim(name)) BETWEEN 2 AND 120),
  lineage_name            text,
  hometown                text,
  region_dialect          text NOT NULL DEFAULT 'south' CHECK (region_dialect IN ('north', 'central', 'south')),
  ancestral_house_name    text,
  ancestral_house_lat     double precision,
  ancestral_house_lng     double precision,
  default_guests_per_tray smallint NOT NULL DEFAULT 10 CHECK (default_guests_per_tray BETWEEN 4 AND 12),
  owner_user_id           uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  archived_at             timestamptz,
  created_at              timestamptz NOT NULL DEFAULT now(),
  updated_at              timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.families ADD COLUMN IF NOT EXISTS avatar_url text;
ALTER TABLE public.families DROP COLUMN IF EXISTS ancestral_house_address;

CREATE TABLE IF NOT EXISTS public.family_members (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id       uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  full_name       text NOT NULL CHECK (char_length(btrim(full_name)) BETWEEN 2 AND 100 AND full_name !~ '[0-9]'),
  nickname        text,
  honorific       text,
  gender          text NOT NULL CHECK (gender IN ('male', 'female')),
  generation      smallint NOT NULL CHECK (generation BETWEEN 1 AND 20),
  southern_rank   text,
  birth_date      date,
  birth_year      smallint CHECK (birth_year IS NULL OR birth_year BETWEEN 1500 AND 2199),
  is_birth_lunar  boolean NOT NULL DEFAULT false,
  death_date      date,
  death_year      smallint CHECK (death_year IS NULL OR death_year BETWEEN 1500 AND 2199),
  is_deceased     boolean NOT NULL DEFAULT false,
  father_id       uuid,
  mother_id       uuid,
  is_hidden       boolean NOT NULL DEFAULT false,
  deleted_at      timestamptz,
  created_by      uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_members_id_family_uniq UNIQUE (id, family_id),
  CONSTRAINT family_members_father_fk FOREIGN KEY (father_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE SET NULL,
  CONSTRAINT family_members_mother_fk FOREIGN KEY (mother_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE SET NULL,
  CONSTRAINT family_members_no_self_parent CHECK (father_id IS DISTINCT FROM id AND mother_id IS DISTINCT FROM id),
  CONSTRAINT family_members_distinct_parents CHECK (father_id IS NULL OR mother_id IS NULL OR father_id <> mother_id),
  CONSTRAINT family_members_year_order CHECK (death_year IS NULL OR birth_year IS NULL OR death_year >= birth_year),
  CONSTRAINT family_members_date_order CHECK (death_date IS NULL OR birth_date IS NULL OR death_date > birth_date)
);

CREATE INDEX IF NOT EXISTS family_members_family_gen_idx ON public.family_members(family_id, generation) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS family_members_father_idx ON public.family_members(family_id, father_id) WHERE father_id IS NOT NULL;
CREATE INDEX IF NOT EXISTS family_members_mother_idx ON public.family_members(family_id, mother_id) WHERE mother_id IS NOT NULL;

CREATE TABLE IF NOT EXISTS public.family_memberships (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id   uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  user_id     uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  member_id   uuid,
  role        text NOT NULL DEFAULT 'member' CHECK (role IN ('owner', 'admin', 'treasurer', 'editor', 'member')),
  status      text NOT NULL DEFAULT 'active' CHECK (status IN ('active', 'locked', 'removed')),
  invited_by  uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  joined_at   timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_memberships_family_user_uniq UNIQUE (family_id, user_id),
  CONSTRAINT family_memberships_member_fk FOREIGN KEY (member_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE SET NULL
);

CREATE INDEX IF NOT EXISTS family_memberships_user_idx ON public.family_memberships(user_id, status);
CREATE INDEX IF NOT EXISTS family_memberships_family_active_idx ON public.family_memberships(family_id, role) WHERE status = 'active';

CREATE TABLE IF NOT EXISTS public.family_invitations (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id        uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  invite_type      text NOT NULL CHECK (invite_type IN ('email_link', 'join_code', 'temp_password')),
  email            text,
  target_role      text NOT NULL DEFAULT 'member' CHECK (target_role IN ('admin', 'treasurer', 'editor', 'member')),
  target_member_id uuid,
  display_code     text,
  token_hash       text NOT NULL UNIQUE,
  require_approval boolean NOT NULL DEFAULT false,
  max_uses         integer NOT NULL DEFAULT 1 CHECK (max_uses >= 1),
  used_count       integer NOT NULL DEFAULT 0 CHECK (used_count >= 0),
  expires_at       timestamptz NOT NULL,
  revoked_at       timestamptz,
  created_by       uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at       timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_invitations_member_fk FOREIGN KEY (target_member_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE SET NULL
);

ALTER TABLE public.family_invitations ADD COLUMN IF NOT EXISTS display_code text;

CREATE INDEX IF NOT EXISTS family_invitations_family_idx ON public.family_invitations(family_id, expires_at);

CREATE TABLE IF NOT EXISTS private.revoked_sessions (
  session_id uuid PRIMARY KEY,
  user_id    uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE CASCADE,
  revoked_at timestamptz NOT NULL DEFAULT now(),
  expires_at timestamptz NOT NULL
);

CREATE INDEX IF NOT EXISTS revoked_sessions_expires_idx ON private.revoked_sessions(expires_at);
