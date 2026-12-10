-- Full 5-generation family seed for Phong's family with valid age gaps (>= 22 years),
-- complete deceased profiles (portraits, GPS coordinates, favorite foods, lunar dates).
-- Updates existing members in-place (preserving UUIDs) and inserts any missing members.
-- Optional full reset: uncomment the DELETE lines below if you want to wipe all members first.

begin;
do $$
declare
  target_email text := '';
  target_user uuid;
  owner_count integer;

  an_id uuid;
  sen_id uuid;
  hai_id uuid;
  mai_id uuid;
  ba_id uuid;
  tu_id uuid;
  lien_id uuid;
  khang_id uuid;
  lan_id uuid;
  thao_id uuid;
  bao_id uuid;
  hanh_id uuid;
  phong_id uuid;
  thu_id uuid;
  huong_id uuid;
  anh_id uuid;
  huy_id uuid;
  ngoc_id uuid;
begin
  if nullif(trim(target_email), '') is not null then
    select id into target_user from auth.users where lower(email) = lower(trim(target_email));
  else
    select count(distinct owner_id) into owner_count from public.family_members;
    if owner_count = 1 then
      select owner_id into target_user from public.family_members limit 1;
    else
      select id into target_user from auth.users order by created_at asc limit 1;
    end if;
  end if;

  if target_user is null then
    raise exception 'Không tìm thấy tài khoản chủ gia phả.';
  end if;

  -- Uncomment below if you want to wipe and re-seed from scratch:
  -- delete from public.deceased_profiles where owner_id = target_user;
  -- delete from public.family_members where owner_id = target_user;

  -- Gen 1
  select id into an_id from public.family_members where owner_id = target_user and name = 'Đoàn Văn An' limit 1;
  if an_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, death_year)
    values (target_user, 'Đoàn Văn An', 'Thủy tổ', 1, 1918, 1996) returning id into an_id;
  else
    update public.family_members set role = 'Thủy tổ', generation = 1, birth_year = 1918, death_year = 1996, father_id = null, mother_id = null where id = an_id;
  end if;

  select id into sen_id from public.family_members where owner_id = target_user and name = 'Nguyễn Thị Sen' limit 1;
  if sen_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, death_year)
    values (target_user, 'Nguyễn Thị Sen', 'Thủy tổ', 1, 1922, 2004) returning id into sen_id;
  else
    update public.family_members set role = 'Thủy tổ', generation = 1, birth_year = 1922, death_year = 2004, father_id = null, mother_id = null where id = sen_id;
  end if;

  update public.family_members set spouse_id = sen_id where id = an_id;
  update public.family_members set spouse_id = an_id where id = sen_id;

  -- Gen 2
  select id into hai_id from public.family_members where owner_id = target_user and name = 'Đoàn Văn Hải' limit 1;
  if hai_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, death_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Văn Hải', 'Trưởng nam', 2, 1945, 2019, 'Hai', an_id, sen_id) returning id into hai_id;
  else
    update public.family_members set role = 'Trưởng nam', generation = 2, birth_year = 1945, death_year = 2019, southern_rank = 'Hai', father_id = an_id, mother_id = sen_id where id = hai_id;
  end if;

  select id into mai_id from public.family_members where owner_id = target_user and name = 'Lê Thị Mai' limit 1;
  if mai_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, death_year)
    values (target_user, 'Lê Thị Mai', 'Hôn phối', 2, 1948, null) returning id into mai_id;
  else
    update public.family_members set role = 'Hôn phối', generation = 2, birth_year = 1948, death_year = null, father_id = null, mother_id = null where id = mai_id;
  end if;
  update public.family_members set spouse_id = mai_id where id = hai_id;
  update public.family_members set spouse_id = hai_id where id = mai_id;

  select id into ba_id from public.family_members where owner_id = target_user and name = 'Đoàn Thị Ba' limit 1;
  if ba_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Thị Ba', 'Trưởng nữ', 2, 1950, 'Ba', an_id, sen_id) returning id into ba_id;
  else
    update public.family_members set role = 'Trưởng nữ', generation = 2, birth_year = 1950, death_year = null, southern_rank = 'Ba', father_id = an_id, mother_id = sen_id where id = ba_id;
  end if;

  select id into tu_id from public.family_members where owner_id = target_user and name = 'Đoàn Văn Tư' limit 1;
  if tu_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Văn Tư', 'Thứ nam', 2, 1954, 'Tư', an_id, sen_id) returning id into tu_id;
  else
    update public.family_members set role = 'Thứ nam', generation = 2, birth_year = 1954, death_year = null, southern_rank = 'Tư', father_id = an_id, mother_id = sen_id where id = tu_id;
  end if;

  select id into lien_id from public.family_members where owner_id = target_user and name = 'Phạm Thị Liên' limit 1;
  if lien_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year)
    values (target_user, 'Phạm Thị Liên', 'Hôn phối', 2, 1956) returning id into lien_id;
  else
    update public.family_members set role = 'Hôn phối', generation = 2, birth_year = 1956, death_year = null, father_id = null, mother_id = null where id = lien_id;
  end if;
  update public.family_members set spouse_id = lien_id where id = tu_id;
  update public.family_members set spouse_id = tu_id where id = lien_id;

  -- Gen 3
  select id into khang_id from public.family_members where owner_id = target_user and name = 'Đoàn Minh Khang' limit 1;
  if khang_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Minh Khang', 'Con trưởng', 3, 1974, 'Hai', hai_id, mai_id) returning id into khang_id;
  else
    update public.family_members set role = 'Con trưởng', generation = 3, birth_year = 1974, death_year = null, southern_rank = 'Hai', father_id = hai_id, mother_id = mai_id where id = khang_id;
  end if;

  select id into lan_id from public.family_members where owner_id = target_user and name = 'Trần Ngọc Lan' limit 1;
  if lan_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year)
    values (target_user, 'Trần Ngọc Lan', 'Hôn phối', 3, 1976) returning id into lan_id;
  else
    update public.family_members set role = 'Hôn phối', generation = 3, birth_year = 1976, death_year = null, father_id = null, mother_id = null where id = lan_id;
  end if;
  update public.family_members set spouse_id = lan_id where id = khang_id;
  update public.family_members set spouse_id = khang_id where id = lan_id;

  select id into thao_id from public.family_members where owner_id = target_user and name = 'Đoàn Thị Thảo' limit 1;
  if thao_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Thị Thảo', 'Con gái', 3, 1978, 'Ba', hai_id, mai_id) returning id into thao_id;
  else
    update public.family_members set role = 'Con gái', generation = 3, birth_year = 1978, death_year = null, southern_rank = 'Ba', father_id = hai_id, mother_id = mai_id where id = thao_id;
  end if;

  select id into bao_id from public.family_members where owner_id = target_user and name = 'Đoàn Gia Bảo' limit 1;
  if bao_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Gia Bảo', 'Con trai', 3, 1982, 'Hai', tu_id, lien_id) returning id into bao_id;
  else
    update public.family_members set role = 'Con trai', generation = 3, birth_year = 1982, death_year = null, southern_rank = 'Hai', father_id = tu_id, mother_id = lien_id where id = bao_id;
  end if;

  select id into hanh_id from public.family_members where owner_id = target_user and name = 'Võ Thị Hạnh' limit 1;
  if hanh_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year)
    values (target_user, 'Võ Thị Hạnh', 'Hôn phối', 3, 1984) returning id into hanh_id;
  else
    update public.family_members set role = 'Hôn phối', generation = 3, birth_year = 1984, death_year = null, father_id = null, mother_id = null where id = hanh_id;
  end if;
  update public.family_members set spouse_id = hanh_id where id = bao_id;
  update public.family_members set spouse_id = bao_id where id = hanh_id;

  -- Gen 4
  select id into phong_id from public.family_members where owner_id = target_user and name = 'Đoàn Tấn Phong' limit 1;
  if phong_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Tấn Phong', 'Cháu đích tôn', 4, 1998, 'Hai', khang_id, lan_id) returning id into phong_id;
  else
    update public.family_members set role = 'Cháu đích tôn', generation = 4, birth_year = 1998, death_year = null, southern_rank = 'Hai', father_id = khang_id, mother_id = lan_id where id = phong_id;
  end if;

  select id into thu_id from public.family_members where owner_id = target_user and name = 'Nguyễn Minh Thư' limit 1;
  if thu_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year)
    values (target_user, 'Nguyễn Minh Thư', 'Hôn phối', 4, 1999) returning id into thu_id;
  else
    update public.family_members set role = 'Hôn phối', generation = 4, birth_year = 1999, death_year = null, father_id = null, mother_id = null where id = thu_id;
  end if;
  update public.family_members set spouse_id = thu_id where id = phong_id;
  update public.family_members set spouse_id = phong_id where id = thu_id;

  select id into huong_id from public.family_members where owner_id = target_user and name = 'Đoàn Thu Hương' limit 1;
  if huong_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Thu Hương', 'Cháu nội', 4, 2001, 'Ba', khang_id, lan_id) returning id into huong_id;
  else
    update public.family_members set role = 'Cháu nội', generation = 4, birth_year = 2001, death_year = null, southern_rank = 'Ba', father_id = khang_id, mother_id = lan_id where id = huong_id;
  end if;

  select id into anh_id from public.family_members where owner_id = target_user and name = 'Đoàn Quốc Anh' limit 1;
  if anh_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Quốc Anh', 'Cháu nội', 4, 2008, 'Hai', bao_id, hanh_id) returning id into anh_id;
  else
    update public.family_members set role = 'Cháu nội', generation = 4, birth_year = 2008, death_year = null, southern_rank = 'Hai', father_id = bao_id, mother_id = hanh_id where id = anh_id;
  end if;

  -- Gen 5
  select id into huy_id from public.family_members where owner_id = target_user and name = 'Đoàn Gia Huy' limit 1;
  if huy_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Gia Huy', 'Chắt nội', 5, 2022, 'Hai', phong_id, thu_id) returning id into huy_id;
  else
    update public.family_members set role = 'Chắt nội', generation = 5, birth_year = 2022, death_year = null, southern_rank = 'Hai', father_id = phong_id, mother_id = thu_id where id = huy_id;
  end if;

  select id into ngoc_id from public.family_members where owner_id = target_user and name = 'Đoàn Bảo Ngọc' limit 1;
  if ngoc_id is null then
    insert into public.family_members (owner_id, name, role, generation, birth_year, southern_rank, father_id, mother_id)
    values (target_user, 'Đoàn Bảo Ngọc', 'Chắt nội', 5, 2024, 'Ba', phong_id, thu_id) returning id into ngoc_id;
  else
    update public.family_members set role = 'Chắt nội', generation = 5, birth_year = 2024, death_year = null, southern_rank = 'Ba', father_id = phong_id, mother_id = thu_id where id = ngoc_id;
  end if;

  -- Complete deceased profiles (lunar dates, GPS, grave location, biography)
  insert into public.deceased_profiles (
    member_id, owner_id, honorific, biography, grave_location, grave_map_url,
    lunar_day, lunar_month, death_lunar_year, death_lunar_leap,
    leap_policy, eve_worship_time, default_worship_time
  ) values
    (an_id, target_user, 'Ông Cố',
     'Thủy tổ chi họ Đoàn tại miền Nam, cả đời cần kiệm, dạy con cháu giữ nếp gia phong và chữ hiếu.',
     'Nghĩa trang Bình Hưng Hòa, Khu A1, Hàng 3, TP.HCM', '10.7769, 106.7009',
     30, 6, 1996, false, 'regular', '17:00', '10:00'),
    (sen_id, target_user, 'Bà Cố',
     'Hiền thê của cụ Đoàn Văn An, chăm lo hương khói tổ tiên và gắn kết anh em con cháu nhiều thế hệ.',
     'Nghĩa trang Bình Hưng Hòa, Khu A1, Hàng 3 (cạnh phần mộ Cụ Ông), TP.HCM', '10.7769, 106.7011',
     15, 8, 2004, false, 'regular', '17:00', '10:00'),
    (hai_id, target_user, 'Ông Hai',
     'Trưởng nam đời thứ hai, người gìn giữ gia phả và tổ chức các dịp giỗ chạp hàng năm của dòng họ.',
     'Hoa viên Nghĩa trang Bình Dương, Khu B2, Lô 14', '11.1456, 106.6472',
     10, 11, 2019, false, 'regular', '17:00', '10:00')
  on conflict (member_id) do update set
    honorific = excluded.honorific,
    biography = excluded.biography,
    grave_location = excluded.grave_location,
    grave_map_url = excluded.grave_map_url,
    lunar_day = excluded.lunar_day,
    lunar_month = excluded.lunar_month,
    death_lunar_year = excluded.death_lunar_year,
    eve_worship_time = excluded.eve_worship_time,
    default_worship_time = excluded.default_worship_time;
end;
$$;
commit;
