# Database Schema, RLS, RPC & Migrations — Hương Hỏa

Tài liệu SSOT mô tả cấu trúc cơ sở dữ liệu PostgreSQL trên Supabase trong `supabase/migrations/`.

---

## 1. Danh sách 12 Migrations hiện có trên `main`

| STT | Tệp migration | Mục đích chính |
|---:|---|---|
| 1 | `202611280001_mvp_family.sql` | Khởi tạo `family_members`, `deceased_profiles`, `favorite_foods`, RLS đọc cơ bản, `seed_mvp_family`, `save_family_member`. |
| 2 | `202612010001_s2_04_deceased_profiles.sql` | Bổ sung `honorific`, `portrait_url`, `biography`, `grave_location`, `grave_map_url`, `is_hidden`, RPC `set_deceased_hidden`, bucket `portraits`. |
| 3 | `202612030001_s2_05_family_rules.sql` | Ràng buộc phả hệ: chống vòng lặp tổ tiên, cha/mẹ khác nhau, khoảng cách tuổi cha/mẹ – con `>= 12` năm. |
| 4 | `202612070001_s2_03_memorial_calendar.sql` | Trường lịch giỗ âm lịch: `death_lunar_year`, `death_lunar_leap`, `leap_policy`, `eve_worship_time`. |
| 5 | `202612080001_s2_02_family_permissions.sql` | `public.family_accounts`, `private.hh_revoked_sessions`, helpers `private.hh_*`, `get_family_access`, `list_family_accounts`, `add_family_account`, `change_family_account`, `revoke_family_session`. |
| 6 | `202612080002_s2_02_portrait_scope.sql` | Chuẩn hóa RLS scope trên `storage.objects` cho bucket `portraits`. |
| 7 | `202612080003_s2_02_review_hardening.sql` | Siết hardening: khóa phiên tức thì, bảo vệ Admin hoạt động cuối cùng, `pg_advisory_xact_lock`. |
| 8 | `202612080004_s2_03_review_validation.sql` | Ràng buộc giờ cúng `< 24:00`, dọn trường âm lịch khi xóa năm mất, kiểm tra `private.hh_family_owner(true)`. |
| 9 | `202612120001_plan_multi_family.sql` | Tạo `public.families` (`plan`, `member_limit`), hỗ trợ đa gia đình qua `x-family-id`, `list_my_families()`, `provision_family()`, kiểm tra giới hạn ghế theo gói và policy `portraits` theo `family_owner_id`. |
| 10 | `202612130001_s3_07_preparations.sql` | Tạo `public.memorial_tasks` & `public.memorial_households`, helpers `private.hh_can_read_family` / `hh_is_family_admin`, trigger `hh_guard_memorial_task_write` và RLS. |
| 11 | `202612130002_s3_08_memories.sql` | Tạo `public.family_memories` & `public.family_memory_likes`, private Storage bucket `memories` + policy `private.hh_memories_family`. |
| 12 | `202612140001_payment_transactions.sql` | (`S3-01`) Tạo `public.payment_transactions`, sequence `public.payment_order_code_seq`, RLS `service_role`-only và RPC `public.complete_payment_transaction(...)`. |

---

## 2. Mười một bảng thực tế trên Supabase

### 2.1. `public.families`
Quản lý không gian gia phả và gói dịch vụ:
- `id uuid primary key default gen_random_uuid()`
- `name text not null` (1–120 ký tự sau `btrim`)
- `plan text not null default 'payg'` (`'small' | 'big' | 'payg'`)
- `member_limit int` (`> 0` hoặc `null` với gói `payg`)
- `created_at timestamptz not null default now()`
- RLS bật, thu hồi mọi quyền truy cập trực tiếp từ `anon`/`authenticated`; chỉ đọc gián tiếp qua `get_family_access()` / `list_my_families()` và ghi qua `provision_family()` (`service_role`).

### 2.2. `public.family_accounts`
Ánh xạ người dùng Supabase Auth với từng gia phả và vai trò:
- `user_id uuid references auth.users(id) on delete cascade`
- `family_owner_id uuid references public.families(id) on delete cascade`
- `role text not null default 'Member'` (`'Admin' | 'Member'`), `is_locked boolean not null default false`
- Khóa chính tổng hợp: `primary key (user_id, family_owner_id)`.
- RLS `account_self_read`: `authenticated` chỉ tự đọc bản ghi của chính mình (`user_id = auth.uid()`).

### 2.3. `public.family_members`
Lưu cây thành viên gia phả (`id`, `owner_id` → `families.id`, `name`, `role`, `generation` `1..20`, `birth_year`, `death_year`, `southern_rank`, `father_id`, `mother_id`, `spouse_id` với FK kép cùng `owner_id`, chống vòng lặp & tuổi cha/mẹ hơn con `>= 12` năm). RLS `family_members_select` ẩn hồ sơ `is_hidden` với `Member`.

### 2.4. `public.deceased_profiles`
Hồ sơ thờ cúng và bài vị số gắn 1-1 với `family_members` (`member_id`, `owner_id`, `lunar_day`, `lunar_month`, `death_lunar_year`, `death_lunar_leap`, `leap_policy`, `default_worship_time`, `eve_worship_time`, `notes`, `honorific`, `portrait_url`, `biography`, `grave_location`, `grave_map_url`, `is_hidden`).

### 2.5. `public.favorite_foods`
Món ăn ưa thích khi cúng giỗ (`id`, `member_id`, `owner_id`, `name`, `unique (member_id, name)`).

### 2.6. `private.hh_revoked_sessions`
Danh sách phiên JWT đã đăng xuất (`session_id`, `user_id`). Thu hồi toàn bộ quyền từ `public`, `anon`, `authenticated`.

### 2.7. `public.memorial_tasks` (`202612130001`)
Công việc chuẩn bị lễ giỗ theo từng gia đình và dịp giỗ:
- `id uuid primary key`, `family_owner_id uuid references public.families(id) on delete cascade`
- `occasion_key text` (`1..160`), `title text` (`1..120`), `due text` (`<= 30`), `done boolean`, `assigned_to uuid`, `created_by uuid`, `created_at`, `updated_at`.
- Index: `(family_owner_id, occasion_key, created_at)`.
- Trigger `memorial_tasks_guard_write`: kiểm tra `assigned_to` thuộc `family_accounts` cùng gia đình và chặn `Member` sửa bất kỳ cột nào ngoài `done` (chỉ được cập nhật task chưa gán hoặc gán cho chính `auth.uid()`).

### 2.8. `public.memorial_households` (`202612130001`)
Danh sách hộ gia đình khách mời theo dịp giỗ:
- `id uuid primary key`, `family_owner_id uuid references public.families(id) on delete cascade`
- `occasion_key text` (`1..160`), `name text` (`1..100`), `invited boolean`, `response text` (`'' | 'Chưa trả lời' | 'Có về' | 'Không về'`), `people integer` (`1..50` khi và chỉ khi `response = 'Có về'`, ngược lại `NULL`).
- RLS: `private.hh_can_read_family` cho `SELECT`, `private.hh_is_family_admin` cho `INSERT`/`UPDATE`/`DELETE`.

### 2.9. `public.family_memories` (`202612130002`)
Bài viết kỷ niệm gia đình:
- `id uuid primary key`, `family_owner_id uuid references public.families(id) on delete cascade`, `author_id uuid`, `author_name text` (`1..120`), `occasion_key text` (`1..160`), `occasion_title text` (`1..160`), `title text` (`1..140`), `content text` (`1..2000`), `media jsonb` (array), `created_at`, `updated_at`.
- Trigger `family_memories_guard_update`: khóa `id`, `family_owner_id`, `created_at` và chỉ `Admin` mới đổi được `author_id`.
- RLS: mọi thành viên hoạt động trong gia đình được đọc/tạo (`author_id = auth.uid()`); chỉ tác giả hoặc Admin cùng gia đình được sửa/xóa.

### 2.10. `public.family_memory_likes` (`202612130002`)
Lượt thích bài viết ký ức:
- `memory_id uuid references public.family_memories(id) on delete cascade`, `family_owner_id uuid references public.families(id) on delete cascade`, `user_id uuid`, `created_at`, `primary key (memory_id, user_id)`.
- RLS: kiểm tra bài viết thuộc đúng `family_owner_id` và người thích là thành viên hoạt động (`user_id = auth.uid()`).

### 2.11. `public.payment_transactions` (`202612140001` — `S3-01`)
Lưu giao dịch thanh toán idempotent và webhook audit logs (theo [adr-payment-and-security.md](../architecture/adr-payment-and-security.md)):
- `id uuid primary key`, `order_code bigint unique` (mặc định từ sequence `public.payment_order_code_seq`, bắt đầu từ `100001`), `idempotency_key text unique`.
- `provider` (`'payos' | 'vnpay' | 'sepay' | 'mock'`), `provider_tx_id`, `plan_id` (`'small' | 'big' | 'payg'`), `seat_count >= 1`, `amount_vnd > 0`.
- `buyer_email`, `buyer_full_name`, `family_name`, `status` (`'pending' | 'paid' | 'failed' | 'expired' | 'refunded'`), `checkout_url`, `qr_code`, `webhook_verified`, `raw_webhook`.
- `provisioned_family_id`, `provisioned_user_id`, `expires_at`, `paid_at`, `created_at`, `updated_at`.
- Trigger `payment_transactions_touch_updated_at`; RLS bật, thu hồi toàn bộ quyền từ `public`, `anon`, `authenticated`; chỉ `service_role` được đọc/ghi trực tiếp và gọi `complete_payment_transaction(...)`.

---

## 3. Hàm nội bộ (`private`) & Public RPCs (`SECURITY DEFINER`)

### Hàm nội bộ trong schema `private`
- `private.hh_session_revoked()`, `private.hh_family_owner(require_admin)`, `private.hh_is_admin()`, `private.hh_can_read_member(member)`
- `private.hh_can_read_family(target_family_owner_id)` & `private.hh_is_family_admin(target_family_owner_id)` (`S3-07`)
- `private.hh_portrait_family(object_name, require_admin)` (bucket `portraits`)
- `private.hh_memories_family(object_name, require_write)` (bucket `memories`: kiểm tra `<family_owner_id>/<author_id>/...`; Member chỉ ghi/xóa trong thư mục `auth.uid()` của mình, Admin ghi/xóa mọi thư mục trong gia đình)

### Public RPCs cho `authenticated` / `service_role`
- `get_family_access()`, `list_my_families()`, `list_family_accounts()`, `add_family_account(...)`, `change_family_account(...)`, `revoke_family_session()`
- `save_family_member(...)` (23 tham số), `set_deceased_hidden(...)`
- `provision_family(p_user_id, p_name, p_plan, p_member_limit)` (`service_role` only)
- `complete_payment_transaction(p_order_code, p_user_id, p_member_limit, p_provider_tx_id, p_raw_webhook, p_webhook_verified)` (`service_role` only — khóa `FOR UPDATE` để cấp gia đình idempotent khi webhook retry)

---

## 4. Private Storage Buckets (`portraits`, `memories`)

1. **`portraits`:** private bucket cho ảnh thờ (`<family_owner_id>/<timestamp>-<rand>.<ext>`, signed URL 300s, chỉ Admin ghi/xóa).
2. **`memories`:** private bucket cho ảnh/video kỷ niệm (`<family_owner_id>/<author_id>/<filename>`, ảnh `<= 5MB`, video `<= 25MB`, thành viên hoạt động trong gia đình được đọc; tác giả hoặc Admin cùng gia đình được ghi/xóa).

---

## 5. Bổ sung Migration v2 (`supabase/migrations_v2/` — Sprint 4)

### 5.1. `v2-08` — `202612230001_v2_notification_dedup.sql` (`S4-05`)
- Mở rộng `public.notifications`:
  - `event_id uuid references public.memorial_events(id) on delete cascade`
  - `reminder_stage smallint` (`check (reminder_stage is null or reminder_stage in (1, 3, 7))`)
  - `dedup_key text` kèm unique partial index `notifications_dedup_key_uniq` (`where dedup_key is not null`)
  - Unique partial index `notifications_user_event_stage_uniq` trên `(user_id, event_id, reminder_stage)` (`where event_id is not null and reminder_stage is not null`)
  - `email_sent boolean not null default false`, `email_provider text`
- Mở rộng `public.user_profiles`:
  - `email_reminders_enabled boolean not null default true`
- Đồng bộ idempotent trong `server/src/local-db/local-db.service.ts` và kiểm chứng bởi `server/test/v2-migration-check.mjs`.
