# Kết nối & Thiết lập Supabase

Ứng dụng gọi NestJS backend; backend xác thực Supabase và truy vấn dữ liệu bằng JWT của người đăng nhập + header `x-family-id`. Frontend không nhận khóa quản trị (`SUPABASE_SECRET_KEY`).

## 1. Cấu hình biến môi trường

Tạo `server/.env` từ `server/.env.example`, hoặc cấu hình `.env` ở gốc repo. Backend ưu tiên biến môi trường của tiến trình, sau đó `server/.env`, rồi `.env` gốc:

```dotenv
PORT=3000
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=YOUR_BACKEND_SECRET_KEY
CLIENT_ORIGIN=http://localhost:5173
APP_URL=http://localhost:5173
PAYMENT_PROVIDER=mock
# AUTH_INVITE_MODE=temp_password  # email | temp_password
# PAYOS_CLIENT_ID=
# PAYOS_API_KEY=
# PAYOS_CHECKSUM_KEY=
# THROTTLE_TTL_MS=60000
# THROTTLE_LIMIT=60
```

- Backend cũng nhận tên cũ `SUPABASE_SERVICE_ROLE_KEY` thay cho `SUPABASE_SECRET_KEY`; URL và publishable key có thể dùng các tên `VITE_SUPABASE_*` hoặc `SUPABASE_ANON_KEY`.
- `SUPABASE_SECRET_KEY` chỉ dùng ở backend để tạo tài khoản (`AccountsService`, `PlansService`), xử lý auth admin (`changePassword`, `logout`) và ghi/đối soát bảng `public.payment_transactions` (RLS `service_role`-only). **Tuyệt đối không** đặt prefix `VITE_` cho khóa này.
- Xem chi tiết đầy đủ toàn bộ biến môi trường Sprint 3 (PayOS, Rate Limiting, SMTP/Email Verification) tại [development.md](../guides/development.md).
- FE dùng proxy `/api` tới `localhost:3000` khi chạy Vite (`npm run dev`). Nếu cần backend khác, đặt `VITE_API_URL` trong `client/.env` theo `client/.env.example`.

## 2. Thứ tự chạy Supabase Migrations (12 files)

Với database mới, chạy toàn bộ các file trong `supabase/migrations/` **theo đúng thứ tự tên file**:

1. `202611280001_mvp_family.sql` — Tạo `family_members`, `deceased_profiles`, `favorite_foods`, `seed_mvp_family`, `save_family_member`.
2. `202612010001_s2_04_deceased_profiles.sql` — Bổ sung `honorific`, `portrait_url`, `biography`, `grave_location`, `grave_map_url`, `is_hidden`, `set_deceased_hidden`, bucket `portraits`.
3. `202612030001_s2_05_family_rules.sql` — Ràng buộc không vòng lặp tổ tiên, tuổi cha/mẹ cách con `>= 12` năm.
4. `202612070001_s2_03_memorial_calendar.sql` — Lịch giỗ âm lịch (`death_lunar_year`, `death_lunar_leap`, `leap_policy`, `eve_worship_time`). **Phải chạy trước** nhóm migration S2-02.
5. `202612080001_s2_02_family_permissions.sql` — `family_accounts`, `private.hh_revoked_sessions`, helpers `private.hh_*`, `get_family_access`, `list_family_accounts`, `add_family_account`, `change_family_account`, `revoke_family_session`.
6. `202612080002_s2_02_portrait_scope.sql` — Siết scope bucket `portraits`.
7. `202612080003_s2_02_review_hardening.sql` — Hardening phân quyền, bảo vệ Admin cuối cùng, khóa/mở khóa tài khoản.
8. `202612080004_s2_03_review_validation.sql` — Validate giờ cúng `< 24:00` và kiểm tra lịch giỗ trên `save_family_member`.
9. `202612120001_plan_multi_family.sql` — Tạo bảng `public.families` (`plan`, `member_limit`), mở rộng khóa chính `family_accounts(user_id, family_owner_id)` cho đa gia đình qua header `x-family-id`, thêm `list_my_families()`, `provision_family()`, kiểm tra giới hạn tài khoản theo gói và policy ảnh thờ theo `family_owner_id`.
10. `202612130001_s3_07_preparations.sql` — Tạo bảng `public.memorial_tasks` và `public.memorial_households`, helpers `private.hh_can_read_family` / `hh_is_family_admin`, trigger `private.hh_guard_memorial_task_write` và RLS cho phép Member chỉ cập nhật trạng thái `done` trên task được giao/chưa gán.
11. `202612130002_s3_08_memories.sql` — Tạo bảng `public.family_memories` và `public.family_memory_likes`, private Storage bucket `memories` với policy `private.hh_memories_family` cô lập theo `<family_owner_id>/<author_id>/...`.
12. `202612140001_payment_transactions.sql` — Tạo bảng `public.payment_transactions`, sequence `public.payment_order_code_seq`, khóa RLS `service_role`-only và RPC `public.complete_payment_transaction(...)` khóa `FOR UPDATE` đảm bảo webhook idempotent.

> **Lưu ý nâng cấp:** Nếu database đã cài sẵn các migration trước đó, chỉ chạy nối tiếp các migration mới hơn theo thứ tự ngày; **không** chạy lại seed hay migration cũ vì có thể ghi đè hàm kiểm tra quyền hoặc dữ liệu đang có.

Chi tiết schema từng bảng, RPC và Storage policy xem tại [schema-and-migrations.md](schema-and-migrations.md).

## 3. Chạy ứng dụng & Nạp dữ liệu mẫu kiểm thử

```bash
# Terminal 1: Backend
cd server && npm install && npm run start:dev

# Terminal 2: Frontend
cd client && npm install && npm run dev
```

Dừng và chạy lại backend sau khi đổi `.env`; chạy lại Vite nếu đổi cấu hình FE. `.env` được Git bỏ qua và không được commit.

Để nghiệm thu bằng dữ liệu gia phả mẫu (tùy chọn trên môi trường dev/staging):
- `supabase/seeds/s2_08_full_5gen_seed.sql` hoặc `server/scripts/seed-5gen.mjs`: bộ dữ liệu mẫu 5 thế hệ.
- `supabase/seeds/s2_03_complete_existing.sql`: bổ sung trường âm lịch còn trống trên người quá cố hiện tại (điền `target_email` nếu có nhiều gia phả).
- `supabase/seeds/s2_02_member_access.sql`: dữ liệu mẫu kiểm tra phân quyền Member.

## 4. Chế độ Local DB v2 (PGlite & Docker PostgreSQL 16)

Để phát triển và kiểm thử nhanh toàn bộ tính năng v2 mà **chưa chạm vào Supabase Cloud** (việc migrate bộ `supabase/migrations_v2/` & chuyển Storage lên Cloud thuộc `P5-04` ở Sprint 5):

- **PGlite nhúng (mặc định khi chạy `npm --prefix server run start:dev`):** tự động áp dụng **8 migrations** (`supabase/migrations_v2/`) và **2 seeds** (`supabase/seeds_v2/`) vào `server/.local-db/huong-hoa-v2`. Dùng `npm --prefix server run db:v2:reset` để xóa và nạp lại sạch từ đầu.
- **Docker PostgreSQL 16 (tùy chọn để xem ERD / dữ liệu trong DataGrip, DBeaver):**
  ```bash
  docker compose -f docker-compose.local-db.yml up -d
  ```
  Kết nối: Host `localhost`, Port **`5432`**, Database **`huong_hoa_v2`**, User `postgres`, Password `postgres`.
- **Kiểm chứng migrations & seeds v2:** `npm --prefix server run test:migrations:v2` (chạy trên CI Job `Server Checks`).
- Chi tiết thứ tự chạy khi release lên Supabase Cloud xem tại [supabase/migrations_v2/README.md](../../supabase/migrations_v2/README.md).
