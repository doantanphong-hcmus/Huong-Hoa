-- S3-01: Payment transactions schema, RLS (service_role only), and atomic idempotent completion RPC.
begin;

create sequence if not exists public.payment_order_code_seq
  as bigint
  start with 100001
  increment by 1;

create table if not exists public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_code bigint not null unique default nextval('public.payment_order_code_seq'),
  idempotency_key text not null unique check (char_length(btrim(idempotency_key)) between 1 and 128),
  provider text not null check (provider in ('payos', 'vnpay', 'sepay', 'mock')),
  provider_tx_id text,
  plan_id text not null check (plan_id in ('small', 'big', 'payg')),
  seat_count int not null default 1 check (seat_count >= 1),
  amount_vnd int not null check (amount_vnd > 0),
  buyer_email text not null check (char_length(btrim(buyer_email)) between 3 and 254),
  buyer_full_name text not null check (char_length(btrim(buyer_full_name)) between 1 and 120),
  family_name text not null check (char_length(btrim(family_name)) between 1 and 120),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'expired', 'refunded')),
  checkout_url text,
  qr_code text,
  webhook_verified boolean not null default false,
  raw_webhook jsonb,
  provisioned_family_id uuid references public.families(id) on delete set null,
  provisioned_user_id uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists payment_transactions_status_idx
  on public.payment_transactions(status, created_at);

create index if not exists payment_transactions_email_idx
  on public.payment_transactions(lower(buyer_email));

drop trigger if exists payment_transactions_touch_updated_at on public.payment_transactions;
create trigger payment_transactions_touch_updated_at
  before update on public.payment_transactions
  for each row execute function private.hh_touch_updated_at();

alter table public.payment_transactions enable row level security;
revoke all on public.payment_transactions from public, anon, authenticated;
revoke all on sequence public.payment_order_code_seq from public, anon, authenticated;
grant select, insert, update, delete on public.payment_transactions to service_role;
grant usage, select on sequence public.payment_order_code_seq to service_role;

drop policy if exists payment_transactions_service_role_all on public.payment_transactions;
create policy payment_transactions_service_role_all on public.payment_transactions
  for all to service_role
  using (true)
  with check (true);

create or replace function public.complete_payment_transaction(
  p_order_code bigint,
  p_user_id uuid,
  p_member_limit int,
  p_provider_tx_id text default null,
  p_raw_webhook jsonb default null,
  p_webhook_verified boolean default true
)
returns table (
  family_id uuid,
  user_id uuid,
  already_provisioned boolean,
  status text
)
language plpgsql
security definer
set search_path = ''
as $$
declare
  tx public.payment_transactions;
  v_family_id uuid;
begin
  select pt.*
  into tx
  from public.payment_transactions as pt
  where pt.order_code = p_order_code
  for update;

  if not found then
    raise exception 'Không tìm thấy đơn thanh toán %.', p_order_code using errcode = 'P0002';
  end if;

  if tx.status = 'paid' and tx.provisioned_family_id is not null then
    return query select tx.provisioned_family_id, tx.provisioned_user_id, true, tx.status;
    return;
  end if;

  if tx.status in ('failed', 'expired', 'refunded') then
    raise exception 'Đơn thanh toán % đang ở trạng thái %.', p_order_code, tx.status using errcode = 'P0001';
  end if;

  v_family_id := public.provision_family(p_user_id, tx.family_name, tx.plan_id, p_member_limit);

  update public.payment_transactions as pt
  set
    status = 'paid',
    provider_tx_id = coalesce(p_provider_tx_id, pt.provider_tx_id),
    webhook_verified = coalesce(p_webhook_verified, pt.webhook_verified),
    raw_webhook = coalesce(p_raw_webhook, pt.raw_webhook),
    provisioned_family_id = v_family_id,
    provisioned_user_id = p_user_id,
    paid_at = coalesce(pt.paid_at, now()),
    updated_at = now()
  where pt.id = tx.id;

  return query select v_family_id, p_user_id, false, 'paid'::text;
end;
$$;

revoke all on function public.complete_payment_transaction(bigint, uuid, int, text, jsonb, boolean) from public, anon, authenticated;
grant execute on function public.complete_payment_transaction(bigint, uuid, int, text, jsonb, boolean) to service_role;

commit;
