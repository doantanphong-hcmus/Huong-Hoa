-- S4-01 demo: separate from real payments; replay never overwrites an edited entry.
WITH inserted AS (
  INSERT INTO public.memorial_finances
    (id, family_id, event_id, entry_type, category, title, amount_vnd, actor_name,
     payment_method, in_kind_description, note, occurred_at, recorded_by, recorded_by_name, created_at, updated_at)
  SELECT v.id::uuid, '00000000-0000-4000-8000-000000000201'::uuid,
    '00000000-0000-4000-8000-000000000702'::uuid, v.kind, 'other', v.title,
    v.amount::bigint, v.actor, v.method, v.goods, 'Dữ liệu mẫu để trải nghiệm giao diện.', v.day::date,
    '00000000-0000-4000-8000-000000000104'::uuid, 'Đoàn Thị Thanh',
    v.day::date + interval '9 hours', v.day::date + interval '9 hours'
  FROM (VALUES
    ('00000000-0000-4000-8000-000000000f01','contribution','Bác Hai hùn giỗ',1000000,'Bác Hai','bank_transfer',NULL,'2026-08-17'),
    ('00000000-0000-4000-8000-000000000f02','contribution','Nhà cô Ba đóng góp',800000,'Nhà cô Ba','cash',NULL,'2026-08-17'),
    ('00000000-0000-4000-8000-000000000f03','expense','Mua thực phẩm',1000000,'Đoàn Ngọc Lan','cash',NULL,'2026-08-18'),
    ('00000000-0000-4000-8000-000000000f04','expense','Mua hoa và trái cây',250000,'Đoàn Tấn Phong','cash',NULL,'2026-08-19'),
    ('00000000-0000-4000-8000-000000000f05','contribution','Gạo cô Tư mang đến',NULL,'Nhà cô Tư','in_kind','5 kg gạo','2026-08-19')
  ) v(id,kind,title,amount,actor,method,goods,day)
  WHERE EXISTS (SELECT 1 FROM public.memorial_events WHERE id='00000000-0000-4000-8000-000000000702')
  ON CONFLICT (id) DO NOTHING RETURNING *
)
INSERT INTO public.audit_logs(family_id, actor_user_id, action, target_type, target_id, after_data, created_at)
SELECT family_id, recorded_by, 'finance_created', 'memorial_finances', id::text,
  to_jsonb(inserted) || jsonb_build_object('amount_vnd',amount_vnd::text,'changed_by_name',recorded_by_name,'change_reason',''), created_at
FROM inserted;
