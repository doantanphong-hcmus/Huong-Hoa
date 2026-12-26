# Đặc tả REST API — Hương Hỏa (`server/`)

Tài liệu này là **Single Source of Truth (SSOT)** cho hợp đồng giao tiếp HTTP giữa Frontend (`client/src/lib/api.ts`) và Backend NestJS (`server/src/`).

- **Base URL (dev):** `http://localhost:3000` (Vite dev server proxy `/api` → `http://localhost:3000`; trong Docker Nginx proxy `/api/` → `http://server:3000`).
- **Định dạng:** `application/json` (trừ upload ảnh thờ / media kỷ niệm dùng `multipart/form-data`).
- **Xác thực & Ngữ cảnh gia đình:**
  - `Authorization: Bearer <access_token>` (JWT từ Supabase Auth).
  - `x-family-id: <family_uuid>` (UUID của `public.families.id`). Bắt buộc khi người dùng thuộc nhiều gia đình; nếu chỉ có 1 gia đình, `private.hh_family_owner()` tự suy ra gia đình duy nhất đó.

---

## 1. Bảo vệ truy cập & Mã lỗi chuẩn (`FamilyAccessGuard`)

`FamilyAccessGuard` (`server/src/auth/family-access.guard.ts`) được gắn ở cấp Controller cho `AccountsController`, `FamilyController`, `PreparationsController` và `MemoriesController`:

1. Kiểm tra JWT hợp lệ qua `AuthService.getSessionUser(token, familyId)` (gọi RPC `get_family_access` kèm header `x-family-id`).
2. Nếu `user.must_change_password === true` → trả về `403 Forbidden`:
   ```json
   {
     "message": "Vui lòng đặt mật khẩu mới trước khi tiếp tục.",
     "code": "PASSWORD_CHANGE_REQUIRED"
   }
   ```
3. Kiểm tra vai trò `Admin` / `Member`:
   - Controller/handler gắn `@AdminOnly()` luôn yêu cầu `user.role === 'Admin'`.
   - Handler gắn `@MemberAllowed()` cho phép cả `Admin` và `Member` (quyền sở hữu chi tiết được kiểm tra thêm ở Service và PostgreSQL RLS/Trigger).
   - Mặc định khi không gắn `@MemberAllowed()`: các method khác `GET` yêu cầu `user.role === 'Admin'`; nếu không trả về `403 Forbidden`.
4. Các mã lỗi phổ biến:
   - `401 Unauthorized`: Thiếu/sai Bearer token hoặc `refresh_token` hết hạn.
   - `403 Forbidden` với `code: "ACCESS_REVOKED"`: Tài khoản bị khóa (`is_locked`), chưa có quyền trong gia đình, hoặc phiên đã bị thu hồi (`private.hh_revoked_sessions`).
   - `400 Bad Request`: Dữ liệu đầu vào sai định dạng (bao gồm `x-family-id` không phải UUID hợp lệ) hoặc vi phạm ràng buộc nghiệp vụ/SQL.
   - `409 Conflict`: Trùng lặp hoặc vi phạm ràng buộc duy nhất / hết chỗ gói (`P0001`, `23505`).
   - `429 Too Many Requests`: Vượt ngưỡng giới hạn tần suất (`AppThrottlerGuard`).
   - `503 Service Unavailable`: Thiếu cấu hình Supabase hoặc database chưa chạy đủ migration (`PGRST202`).

### Rate Limiting (`@nestjs/throttler` + `trust proxy = 1`)

`server/src/main.ts` bật `app.set('trust proxy', 1)` để đọc đúng IP client từ `X-Forwarded-For` sau Nginx (`client/nginx.conf`). Các ngưỡng mặc định trên cửa sổ `60s` (`THROTTLE_TTL_MS=60000`):

| Nhóm Endpoint | Giới hạn | Khóa định danh (`AppThrottlerGuard`) |
| --- | --- | --- |
| Mặc định toàn cục | `60 / 60s` (`THROTTLE_LIMIT`) | IP client |
| `POST /api/auth/login` | `5 / 60s` | `IP + email` |
| `POST /api/auth/refresh`, `POST /api/auth/password` | `10 / 60s` | IP client |
| `POST /api/plans/checkout` | `3 / 60s` | IP client |
| `POST /api/accounts` | `10 / 60s` | `family:<x-family-id>` (fallback IP nếu thiếu header hợp lệ) |

> Webhook cổng thanh toán (`POST /api/payments/webhook/payos`) được gắn `@SkipThrottle()` và xác thực bằng chữ ký HMAC-SHA256 (`crypto.timingSafeEqual`).

---

## 2. Healthcheck (`AppController`)

- `GET /` — Trả về chuỗi xác nhận dịch vụ từ `AppService`.

---

## 3. Xác thực & Phiên làm việc (`AuthController` — `/api/auth`)

| Method & Path | Auth | Mô tả |
| --- | --- | --- |
| `POST /api/auth/register` | Công khai | **Đã vô hiệu hóa có chủ đích (`403 Forbidden`)**: `"Tài khoản do Admin gia đình cấp. Vui lòng liên hệ Admin để được mời."` |
| `POST /api/auth/login` | Công khai | Đăng nhập email/mật khẩu qua Supabase Auth. Trả về `{ session }`. |
| `POST /api/auth/refresh` | Công khai (`refresh_token`) | Làm mới phiên. Nếu gửi kèm header `x-family-id`, trả luôn thông tin `FamilyAccess` trong `session.user`. |
| `GET /api/auth/session` | Bearer (+ optional `x-family-id`) | Trả về `{ user }` gồm thông tin Auth và `FamilyAccess` (`role`, `family_owner_id`, `family_name`, `plan`, `member_limit`). |
| `GET /api/auth/families` | Bearer | Gọi RPC `list_my_families()`. Chặn nếu `must_change_password === true` (`PASSWORD_CHANGE_REQUIRED`). Trả về mảng `{ family_id, name, role, is_locked, plan, member_count }`. |
| `POST /api/auth/password` | Bearer | Đổi mật khẩu (`8..128` ký tự), gỡ cờ `hh_must_change_password: false` và trả về `{ session }` mới. |
| `POST /api/auth/logout` | Bearer | Thu hồi phiên hiện tại vào `private.hh_revoked_sessions` và gọi Supabase `signOut(..., 'local')`. |

---

## 4. Quản trị tài khoản gia đình (`AccountsController` — `/api/accounts`)

> Bảo vệ bởi `@UseGuards(FamilyAccessGuard)` + `@AdminOnly()`.

| Method & Path | Mô tả | Request / Query | Response |
| --- | --- | --- | --- |
| `GET /api/accounts` | Danh sách tài khoản thuộc gia đình hiện tại (`list_family_accounts` RPC). | Header `x-family-id` | Mảng tài khoản (`user_id`, `email`, `full_name`, `role`, `is_locked`, ...) |
| `POST /api/accounts` | Mời người thân: theo `AUTH_INVITE_MODE` hoặc `invite_mode` (`email` gửi link kích hoạt qua `inviteUserByEmail`, hoặc `temp_password` cấp mật khẩu tạm `xxxx-xxxx-xxxx` với `hh_must_change_password: true`), hoặc gắn user đã có vào gia đình (`add_family_account` RPC). Kiểm tra giới hạn `member_limit` của gói. | `{ "email": "...", "full_name": "...", "role": "Admin" \| "Member", "invite_mode"?: "email" \| "temp_password" }` | `{ "ok": true, "created": boolean, "temp_password": string \| null, "invite_sent"?: true }` |
| `PATCH /api/accounts/:id` | Đổi vai trò hoặc khóa/mở khóa tài khoản (`change_family_account` RPC). Chặn hạ quyền/khóa Admin hoạt động cuối cùng. | `{ "role"?: "Admin" \| "Member", "is_locked"?: boolean }` | `{ "ok": true }` |

---

## 5. Gia phả, Hồ sơ quá cố & Lịch giỗ (`FamilyController` — `/api/family`)

> Bảo vệ bởi `@UseGuards(FamilyAccessGuard)`. `GET` cho phép cả `Admin` và `Member`; `POST`/`PATCH` yêu cầu `Admin`.

| Method & Path | Quyền | Mô tả |
| --- | --- | --- |
| `GET /api/family` | Admin / Member | Đọc `family_members`, `deceased_profiles`, `favorite_foods` (RLS ẩn hồ sơ `is_hidden = true` với `Member`), kèm signed URL 300s cho ảnh thờ trong bucket `portraits`. Trả về `FamilyMemberRecord[]`. |
| `GET /api/family/memorials?year=YYYY` | Admin / Member | Tính lịch giỗ cho 1 năm nguyên trong `1801..2198` qua `buildMemorials()`, đồng thời ghép dữ liệu `tasks` & `households` bền vững từ DB khớp `event.id` (`occasion_key`). Trả về `{ events, warnings }`. |
| `GET /api/family/memorials?years=Y1,Y2,...` | Admin / Member | Tải batch tối đa **3 năm** nguyên trong `1801..2198` với 1 lần đọc gia phả + hydration `tasks`/`households` từ DB. Trả về `{ members, calendars: [{ year, events, warnings }] }`. |
| `GET /api/family/memorials.ics?year=YYYY&occasion_key=<key>` | Admin / Member | (`S3-05`) Xuất lịch giỗ chuẩn **RFC 5545** (`text/calendar; charset=utf-8`), múi giờ `Asia/Ho_Chi_Minh`, gồm sự kiện **Tiên thường** & **Chính giỗ** với `UID` ổn định và 2 `VALARM` (`-P3D`, `-P1D`). Truyền `occasion_key` để tải lẻ 1 dịp giỗ (`404` nếu không tồn tại). |
| `POST /api/family/members` | Admin | Tạo mới hoặc cập nhật thành viên & hồ sơ quá cố qua RPC `save_family_member` (23 tham số). Validate tuổi cha/mẹ cách con `>= 12` năm, không vòng lặp tổ tiên, ngày mất âm lịch hợp lệ theo `lunarToSolar`. Trả về `{ id }`. |
| `PATCH /api/family/members/:id/visibility` | Admin | Ẩn hoặc hiện hồ sơ người quá cố qua RPC `set_deceased_hidden`. Body `{ "hidden": boolean }`. Trả về `{ "ok": true }`. |
| `POST /api/family/portraits` | Admin | Upload ảnh thờ (`multipart/form-data`, field `file`; `<= 5MB`, MIME `image/jpeg`, `image/png`, `image/webp`, `image/gif`) lên private bucket `portraits/<family_owner_id>/...`. Trả về `{ "url": "<signed_url_300s>" }`. |

---

## 6. Chuẩn bị lễ giỗ (`PreparationsController` — `/api/preparations`)

> Bảo vệ bởi `@UseGuards(FamilyAccessGuard)` (`202612130001_s3_07_preparations.sql`).

| Method & Path | Quyền | Mô tả & Payload | Response |
| --- | --- | --- | --- |
| `GET /api/preparations?occasion_key=<key>` | Admin / Member | Lấy danh sách công việc (kèm `assigned_to_name`) và hộ khách mời (lọc theo `occasion_key` nếu truyền). | `200 { tasks: MemorialTaskItem[], households: MemorialHouseholdItem[] }` |
| `GET /api/preparations/assignees` | Admin / Member | (`S3-06`) Danh sách thành viên đang hoạt động (`is_locked = false`) trong gia đình để hiển thị dropdown & nhãn phân công (không lộ email thô cho Member). | `200 PreparationAssignee[]` (`{ user_id, full_name, role }`) |
| `POST /api/preparations/tasks` | Admin | Tạo công việc chuẩn bị mới. Body: `{ occasion_key, title, due?, done?, assigned_to? }`. | `201 MemorialTaskItem` |
| `PATCH /api/preparations/tasks/:id` | Admin | Cập nhật nội dung công việc. Body: `{ title?, due?, done?, assigned_to? }`. | `200 MemorialTaskItem` |
| `PATCH /api/preparations/tasks/:id/status` | Admin / Member (`@MemberAllowed()`) | Đánh dấu hoàn thành/chưa xong (Member chỉ cập nhật được task chưa gán hoặc gán cho chính mình; trigger DB chặn sửa trường khác). Body: `{ done: boolean }`. | `200 MemorialTaskItem` |
| `DELETE /api/preparations/tasks/:id` | Admin | Xóa công việc. | `200 { ok: true, id }` |
| `POST /api/preparations/households` | Admin | Thêm hộ khách mời. Body: `{ occasion_key, name, invited?, response?, people? }` (`response` trong `"" \| "Chưa trả lời" \| "Có về" \| "Không về"`; `people` `1..50` bắt buộc khi và chỉ khi `response === "Có về"`). | `201 MemorialHouseholdItem` |
| `PATCH /api/preparations/households/:id` | Admin | Cập nhật hộ khách mời. Body: `{ name?, invited?, response?, people? }`. | `200 MemorialHouseholdItem` |
| `DELETE /api/preparations/households/:id` | Admin | Xóa hộ khách mời. | `200 { ok: true, id }` |

---

## 7. Ký ức gia đình (`MemoriesController` — `/api/memories`)

> Bảo vệ bởi `@UseGuards(FamilyAccessGuard)` (`202612130002_s3_08_memories.sql`). Media lưu tại private bucket `memories` theo đường dẫn `<family_owner_id>/<author_id>/<filename>`.

| Method & Path | Quyền | Mô tả & Payload | Response |
| --- | --- | --- | --- |
| `GET /api/memories?occasion_key=<key\|all>&page=<n>&limit=<n>` | Admin / Member | Liệt kê bài viết ký ức phân trang kèm `media` (kèm signed URL), số lượt thích `likes` và trạng thái `liked` của người đang đăng nhập. | `200 { memories: MemoryEntryItem[], total: number, page: number, limit: number }` |
| `POST /api/memories/media` | Admin / Member (`@MemberAllowed()`) | Upload media (`multipart/form-data`, field `file`). MIME whitelist: ảnh `image/jpeg\|png\|webp\|gif` `<= 5MB`; video `video/mp4\|webm\|quicktime` `<= 25MB`. | `201 MemoryMediaItem` (`{ id, kind, name, path, url, mime_type, size }`) |
| `GET /api/memories/media/signed-url?path=<storage_path>` | Admin / Member | Xin cấp lại signed URL cho tệp trong bucket `memories` thuộc gia đình hiện tại. | `200 { path, url }` |
| `POST /api/memories` | Admin / Member (`@MemberAllowed()`) | Tạo bài viết ký ức mới. Body: `{ occasionKey, occasionTitle?, title, content, media? }`. | `201 MemoryEntryItem` |
| `PATCH /api/memories/:id` | Tác giả / Admin (`@MemberAllowed()`) | Chỉnh sửa ký ức (chỉ tác giả bài viết hoặc Admin cùng gia đình). Body: `{ occasionKey?, occasionTitle?, title?, content?, media? }`. | `200 MemoryEntryItem` |
| `DELETE /api/memories/:id` | Tác giả / Admin (`@MemberAllowed()`) | Xóa ký ức (tác giả hoặc Admin cùng gia đình). | `200 { ok: true, id }` |
| `POST /api/memories/:id/like` | Admin / Member (`@MemberAllowed()`) | Bật/tắt lượt thích bài viết (`family_memory_likes`). | `201 { id, liked, likes }` |

---

## 8. Gói dịch vụ, Thanh toán PayOS & Webhook (`PlansController` — `/api/plans`, `PaymentsWebhookController` — `/api/payments/webhook`)

| Method & Path | Auth | Mô tả |
| --- | --- | --- |
| `GET /api/plans` | Công khai | Trả về danh sách 3 gói tĩnh `PLANS`: `small` (`99,000` VND/năm, 31 seats), `big` (`249,000` VND/năm, 100 seats), `payg` (`3,500` VND/tài khoản/năm, `member_limit: null`). |
| `POST /api/plans/checkout` | Công khai | Khởi tạo giao dịch `payment_transactions` theo `PAYMENT_PROVIDER=mock\|payos` (mặc định `mock`). Body: `{ plan_id, family_name, email, full_name, idempotency_key?, seat_count? }`. Server tự tính `amount` (`payg` nhân theo `seat_count`, `1..10000`). Chế độ `mock` cấp gia đình ngay (`sandbox: true`); chế độ `payos` trả `status: "pending"`, `order_code`, `checkout_url`, `qr_code` (không cấp gia đình trước khi thanh toán). |
| `GET /api/plans/orders/:orderCode` | Công khai | Tra cứu trạng thái đơn hàng (`pending \| paid \| failed \| expired \| refunded`), trả về `{ order_code, provider, status, plan, seat_count, amount, family_name, family_id, sandbox, expires_at, paid_at }`. Tuyệt đối không trả mật khẩu tạm hoặc payload webhook thô. |
| `POST /api/payments/webhook/payos` | Công khai (HMAC-SHA256) | Nhận webhook từ PayOS: xác thực chữ ký HMAC-SHA256 (`crypto.timingSafeEqual` với `PAYOS_CHECKSUM_KEY`), đối soát `order_code` & `amount`, gọi `complete_payment_transaction` khóa dòng `FOR UPDATE` đảm bảo retry webhook nhiều lần vẫn chỉ cấp đúng **1 gia đình** (`idempotent: true`). |

---

## 9. Thông báo & Nhắc lịch giỗ tự động v2 (`V2NotificationsController` — `S4-05`)

> Bảo vệ bởi `@UseGuards(V2AuthGuard)` (Bearer token phiên v2). Scheduler nội bộ quét định kỳ các dịp giỗ ở 3 mốc **7 / 3 / 1 ngày** trước ngày Chính giỗ (`Asia/Ho_Chi_Minh`, UTC+7), chèn khóa chống trùng `dedup_key` (`memorial_reminder:<user_id>:<event_id>:<stage>`) trước khi gọi `V2MailService` (SMTP / Resend / console fallback).

| Method & Path | Quyền | Mô tả & Payload | Response |
| --- | --- | --- | --- |
| `GET /api/v2/notifications?family_id=<uuid>&limit=<n>` | Thành viên đã đăng nhập | Lấy danh sách thông báo gần nhất của người dùng (lọc theo `family_id` nếu có), kèm `unread_count`, `email_reminders_enabled` và `email_reminders_entitled`. | `200 { notifications, unread_count, email_reminders_enabled, email_reminders_entitled }` |
| `PATCH /api/v2/notifications/:id/read` | Chủ sở hữu thông báo | Đánh dấu đã đọc 1 thông báo (`is_read = true`, `read_at`). Trả `404` nếu không tồn tại hoặc thuộc người khác. | `200 { ok: true, id }` |
| `POST /api/v2/notifications/read-all` | Thành viên đã đăng nhập | Đánh dấu tất cả thông báo chưa đọc của người dùng là đã đọc. Body tùy chọn: `{ family_id?: string }`. | `201 { ok: true, updated_count }` |
| `PATCH /api/v2/notifications/preferences` | Thành viên đã đăng nhập | Bật/tắt nhận email nhắc lịch giỗ cá nhân (`user_profiles.email_reminders_enabled`). Body: `{ email_reminders_enabled: boolean }`. | `200 { ok: true, email_reminders_enabled }` |
| `POST /api/v2/families/:familyId/reminders/trigger` | `owner` / `admin` (`features.email_reminders`) | Kích hoạt quét nhắc lịch 7/3/1 ngày cho gia phả (chống gửi trùng idempotent). Trả `403` (`FEATURE_NOT_IN_PLAN`) với gói `FREE` hoặc `downgraded`. | `201 { reference_date, scanned, created, skipped_duplicates, emails_sent, console_fallbacks }` |

---

## 10. Nhóm API v2 lõi (`/api/v2/*` — Local DB PGlite / PostgreSQL 16)

> Các module v2 chạy độc lập qua `LocalDbService` (`@electric-sql/pglite`), bảo vệ bởi `V2AuthGuard` (trừ các endpoint xác thực/đăng ký, tra cứu link công khai `/rsvp/:token`, `/billing/catalog`, `/billing/orders/by-token/:publicToken`, và webhook PayOS).

### 10.1. Xác thực & Hồ sơ (`V2AuthController` — `/api/v2/auth`)

| Method & Path | Mô tả |
| --- | --- |
| `POST /api/v2/auth/signup`, `POST /api/v2/auth/verify-otp`, `POST /api/v2/auth/resend-otp` | Đăng ký tài khoản & xác thực email qua OTP 6 chữ số (chống brute-force, khóa tạm khi sai quá ngưỡng). |
| `POST /api/v2/auth/login`, `POST /api/v2/auth/refresh`, `POST /api/v2/auth/logout` | Đăng nhập, làm mới phiên và thu hồi phiên (`private.revoked_sessions`). |
| `POST /api/v2/auth/forgot-password`, `POST /api/v2/auth/reset-password` | Khôi phục mật khẩu qua OTP Email. |
| `GET /api/v2/auth/me`, `PATCH /api/v2/auth/profile`, `POST /api/v2/auth/change-password` | Lấy hồ sơ hiện tại, cập nhật thông tin/avatar/SĐT và đổi mật khẩu (yêu cầu mật khẩu cũ). |

### 10.2. Đa gia phả & Phân quyền 5 vai trò (`V2FamiliesController` — `/api/v2/families`)

| Method & Path | Mô tả |
| --- | --- |
| `GET /api/v2/families/invitations/preview` | Xem trước thông tin lời mời qua mã mời (`HH-XXXXXX`) hoặc token. |
| `GET /api/v2/families`, `POST /api/v2/families`, `PATCH /api/v2/families/:familyId` | Liệt kê, tạo mới và cập nhật thông tin gia phả (kèm ảnh đại diện gia phả). |
| `POST /api/v2/families/join`, `GET /api/v2/families/:familyId/overview` | Tham gia gia phả bằng mã mời và lấy tổng quan không gian gia phả. |
| `POST /api/v2/families/:familyId/members`, `GET /api/v2/families/:familyId/memberships` | Thêm thành viên cây gia phả và danh sách tài khoản trong gia phả. |
| `POST /api/v2/families/:familyId/invitations`, `PATCH /api/v2/families/:familyId/memberships/:userId`, `POST /api/v2/families/:familyId/transfer-ownership` | Tạo lời mời qua email/mã, đổi vai trò (`owner`/`admin`/`treasurer`/`editor`/`member`) hoặc khóa/mở khóa, và chuyển quyền Trưởng tộc. |

### 10.3. Gói cước & Thanh toán v2 (`V2BillingController` — `/api/v2/billing`)

| Method & Path | Mô tả |
| --- | --- |
| `GET /api/v2/billing/catalog` | Danh mục gói (`FREE`, `FAMILY_PRO`, `CLAN_PRO`, `CLAN_LIFETIME`) và add-on. |
| `POST /api/v2/billing/checkout-new-family` | Tạo gia phả mới theo luồng chọn gói & thanh toán (trả `public_token` cho `/pay/:token`). |
| `GET /api/v2/billing/families/:familyId`, `POST /api/v2/billing/families/:familyId/preview-upgrade`, `POST /api/v2/billing/families/:familyId/orders` | Xem gói hiện tại/quyền lợi (`v_family_entitlements`), tính bù trừ nâng cấp (proration) và tạo đơn nâng cấp/add-on. |
| `GET /api/v2/billing/orders/by-token/:publicToken`, `POST /api/v2/billing/orders/by-token/:publicToken/sandbox-confirm`, `POST /api/v2/billing/webhooks/payos` | Tra cứu đơn thanh toán hộ (`/pay/:token`), xác nhận Sandbox (`mock`) và endpoint webhook PayOS (`S4-03` `[PROPOSED / đang triển khai]` nối `PaymentProvider` đầy đủ). |

### 10.4. Điều phối lễ giỗ 2 tầng & RSVP công khai (`V2EventsController` — `/api/v2/families/:familyId` & `/api/v2/rsvp`)

| Method & Path | Mô tả |
| --- | --- |
| `GET /api/v2/families/:familyId/events`, `POST .../events`, `GET .../events/:eventId`, `PATCH .../events/:eventId`, `DELETE .../events/:eventId` | Quản lý sổ lễ giỗ theo năm (Giỗ riêng, Hiệp kỵ, Lễ chung dòng họ; chặn trùng cùng năm âm lịch `QD-07`). |
| `GET /api/v2/families/:familyId/events.ics`, `GET .../task-templates` | Xuất lịch giỗ `.ics` (RFC 5545) và lấy danh sách mẫu công việc chuẩn bị. |
| `POST .../events/:eventId/menus`, `POST .../menus/from-favorites`, `PATCH .../menus/:menuId`, `DELETE .../menus/:menuId` | Quản lý thực đơn Mâm cúng / Mâm tiệc và nạp món cụ thích từ hồ sơ gia phả. |
| `POST .../events/:eventId/tasks/apply-template`, `POST .../tasks`, `PATCH .../tasks/:taskId`, `DELETE .../tasks/:taskId` | Quản lý việc cần lo (3 trạng thái, kiểm tra hạn `≤ ngày Chính giỗ` `QD-08`, nhiều người cùng phụ trách). |
| `POST .../events/:eventId/rsvps`, `PATCH .../rsvps/:rsvpId`, `DELETE .../rsvps/:rsvpId` | Quản lý xác nhận tham dự hộ người thân (`4` trạng thái RSVP). |
| `POST .../events/:eventId/invite-links`, `DELETE .../invite-links/:linkId` | Tạo và thu hồi link thiệp mời Zalo công khai. |
| `GET /api/v2/rsvp/:token`, `POST /api/v2/rsvp/:token` | Xem thiệp mời và gửi xác nhận tham dự / lời nhắn thắp hương từ xa (≤ 500 ký tự, không cần đăng nhập). |

### 10.5. Sổ Thu Chi & Hùn Giỗ (`V2FinancesController` — `S4-01`)

> Base path: `/api/v2/families/:familyId/events/:eventId/finances`. Bảo vệ bởi `@UseGuards(V2AuthGuard)`, kiểm tra thành viên đang hoạt động & quyền gói `features.finance` từ `public.v_family_entitlements`. **Chỉ `owner`, `admin`, `treasurer` được ghi/sửa/hủy** (`editor`, `member` chỉ xem minh bạch). Không xóa vật lý — mọi thao tác hủy ghi nhận `voided_at`, `voided_by`, `void_reason` và lưu vết `public.audit_logs`.

| Method & Path | Quyền | Mô tả & Payload |
| --- | --- | --- |
| `GET /` | Thành viên (`features.finance`) | Liệt kê khoản thu/chi phân trang (lọc `?type=all\|contribution\|expense&status=active\|voided\|all&q=&page=`), kèm `summary` (`total_contribution`, `total_expense`, `balance` tính bằng `BigInt` trên server, các bộ đếm) và cờ `can_write`. |
| `POST /` | `owner` / `admin` / `treasurer` | Ghi khoản thu (`contribution`, hỗ trợ `in_kind` hiện vật) hoặc chi (`expense`). Bắt buộc `request_id` (UUID) để chống ghi trùng idempotent (đối chiếu `request_payload`); hỗ trợ đính kèm ảnh chứng từ `receipt` (`JPG`/`PNG`/`WEBP`, `<= 5MB`, kiểm tra magic bytes). |
| `GET /:id` | Thành viên (`features.finance`) | Xem chi tiết 1 giao dịch kèm lịch sử thay đổi `history` từ `public.audit_logs`. |
| `PATCH /:id` | `owner` / `admin` / `treasurer` | Chỉnh sửa giao dịch (không cho đổi `entry_type`, chặn sửa giao dịch đã hủy, bắt buộc `version` khóa lạc quan & `reason` `3..500` ký tự). |
| `POST /:id/void` | `owner` / `admin` / `treasurer` | Hủy mềm giao dịch (bắt buộc `version` khóa lạc quan & `reason` `3..500` ký tự; gọi lặp trên bản đã hủy là idempotent). |
| `GET /:id/receipts/:receiptId` | Thành viên (`features.finance`) | Tải ảnh chứng từ đã lưu trong `public.finance_receipts` (`data_url`) thuộc đúng `family_id` và `finance_id`. |

### 10.6. Local DB Bridge (`V2WorkspaceController` — `/api/v2/workspace`)

Cung cấp các endpoint tương thích hợp đồng v1 trên nền Local DB v2 (`auth/session`, `family*`, `preparations*`, `memories*`, `accounts*`) cho các màn hình Gia phả, Lịch giỗ, Ký ức và Tài khoản.
