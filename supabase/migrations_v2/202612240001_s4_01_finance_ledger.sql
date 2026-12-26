-- S4-01: retain financial history; physical deletion is not a ledger operation.
BEGIN;
ALTER TABLE public.memorial_finances
  ALTER COLUMN amount_vnd DROP NOT NULL,
  ADD COLUMN IF NOT EXISTS in_kind_description text,
  ADD COLUMN IF NOT EXISTS recorded_by_name text NOT NULL DEFAULT '',
  ADD COLUMN IF NOT EXISTS request_id uuid,
  ADD COLUMN IF NOT EXISTS request_payload jsonb,
  ADD COLUMN IF NOT EXISTS version integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS voided_at timestamptz,
  ADD COLUMN IF NOT EXISTS voided_by uuid REFERENCES public.user_profiles(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS void_reason text;

UPDATE public.memorial_finances f SET recorded_by_name = p.full_name
FROM public.user_profiles p WHERE p.id = f.recorded_by AND f.recorded_by_name = '';
UPDATE public.memorial_finances SET in_kind_description = title
WHERE payment_method = 'in_kind' AND in_kind_description IS NULL;

ALTER TABLE public.memorial_finances DROP CONSTRAINT IF EXISTS finance_cash_required;
ALTER TABLE public.memorial_finances ADD CONSTRAINT finance_cash_required CHECK (
  (payment_method <> 'in_kind' AND amount_vnd IS NOT NULL AND amount_vnd > 0)
  OR (payment_method = 'in_kind' AND entry_type = 'contribution'
      AND nullif(btrim(in_kind_description), '') IS NOT NULL)
);
ALTER TABLE public.memorial_finances DROP CONSTRAINT IF EXISTS finance_void_reason;
ALTER TABLE public.memorial_finances ADD CONSTRAINT finance_void_reason CHECK (
  voided_at IS NULL OR char_length(btrim(void_reason)) BETWEEN 3 AND 500
);
CREATE UNIQUE INDEX IF NOT EXISTS finance_request_unique
  ON public.memorial_finances(family_id, event_id, request_id) WHERE request_id IS NOT NULL;

-- shortcut: one <=5MB image per version in Local DB; move blobs to private object storage for production.
CREATE TABLE IF NOT EXISTS public.finance_receipts (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  finance_id uuid NOT NULL REFERENCES public.memorial_finances(id) ON DELETE RESTRICT,
  family_id uuid NOT NULL REFERENCES public.families(id) ON DELETE RESTRICT,
  name text NOT NULL CHECK (char_length(name) BETWEEN 1 AND 200),
  data_url text NOT NULL CHECK (char_length(data_url) <= 6990600),
  created_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS finance_receipts_finance_idx ON public.finance_receipts(finance_id);
CREATE INDEX IF NOT EXISTS finance_history_target_idx
  ON public.audit_logs(family_id, target_type, target_id, created_at);
ALTER TABLE public.finance_receipts ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON public.finance_receipts FROM PUBLIC, anon, authenticated;
-- Local API owns writes and checks current membership; no direct client ledger writes.
REVOKE INSERT, UPDATE, DELETE ON public.memorial_finances FROM PUBLIC, anon, authenticated;
COMMIT;
