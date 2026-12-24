-- Hương Hỏa v2 — Migration 02: SaaS Billing, Catalog, Subscriptions & Orders
CREATE TABLE IF NOT EXISTS public.plan_catalog (
  code             text PRIMARY KEY,
  name             text NOT NULL,
  billing_cycle    text NOT NULL CHECK (billing_cycle IN ('free', 'monthly', 'yearly', 'lifetime')),
  price_vnd        integer NOT NULL CHECK (price_vnd >= 0),
  seat_limit       integer CHECK (seat_limit IS NULL OR seat_limit > 0),
  profile_limit    integer CHECK (profile_limit IS NULL OR profile_limit > 0),
  storage_mb_limit integer NOT NULL CHECK (storage_mb_limit > 0),
  features         jsonb NOT NULL DEFAULT '{}'::jsonb,
  sort_order       smallint NOT NULL DEFAULT 0,
  is_active        boolean NOT NULL DEFAULT true,
  updated_at       timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.addon_catalog (
  code             text PRIMARY KEY,
  name             text NOT NULL,
  addon_type       text NOT NULL CHECK (addon_type IN ('seat', 'storage')),
  unit_amount      integer NOT NULL CHECK (unit_amount > 0),
  yearly_price_vnd integer NOT NULL CHECK (yearly_price_vnd > 0),
  is_active        boolean NOT NULL DEFAULT true
);

CREATE TABLE IF NOT EXISTS public.family_subscriptions (
  id                     uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  family_id              uuid NOT NULL UNIQUE REFERENCES public.families(id) ON DELETE CASCADE,
  plan_code              text NOT NULL REFERENCES public.plan_catalog(code),
  status                 text NOT NULL DEFAULT 'free' CHECK (status IN ('free', 'active', 'grace_period', 'downgraded', 'lifetime')),
  current_period_start   timestamptz,
  current_period_end     timestamptz,
  grace_period_end       timestamptz,
  extra_seats            integer NOT NULL DEFAULT 0 CHECK (extra_seats >= 0),
  extra_storage_mb       integer NOT NULL DEFAULT 0 CHECK (extra_storage_mb >= 0),
  renewal_reminder_stage smallint NOT NULL DEFAULT 0,
  updated_at             timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS family_subscriptions_expiry_idx ON public.family_subscriptions(status, current_period_end);

CREATE SEQUENCE IF NOT EXISTS public.payment_order_code_seq START WITH 100001 INCREMENT BY 1;

CREATE TABLE IF NOT EXISTS public.payment_orders (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  order_code           bigint NOT NULL UNIQUE DEFAULT nextval('public.payment_order_code_seq'),
  public_token         text NOT NULL UNIQUE,
  idempotency_key      text NOT NULL UNIQUE CHECK (char_length(btrim(idempotency_key)) BETWEEN 8 AND 128),
  family_id            uuid NOT NULL REFERENCES public.families(id) ON DELETE CASCADE,
  buyer_user_id        uuid NOT NULL REFERENCES public.user_profiles(id) ON DELETE RESTRICT,
  order_type           text NOT NULL CHECK (order_type IN ('upgrade', 'renewal', 'addon_seat', 'addon_storage', 'lifetime')),
  target_plan_code     text REFERENCES public.plan_catalog(code),
  addon_code           text REFERENCES public.addon_catalog(code),
  quantity             integer NOT NULL DEFAULT 1 CHECK (quantity >= 1),
  subtotal_vnd         integer NOT NULL CHECK (subtotal_vnd > 0),
  proration_credit_vnd integer NOT NULL DEFAULT 0 CHECK (proration_credit_vnd >= 0),
  total_vnd            integer NOT NULL CHECK (total_vnd > 0),
  provider             text NOT NULL CHECK (provider IN ('payos', 'vnpay', 'sepay', 'mock')),
  provider_tx_id       text,
  status               text NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'paid', 'failed', 'expired', 'late_paid_review', 'refunded')),
  checkout_url         text,
  qr_code              text,
  expires_at           timestamptz NOT NULL,
  paid_at              timestamptz,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_orders_family_idx ON public.payment_orders(family_id, created_at DESC);
CREATE INDEX IF NOT EXISTS payment_orders_pending_idx ON public.payment_orders(status, created_at) WHERE status = 'pending';

CREATE TABLE IF NOT EXISTS public.payment_webhook_events (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider          text NOT NULL,
  provider_event_id text,
  order_code        bigint,
  signature_valid   boolean NOT NULL,
  payload           jsonb NOT NULL,
  process_result    text,
  processed_at      timestamptz,
  created_at        timestamptz NOT NULL DEFAULT now()
);

CREATE INDEX IF NOT EXISTS payment_webhook_events_order_idx ON public.payment_webhook_events(order_code, created_at DESC);
