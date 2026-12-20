-- Hương Hỏa v2 — Seed 01: Danh mục gói cước, Add-ons, Mẫu công việc & Văn khấn chuẩn

INSERT INTO public.plan_catalog (code, name, billing_cycle, price_vnd, seat_limit, profile_limit, storage_mb_limit, features, sort_order)
VALUES
  (
    'FREE',
    'Gói Gia Đình',
    'free',
    0,
    3,
    20,
    100,
    '{"ics_export":true,"joint_memorials":false,"rsvp_links":false,"finance":false,"prayer_book":false,"audit_logs":false,"email_reminders":false,"pdf_export":false}'::jsonb,
    1
  ),
  (
    'FAMILY_PRO',
    'Gói Gia Tộc',
    'yearly',
    149000,
    25,
    150,
    2048,
    '{"ics_export":true,"joint_memorials":true,"rsvp_links":true,"finance":true,"prayer_book":true,"audit_logs":false,"email_reminders":true,"pdf_export":true}'::jsonb,
    2
  ),
  (
    'CLAN_PRO',
    'Gói Nhà Thờ Tổ',
    'yearly',
    399000,
    100,
    NULL,
    15360,
    '{"ics_export":true,"joint_memorials":true,"rsvp_links":true,"finance":true,"prayer_book":true,"audit_logs":true,"email_reminders":true,"pdf_export":true}'::jsonb,
    3
  ),
  (
    'CLAN_LIFETIME',
    'Từ Đường Vĩnh Viễn',
    'lifetime',
    1490000,
    150,
    NULL,
    30720,
    '{"ics_export":true,"joint_memorials":true,"rsvp_links":true,"finance":true,"prayer_book":true,"audit_logs":true,"email_reminders":true,"pdf_export":true}'::jsonb,
    4
  )
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  price_vnd = EXCLUDED.price_vnd,
  seat_limit = EXCLUDED.seat_limit,
  profile_limit = EXCLUDED.profile_limit,
  storage_mb_limit = EXCLUDED.storage_mb_limit,
  features = EXCLUDED.features,
  sort_order = EXCLUDED.sort_order;

INSERT INTO public.addon_catalog (code, name, addon_type, unit_amount, yearly_price_vnd)
VALUES
  ('SEAT_PACK_10', 'Thêm +10 tài khoản con cháu', 'seat', 10, 39000),
  ('SEAT_PACK_50', 'Thêm +50 tài khoản đại gia tộc', 'seat', 50, 149000),
  ('STORAGE_PACK_5GB', 'Thêm +5 GB lưu trữ ký ức', 'storage', 5120, 49000)
ON CONFLICT (code) DO UPDATE SET
  name = EXCLUDED.name,
  unit_amount = EXCLUDED.unit_amount,
  yearly_price_vnd = EXCLUDED.yearly_price_vnd;

INSERT INTO public.task_templates (id, family_id, region_dialect, name, items)
VALUES
  (
    '10000000-0000-4000-8000-000000000001',
    NULL,
    'south',
    'Mẫu chuẩn Đám giỗ Miền Nam (Tiên thường & Chính giỗ)',
    '[
      {"title":"Lau dọn bàn thờ gia tiên, thay cát lư hương","category":"altar","offset_days_before":2},
      {"title":"Đặt hoa tươi, trái cây ngũ quả & nhang đèn","category":"altar","offset_days_before":1},
      {"title":"Đi chợ mua nguyên liệu nấu mâm cúng Tiên thường","category":"market","offset_days_before":1},
      {"title":"Nấu mâm cúng Tiên thường (cúng rước buổi chiều)","category":"cooking","offset_days_before":1},
      {"title":"Gửi link RSVP & chốt số mâm đãi họ hàng","category":"logistics","offset_days_before":2},
      {"title":"Nấu mâm cúng Chính giỗ (ưu tiên món cụ thích)","category":"cooking","offset_days_before":0},
      {"title":"Thu dọn, tổng kết sổ thu chi hùn giỗ & ghi kinh nghiệm","category":"cleanup","offset_days_before":0}
    ]'::jsonb
  ),
  (
    '10000000-0000-4000-8000-000000000002',
    NULL,
    'north',
    'Mẫu chuẩn Ngày giỗ Miền Bắc',
    '[
      {"title":"Bao sái ban thờ, chuẩn bị trầu cau & rượu nếp","category":"altar","offset_days_before":1},
      {"title":"Đi chợ sắm lễ, chuẩn bị gà luộc, xôi gấc, nem rán","category":"market","offset_days_before":1},
      {"title":"Bày mâm cúng gia tiên & đọc văn khấn","category":"cooking","offset_days_before":0},
      {"title":"Đón tiếp họ hàng, con cháu thụ lộc & ghi sổ công đức","category":"logistics","offset_days_before":0}
    ]'::jsonb
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.ritual_prayer_templates (id, family_id, ritual_kind, region_dialect, title, body_template)
VALUES
  (
    '20000000-0000-4000-8000-000000000001',
    NULL,
    'cat_ky',
    'all',
    'Văn khấn Giỗ thường (Cát kỵ) gia tiên',
    E'Nam mô A Di Đà Phật! (3 lần)\nCon lạy chín phương Trời, mười phương Chư Phật.\nHôm nay là ngày {{lunar_date_text}}.\nTại {{address}}, gia đình {{family_name}} chúng con thành tâm sắm sửa hương hoa lễ vật, dâng lên trước án kính mời {{ancestors_list}}.\nNay nhân ngày Cát kỵ, kính mong chư vị hương linh chứng giám lòng thành, phù hộ độ trì cho con cháu mạnh khỏe, thuận hòa, giữ trọn nếp nhà.'
  ),
  (
    '20000000-0000-4000-8000-000000000002',
    NULL,
    'tien_thuong',
    'south',
    'Văn khấn Lễ Tiên thường (Cúng rước)',
    E'Kính lạy Ông Bà Tổ Tiên dòng họ {{family_name}}.\nHôm nay ngày {{lunar_date_text}}, nhằm ngày Tiên thường trước ngày Chính kỵ của {{ancestors_list}}.\nCon cháu tề tựu dâng mâm cơm chiều, kính thỉnh hương linh ông bà về sum họp cùng gia đình.'
  )
ON CONFLICT (id) DO NOTHING;
