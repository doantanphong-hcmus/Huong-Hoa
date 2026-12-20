-- Hương Hỏa v2 — Migration 07: Triggers (QD-01..QD-10), Transactional RPCs & RLS Policies

-- 1. Helper functions for Identity, Active Session & Role Resolution
CREATE OR REPLACE FUNCTION private.hh_uid()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(current_setting('request.jwt.claim.sub', true), '')::uuid;
$$;

CREATE OR REPLACE FUNCTION private.hh_session_id()
RETURNS uuid
LANGUAGE sql
STABLE
AS $$
  SELECT nullif(
    COALESCE(
      current_setting('request.jwt.claim.session_id', true),
      (nullif(current_setting('request.jwt.claims', true), '')::jsonb ->> 'session_id')
    ),
    ''
  )::uuid;
$$;

CREATE OR REPLACE FUNCTION private.hh_session_revoked()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT CASE
    WHEN private.hh_session_id() IS NULL THEN false
    ELSE EXISTS (
      SELECT 1 FROM private.revoked_sessions rs
      WHERE rs.session_id = private.hh_session_id()
        AND rs.expires_at > now()
    )
  END;
$$;

CREATE OR REPLACE FUNCTION private.hh_active_role(p_family_id uuid)
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public, private
AS $$
  SELECT fm.role
  FROM public.family_memberships fm
  WHERE fm.family_id = p_family_id
    AND fm.user_id = private.hh_uid()
    AND fm.status = 'active'
    AND NOT private.hh_session_revoked()
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION private.hh_touch_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

-- 2. QD-01 & QD-02: Genealogy Integrity Trigger (no future death date, no cycles, age gap >= 12, auto generation)
CREATE OR REPLACE FUNCTION private.hh_guard_family_member()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_today date := (now() AT TIME ZONE 'Asia/Ho_Chi_Minh')::date;
  v_father record;
  v_mother record;
  v_parent_max_gen smallint := 0;
  v_cycle boolean;
BEGIN
  IF NEW.death_date IS NOT NULL AND NEW.death_date > v_today THEN
    RAISE EXCEPTION 'Ngày mất không được phép vượt quá ngày hiện tại (QD-01).' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.death_year IS NOT NULL AND NEW.death_year > extract(year FROM v_today)::smallint THEN
    RAISE EXCEPTION 'Năm mất không được phép ở tương lai (QD-01).' USING ERRCODE = 'P0001';
  END IF;

  IF NEW.father_id IS NOT NULL THEN
    SELECT id, gender, generation, birth_year INTO v_father
    FROM public.family_members WHERE id = NEW.father_id AND family_id = NEW.family_id AND deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Không tìm thấy hồ sơ cha trong cùng gia phả.' USING ERRCODE = 'P0001';
    END IF;
    IF v_father.gender <> 'male' THEN
      RAISE EXCEPTION 'Hồ sơ cha phải có giới tính Nam (QD-02).' USING ERRCODE = 'P0001';
    END IF;
    IF v_father.birth_year IS NOT NULL AND NEW.birth_year IS NOT NULL AND NEW.birth_year - v_father.birth_year < 12 THEN
      RAISE EXCEPTION 'Cha phải lớn hơn con tối thiểu 12 tuổi (QD-02).' USING ERRCODE = 'P0001';
    END IF;
    v_parent_max_gen := GREATEST(v_parent_max_gen, v_father.generation);
  END IF;

  IF NEW.mother_id IS NOT NULL THEN
    SELECT id, gender, generation, birth_year INTO v_mother
    FROM public.family_members WHERE id = NEW.mother_id AND family_id = NEW.family_id AND deleted_at IS NULL;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Không tìm thấy hồ sơ mẹ trong cùng gia phả.' USING ERRCODE = 'P0001';
    END IF;
    IF v_mother.gender <> 'female' THEN
      RAISE EXCEPTION 'Hồ sơ mẹ phải có giới tính Nữ (QD-02).' USING ERRCODE = 'P0001';
    END IF;
    IF v_mother.birth_year IS NOT NULL AND NEW.birth_year IS NOT NULL AND NEW.birth_year - v_mother.birth_year < 12 THEN
      RAISE EXCEPTION 'Mẹ phải lớn hơn con tối thiểu 12 tuổi (QD-02).' USING ERRCODE = 'P0001';
    END IF;
    v_parent_max_gen := GREATEST(v_parent_max_gen, v_mother.generation);
  END IF;

  IF NEW.father_id IS NOT NULL OR NEW.mother_id IS NOT NULL THEN
    NEW.generation := LEAST(20, v_parent_max_gen + 1);
    IF TG_OP = 'UPDATE' THEN
      WITH RECURSIVE descendants AS (
        SELECT id FROM public.family_members
        WHERE family_id = NEW.family_id AND (father_id = NEW.id OR mother_id = NEW.id)
        UNION
        SELECT fm.id FROM public.family_members fm
        JOIN descendants d ON fm.father_id = d.id OR fm.mother_id = d.id
        WHERE fm.family_id = NEW.family_id
      )
      SELECT EXISTS (
        SELECT 1 FROM descendants WHERE id = NEW.father_id OR id = NEW.mother_id
      ) INTO v_cycle;
      IF v_cycle THEN
        RAISE EXCEPTION 'Không được phép tạo quan hệ phả hệ vòng tròn (QD-02).' USING ERRCODE = 'P0001';
      END IF;
    END IF;
  END IF;

  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS family_members_guard_trg ON public.family_members;
CREATE TRIGGER family_members_guard_trg
  BEFORE INSERT OR UPDATE ON public.family_members
  FOR EACH ROW EXECUTE FUNCTION private.hh_guard_family_member();

-- 3. QD-08: Memorial Task Deadline & Assignee Trigger
CREATE OR REPLACE FUNCTION private.hh_guard_memorial_task()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_main_date date;
BEGIN
  SELECT main_solar_date INTO v_main_date
  FROM public.memorial_events WHERE id = NEW.event_id AND family_id = NEW.family_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy sự kiện đám giỗ tương ứng.' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.due_date IS NOT NULL AND NEW.due_date > v_main_date THEN
    RAISE EXCEPTION 'Hạn chót công việc không được trễ hơn ngày diễn ra đám giỗ (QD-08).' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.assigned_to IS NOT NULL AND NOT EXISTS (
    SELECT 1 FROM public.family_memberships fm
    WHERE fm.family_id = NEW.family_id AND fm.user_id = NEW.assigned_to AND fm.status = 'active'
  ) THEN
    RAISE EXCEPTION 'Người được giao việc phải là thành viên đang hoạt động trong gia đình.' USING ERRCODE = 'P0001';
  END IF;
  IF NEW.status = 'done' AND NEW.completed_at IS NULL THEN
    NEW.completed_at := now();
  ELSIF NEW.status <> 'done' THEN
    NEW.completed_at := NULL;
    NEW.completed_by := NULL;
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS memorial_tasks_guard_trg ON public.memorial_tasks;
CREATE TRIGGER memorial_tasks_guard_trg
  BEFORE INSERT OR UPDATE ON public.memorial_tasks
  FOR EACH ROW EXECUTE FUNCTION private.hh_guard_memorial_task();

-- 4. QD-10: Historical Immutability for Locked Events & Sealed Journals
CREATE OR REPLACE FUNCTION private.hh_guard_memorial_event_history()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  IF TG_OP = 'DELETE' THEN
    IF OLD.is_locked_history OR OLD.solar_year < extract(year FROM (now() AT TIME ZONE 'Asia/Ho_Chi_Minh'))::smallint THEN
      RAISE EXCEPTION 'Không được xóa sự kiện đám giỗ thuộc lịch sử các năm đã qua (QD-10).' USING ERRCODE = 'P0001';
    END IF;
    RETURN OLD;
  END IF;
  IF OLD.is_locked_history AND NEW.is_locked_history AND private.hh_active_role(OLD.family_id) <> 'owner' THEN
    RAISE EXCEPTION 'Sự kiện năm cũ đã khóa lịch sử. Chỉ Trưởng tộc (Owner) mới có quyền mở khóa (QD-10).' USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS memorial_events_history_trg ON public.memorial_events;
CREATE TRIGGER memorial_events_history_trg
  BEFORE UPDATE OR DELETE ON public.memorial_events
  FOR EACH ROW EXECUTE FUNCTION private.hh_guard_memorial_event_history();

CREATE OR REPLACE FUNCTION private.hh_guard_memorial_journal()
RETURNS trigger
LANGUAGE plpgsql
AS $$
DECLARE
  v_ev record;
BEGIN
  SELECT status, is_locked_history INTO v_ev
  FROM public.memorial_events WHERE id = NEW.event_id AND family_id = NEW.family_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy sự kiện đám giỗ.' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'INSERT' AND v_ev.status NOT IN ('preparing', 'completed') THEN
    RAISE EXCEPTION 'Chỉ được viết sổ tay kinh nghiệm khi đám giỗ đang chuẩn bị hoặc đã hoàn tất.' USING ERRCODE = 'P0001';
  END IF;
  IF TG_OP = 'UPDATE' AND (OLD.is_sealed OR v_ev.is_locked_history) AND private.hh_active_role(OLD.family_id) <> 'owner' THEN
    RAISE EXCEPTION 'Nhật ký năm cũ đã chốt sổ chỉ đọc. Chỉ Owner mới được mở khóa sửa lại (QD-10).' USING ERRCODE = 'P0001';
  END IF;
  NEW.updated_at := now();
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS memorial_journals_guard_trg ON public.memorial_journals;
CREATE TRIGGER memorial_journals_guard_trg
  BEFORE INSERT OR UPDATE ON public.memorial_journals
  FOR EACH ROW EXECUTE FUNCTION private.hh_guard_memorial_journal();

-- 5. Transactional Billing & Onboarding RPCs
CREATE OR REPLACE FUNCTION public.apply_paid_order(
  p_order_code bigint,
  p_amount_vnd integer,
  p_provider_tx_id text DEFAULT NULL
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public, private
AS $$
DECLARE
  v_order public.payment_orders%ROWTYPE;
  v_sub   public.family_subscriptions%ROWTYPE;
  v_plan  public.plan_catalog%ROWTYPE;
  v_addon public.addon_catalog%ROWTYPE;
  v_now   timestamptz := now();
  v_base_end timestamptz;
BEGIN
  SELECT * INTO v_order
  FROM public.payment_orders
  WHERE order_code = p_order_code
  FOR UPDATE;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Không tìm thấy đơn thanh toán #%.', p_order_code USING ERRCODE = 'P0001';
  END IF;

  IF v_order.status = 'paid' THEN
    RETURN jsonb_build_object('applied', false, 'already_paid', true, 'family_id', v_order.family_id);
  END IF;

  IF p_amount_vnd < v_order.total_vnd THEN
    RAISE EXCEPTION 'Số tiền thanh toán (%đ) thấp hơn giá trị đơn (%đ).', p_amount_vnd, v_order.total_vnd USING ERRCODE = 'P0001';
  END IF;

  SELECT * INTO v_sub FROM public.family_subscriptions WHERE family_id = v_order.family_id FOR UPDATE;
  IF NOT FOUND THEN
    INSERT INTO public.family_subscriptions (family_id, plan_code, status)
    VALUES (v_order.family_id, 'FREE', 'free')
    RETURNING * INTO v_sub;
  END IF;

  IF v_order.order_type IN ('upgrade', 'renewal', 'lifetime') THEN
    SELECT * INTO v_plan FROM public.plan_catalog WHERE code = v_order.target_plan_code;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Gói cước % không tồn tại.', v_order.target_plan_code USING ERRCODE = 'P0001';
    END IF;
    IF v_plan.billing_cycle = 'lifetime' OR v_order.order_type = 'lifetime' THEN
      UPDATE public.family_subscriptions
      SET plan_code = v_plan.code,
          status = 'lifetime',
          current_period_start = COALESCE(current_period_start, v_now),
          current_period_end = NULL,
          grace_period_end = NULL,
          renewal_reminder_stage = 0,
          updated_at = v_now
      WHERE family_id = v_order.family_id;
    ELSE
      v_base_end := CASE
        WHEN v_order.order_type = 'renewal' AND v_sub.current_period_end IS NOT NULL AND v_sub.current_period_end > v_now
          THEN v_sub.current_period_end
        ELSE v_now
      END;
      UPDATE public.family_subscriptions
      SET plan_code = v_plan.code,
          status = 'active',
          current_period_start = CASE WHEN v_order.order_type = 'renewal' THEN COALESCE(current_period_start, v_now) ELSE v_now END,
          current_period_end = v_base_end + CASE WHEN v_plan.billing_cycle = 'monthly' THEN interval '30 days' ELSE interval '365 days' END,
          grace_period_end = NULL,
          renewal_reminder_stage = 0,
          updated_at = v_now
      WHERE family_id = v_order.family_id;
    END IF;
  ELSIF v_order.order_type IN ('addon_seat', 'addon_storage') THEN
    SELECT * INTO v_addon FROM public.addon_catalog WHERE code = v_order.addon_code;
    IF NOT FOUND THEN
      RAISE EXCEPTION 'Gói bổ sung % không tồn tại.', v_order.addon_code USING ERRCODE = 'P0001';
    END IF;
    IF v_addon.addon_type = 'seat' THEN
      UPDATE public.family_subscriptions
      SET extra_seats = extra_seats + (v_addon.unit_amount * v_order.quantity),
          updated_at = v_now
      WHERE family_id = v_order.family_id;
    ELSE
      UPDATE public.family_subscriptions
      SET extra_storage_mb = extra_storage_mb + (v_addon.unit_amount * v_order.quantity),
          updated_at = v_now
      WHERE family_id = v_order.family_id;
    END IF;
  END IF;

  UPDATE public.payment_orders
  SET status = 'paid',
      provider_tx_id = COALESCE(p_provider_tx_id, provider_tx_id),
      paid_at = v_now,
      updated_at = v_now
  WHERE id = v_order.id;

  INSERT INTO public.audit_logs (family_id, actor_user_id, action, target_type, target_id, after_data)
  VALUES (
    v_order.family_id,
    v_order.buyer_user_id,
    'billing_order_paid',
    'payment_orders',
    v_order.order_code::text,
    jsonb_build_object(
      'order_type', v_order.order_type,
      'target_plan_code', v_order.target_plan_code,
      'addon_code', v_order.addon_code,
      'total_vnd', v_order.total_vnd
    )
  );

  RETURN jsonb_build_object('applied', true, 'already_paid', false, 'family_id', v_order.family_id);
END;
$$;

-- 6. Enable RLS & Key Cross-Tenant Policies (Fixing SEC-01 tautology)
ALTER TABLE public.families ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_memberships ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_members ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.deceased_profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memorial_events ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memorial_tasks ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memorial_rsvps ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memorial_finances ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.memorial_journals ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_memories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.family_memory_likes ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_orders ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.payment_webhook_events ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS family_members_read_v2 ON public.family_members;
CREATE POLICY family_members_read_v2 ON public.family_members
  FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL
    AND private.hh_active_role(family_id) IS NOT NULL
    AND (NOT is_hidden OR private.hh_active_role(family_id) IN ('owner', 'admin', 'editor'))
  );

DROP POLICY IF EXISTS family_memory_likes_insert_v2 ON public.family_memory_likes;
CREATE POLICY family_memory_likes_insert_v2 ON public.family_memory_likes
  FOR INSERT TO authenticated
  WITH CHECK (
    user_id = private.hh_uid()
    AND private.hh_active_role(family_memory_likes.family_id) IS NOT NULL
    AND EXISTS (
      SELECT 1 FROM public.family_memories m
      WHERE m.id = family_memory_likes.memory_id
        AND m.family_id = family_memory_likes.family_id
    )
  );
