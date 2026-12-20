-- Hương Hỏa v2 — Seed 02: Gia đình mẫu 5 đời (Chi 2 Họ Đoàn — Bến Tre) dùng để preview nội bộ
-- Tài khoản demo (chỉ dùng cho môi trường preview nội bộ):
--   Owner: truongho@huonghoa.local
--   Member: conchau@huonghoa.local

INSERT INTO public.user_profiles (id, email, full_name, phone, email_verified_at)
VALUES
  ('00000000-0000-4000-8000-000000000101', 'truongho@huonghoa.local', 'Đoàn Tấn Phong', '0901234567', now()),
  ('00000000-0000-4000-8000-000000000102', 'conchau@huonghoa.local', 'Đoàn Minh Trí', '0907654321', now())
ON CONFLICT (id) DO UPDATE SET
  full_name = EXCLUDED.full_name,
  email_verified_at = COALESCE(public.user_profiles.email_verified_at, EXCLUDED.email_verified_at);

INSERT INTO public.families (id, slug, name, lineage_name, hometown, region_dialect, ancestral_house_name, ancestral_house_address, default_guests_per_tray, owner_user_id)
VALUES
  (
    '00000000-0000-4000-8000-000000000201',
    'chi-2-ho-doan-ben-tre',
    'Chi 2 Họ Đoàn · Bến Tre',
    'Đoàn',
    'Bến Tre',
    'south',
    'Nhà thờ Tổ Chi 2 Họ Đoàn',
    'Ấp An Hòa, Huyện Châu Thành, Tỉnh Bến Tre',
    10,
    '00000000-0000-4000-8000-000000000101'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.family_subscriptions (family_id, plan_code, status)
VALUES ('00000000-0000-4000-8000-000000000201', 'FREE', 'free')
ON CONFLICT (family_id) DO NOTHING;

INSERT INTO public.family_members (id, family_id, full_name, nickname, honorific, gender, generation, southern_rank, birth_year, death_year, is_deceased, father_id, mother_id)
VALUES
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 'Đoàn Văn An', 'Cố Hai', 'Ông Cố', 'male', 1, 'Hai', 1918, 1996, true, NULL, NULL),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201', 'Nguyễn Thị Sen', 'Bà Cố Hai', 'Bà Cố', 'female', 1, 'Hai', 1922, 2004, true, NULL, NULL),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000201', 'Đoàn Văn Hải', 'Ông Nội Ba', 'Ông Nội', 'male', 2, 'Ba', 1945, 2019, true, '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000302'),
  ('00000000-0000-4000-8000-000000000304', '00000000-0000-4000-8000-000000000201', 'Lê Thị Mai', 'Bà Nội Ba', 'Bà Nội', 'female', 2, 'Ba', 1948, NULL, false, NULL, NULL),
  ('00000000-0000-4000-8000-000000000305', '00000000-0000-4000-8000-000000000201', 'Đoàn Tấn Hùng', 'Bác Hai', NULL, 'male', 3, 'Hai', 1970, NULL, false, '00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000304'),
  ('00000000-0000-4000-8000-000000000306', '00000000-0000-4000-8000-000000000201', 'Đoàn Tấn Phong', 'Anh Ba', NULL, 'male', 4, 'Ba', 1996, NULL, false, '00000000-0000-4000-8000-000000000305', NULL),
  ('00000000-0000-4000-8000-000000000307', '00000000-0000-4000-8000-000000000201', 'Đoàn Minh Trí', 'Út Tư', NULL, 'male', 4, 'Tư', 2001, NULL, false, '00000000-0000-4000-8000-000000000305', NULL)
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.family_marriages (id, family_id, partner_a_id, partner_b_id, marriage_order, status)
VALUES
  ('00000000-0000-4000-8000-000000000401', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000302', 1, 'widowed'),
  ('00000000-0000-4000-8000-000000000402', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000304', 1, 'widowed')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.deceased_profiles (member_id, family_id, death_lunar_day, death_lunar_month, death_lunar_year, death_lunar_is_leap, leap_month_policy, eve_worship_time, main_worship_time, biography, grave_location)
VALUES
  ('00000000-0000-4000-8000-000000000301', '00000000-0000-4000-8000-000000000201', 30, 6, 1996, false, 'regular', '17:00', '10:00', 'Người đặt nền móng cho nhà thờ tổ Chi 2 tại Bến Tre.', 'Nghĩa trang nhân dân Châu Thành, khu A3'),
  ('00000000-0000-4000-8000-000000000302', '00000000-0000-4000-8000-000000000201', 26, 9, 2004, false, 'regular', '17:00', '10:00', 'Hiền hậu, cả đời chăm lo vườn dừa và giữ nếp giỗ chạp trong họ.', 'Nghĩa trang nhân dân Châu Thành, khu A3'),
  ('00000000-0000-4000-8000-000000000303', '00000000-0000-4000-8000-000000000201', 10, 11, 2019, false, 'regular', '16:30', '10:30', 'Thầy giáo làng tận tụy, luôn dặn con cháu giữ gìn gia phong.', 'Đất vườn nhà họ Đoàn, ấp An Hòa')
ON CONFLICT (member_id) DO NOTHING;

INSERT INTO public.member_favorite_foods (id, family_id, member_id, food_name, category)
VALUES
  ('00000000-0000-4000-8000-000000000501', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000301', 'Cá lóc nướng trui', 'savory'),
  ('00000000-0000-4000-8000-000000000502', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000301', 'Trà lài nóng', 'drink'),
  ('00000000-0000-4000-8000-000000000503', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000302', 'Bánh tét chuối', 'dessert'),
  ('00000000-0000-4000-8000-000000000504', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000303', 'Canh chua cá bông lau', 'soup')
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.family_memberships (id, family_id, user_id, member_id, role, status)
VALUES
  ('00000000-0000-4000-8000-000000000601', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000101', '00000000-0000-4000-8000-000000000306', 'owner', 'active'),
  ('00000000-0000-4000-8000-000000000602', '00000000-0000-4000-8000-000000000201', '00000000-0000-4000-8000-000000000102', '00000000-0000-4000-8000-000000000307', 'member', 'active')
ON CONFLICT (family_id, user_id) DO NOTHING;
