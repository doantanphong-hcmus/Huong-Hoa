-- Hương Hỏa v2 — Migration 04: Memorial Events, Joint Subjects, Menus & Prayer Templates
CREATE TABLE IF NOT EXISTS public.memorial_events (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id            uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  lunar_year           smallint NOT NULL CHECK (lunar_year BETWEEN 1800 AND 2199),
  solar_year           smallint NOT NULL CHECK (solar_year BETWEEN 1800 AND 2199),
  event_type           text NOT NULL CHECK (event_type IN ('individual', 'joint', 'clan_holiday')),
  anniversary_kind     text NOT NULL CHECK (anniversary_kind IN ('tieu_tuong', 'dai_tuong', 'cat_ky', 'hiep_ky', 'holiday')),
  title                text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 160),
  lunar_day            smallint CHECK (lunar_day IS NULL OR lunar_day BETWEEN 1 AND 30),
  lunar_month          smallint CHECK (lunar_month IS NULL OR lunar_month BETWEEN 1 AND 12),
  is_lunar_leap        boolean NOT NULL DEFAULT false,
  eve_solar_date       date NOT NULL,
  main_solar_date      date NOT NULL CHECK (eve_solar_date = main_solar_date - 1),
  eve_time             time NOT NULL DEFAULT '17:00',
  main_time            time NOT NULL DEFAULT '10:00',
  location_name        text,
  location_address     text,
  location_lat         double precision,
  location_lng         double precision,
  status               text NOT NULL DEFAULT 'planned' CHECK (status IN ('planned', 'preparing', 'completed', 'postponed', 'cancelled')),
  status_reason        text,
  offering_trays       smallint NOT NULL DEFAULT 1 CHECK (offering_trays >= 1),
  banquet_trays        smallint NOT NULL DEFAULT 0 CHECK (banquet_trays >= 0),
  estimated_budget_vnd bigint NOT NULL DEFAULT 0 CHECK (estimated_budget_vnd >= 0),
  is_locked_history    boolean NOT NULL DEFAULT false,
  source_event_id      uuid REFERENCES public.memorial_events(id) ON DELETE SET NULL,
  created_by           uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT memorial_events_id_family_uniq UNIQUE (id, family_id)
);

CREATE INDEX IF NOT EXISTS memorial_events_family_solar_idx ON public.memorial_events(family_id, main_solar_date);
CREATE INDEX IF NOT EXISTS memorial_events_family_year_idx ON public.memorial_events(family_id, solar_year);

CREATE TABLE IF NOT EXISTS public.memorial_event_subjects (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id         uuid NOT NULL,
  family_id        uuid NOT NULL,
  member_id        uuid NOT NULL,
  lunar_year       smallint NOT NULL CHECK (lunar_year BETWEEN 1800 AND 2199),
  lunar_month_kind text NOT NULL DEFAULT 'regular' CHECK (lunar_month_kind IN ('regular', 'leap')),
  is_primary       boolean NOT NULL DEFAULT true,
  CONSTRAINT memorial_event_subjects_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE CASCADE,
  CONSTRAINT memorial_event_subjects_member_fk FOREIGN KEY (member_id, family_id) REFERENCES public.family_members(id, family_id) ON DELETE RESTRICT,
  CONSTRAINT memorial_event_subjects_unique_per_year UNIQUE (family_id, member_id, lunar_year, lunar_month_kind)
);

CREATE INDEX IF NOT EXISTS memorial_event_subjects_event_idx ON public.memorial_event_subjects(event_id);

CREATE TABLE IF NOT EXISTS public.memorial_menus (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  event_id           uuid NOT NULL,
  family_id          uuid NOT NULL,
  tray_type          text NOT NULL CHECK (tray_type IN ('offering', 'banquet')),
  dish_name          text NOT NULL CHECK (char_length(btrim(dish_name)) BETWEEN 1 AND 120),
  source_food_id     uuid REFERENCES public.member_favorite_foods(id) ON DELETE SET NULL,
  quantity_note      text DEFAULT '',
  estimated_cost_vnd integer NOT NULL DEFAULT 0 CHECK (estimated_cost_vnd >= 0),
  sort_order         smallint NOT NULL DEFAULT 0,
  CONSTRAINT memorial_menus_event_fk FOREIGN KEY (event_id, family_id) REFERENCES public.memorial_events(id, family_id) ON DELETE CASCADE
);

CREATE INDEX IF NOT EXISTS memorial_menus_event_idx ON public.memorial_menus(event_id, tray_type, sort_order);

CREATE TABLE IF NOT EXISTS public.ritual_prayer_templates (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id      uuid REFERENCES public.families(id) ON DELETE CASCADE,
  ritual_kind    text NOT NULL CHECK (ritual_kind IN ('tien_thuong', 'tieu_tuong', 'dai_tuong', 'cat_ky', 'hiep_ky', 'thanh_minh', 'chap_ma', 'tat_nien')),
  region_dialect text NOT NULL DEFAULT 'all' CHECK (region_dialect IN ('all', 'north', 'central', 'south')),
  title          text NOT NULL CHECK (char_length(btrim(title)) BETWEEN 2 AND 140),
  body_template  text NOT NULL,
  updated_at     timestamptz NOT NULL DEFAULT now()
);
