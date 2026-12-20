-- Hương Hỏa v2 — Migration 03: Genealogy Marriages, Deceased Profiles & Favorite Foods
CREATE TABLE IF NOT EXISTS public.family_marriages (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  partner_a_id   uuid NOT NULL,
  partner_b_id   uuid NOT NULL,
  marriage_order smallint NOT NULL DEFAULT 1 CHECK (marriage_order >= 1),
  status         text NOT NULL DEFAULT 'married' CHECK (status IN ('married', 'widowed', 'divorced')),
  start_year     smallint,
  notes          text DEFAULT '',
  created_at     timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT family_marriages_a_fk FOREIGN KEY (partner_a_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE CASCADE,
  CONSTRAINT family_marriages_b_fk FOREIGN KEY (partner_b_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE CASCADE,
  CONSTRAINT family_marriages_ordered CHECK (partner_a_id < partner_b_id),
  CONSTRAINT family_marriages_uniq UNIQUE (family_id, partner_a_id, partner_b_id)
);

CREATE TABLE IF NOT EXISTS public.deceased_profiles (
  member_id           uuid PRIMARY KEY,
  family_id           uuid NOT NULL,
  death_lunar_day     smallint NOT NULL CHECK (death_lunar_day BETWEEN 1 AND 30),
  death_lunar_month   smallint NOT NULL CHECK (death_lunar_month BETWEEN 1 AND 12),
  death_lunar_year    smallint CHECK (death_lunar_year IS NULL OR death_lunar_year BETWEEN 1800 AND 2199),
  death_lunar_is_leap boolean NOT NULL DEFAULT false,
  leap_month_policy   text NOT NULL DEFAULT 'regular' CHECK (leap_month_policy IN ('regular', 'leap', 'both')),
  eve_worship_time    time NOT NULL DEFAULT '17:00',
  main_worship_time   time NOT NULL DEFAULT '10:00',
  portrait_path       text,
  biography           text NOT NULL DEFAULT '',
  grave_location      text NOT NULL DEFAULT '',
  grave_lat           double precision,
  grave_lng           double precision,
  grave_map_url       text CHECK (grave_map_url IS NULL OR grave_map_url ~ '^https?://'),
  ritual_notes        text NOT NULL DEFAULT '',
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT deceased_profiles_member_fk FOREIGN KEY (member_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE CASCADE,
  CONSTRAINT deceased_profiles_leap_rule CHECK (death_lunar_is_leap = true OR leap_month_policy = 'regular')
);

CREATE INDEX IF NOT EXISTS deceased_profiles_family_idx ON public.deceased_profiles(family_id);

CREATE TABLE IF NOT EXISTS public.member_favorite_foods (
  id        uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id uuid NOT NULL,
  member_id uuid NOT NULL,
  food_name text NOT NULL CHECK (char_length(btrim(food_name)) BETWEEN 1 AND 100),
  category  text NOT NULL DEFAULT 'savory' CHECK (category IN ('savory', 'soup', 'dessert', 'drink', 'fruit', 'other')),
  notes     text DEFAULT '',
  CONSTRAINT member_favorite_foods_member_fk FOREIGN KEY (member_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE CASCADE
);

CREATE UNIQUE INDEX IF NOT EXISTS member_favorite_foods_uniq_idx ON public.member_favorite_foods(member_id, lower(food_name));
