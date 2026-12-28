# Kiến trúc Hệ thống — Hương Hỏa

![Sơ đồ kiến trúc hệ thống Hương Hỏa](system-architecture.svg)

## 1. Tổng quan kiến trúc 3 tầng (v1 & v2)

Hương Hỏa tách biệt rạch ròi ba lớp trách nhiệm và không cho Frontend giữ khóa quản trị (`SUPABASE_SECRET_KEY` / `LOCAL_JWT_SECRET`):

1. **Frontend SPA (`client/`):**
   - React `19.3.1`, TypeScript `5.9.3`, Vite `8.3.8`, **Tailwind CSS v4** (`@tailwindcss/vite`) kết hợp 15 stylesheet trong `client/src/styles/` (tokens chuẩn hóa trong `base.css`, self-hosted `Be Vietnam Pro` & `Lora`).
   - **Code-splitting & Footer dùng chung:** `client/src/app/App.tsx` dùng `React.lazy` / `Suspense` tách các trang nặng để giữ chunk JS chính (`dist/assets/index-*.js`) dưới `500 kB`; `AppFooter` (`S4-00b`) gắn thống nhất cho các trang sau đăng nhập & `/services` (ẩn khi `@media print`).
   - Giao tiếp HTTP qua `fetch` trong 2 client:
     - `client/src/lib/api.ts`: API v1 (`/api/*`), tự động gắn `Authorization: Bearer <access_token>` và `x-family-id: <family_uuid>`, gộp làm mới token đồng thời qua `refreshInFlight`, phát sự kiện `huong-hoa-session-ended` khi phiên hết hạn.
     - `client/src/lib/v2Api.ts`: API v2 (`/api/v2/*`) cho OTP Email, đa gia phả 5 vai trò, billing/entitlements, điều phối lễ giỗ 2 tầng, RSVP `/rsvp/:token` và chuông thông báo nhắc lịch (`S4-05`).
   - Điều hướng SPA bằng `history.pushState`/`popstate` trong `client/src/app/App.tsx`; trong Docker được phục vụ qua `nginx:alpine` với `client/nginx.conf` (`try_files $uri $uri/ /index.html;` + proxy `/api/` → `http://server:3000`).

2. **Backend API (`server/`):**
   - NestJS `12` (`^12.0.1`), TypeScript `6`, `@supabase/supabase-js` (`^2.120.0`), `@nestjs/throttler`, `nodemailer` (Gmail SMTP) & `resend`. Không sử dụng TypeORM ở runtime; `@nestjs/observe` chỉ khởi tạo khi có `OBSERVE_APP_KEY`/`OBSERVE_APP_SECRET` thật.
   - **Bảo mật & Rate Limiting:** `server/src/main.ts` bật `app.set('trust proxy', 1)` khớp `X-Forwarded-For` từ Nginx; `AppThrottlerGuard` (`server/src/security/app-throttler.guard.ts`) áp dụng giới hạn đa tầng (global `60/60s`, login `5/60s`, refresh/password `10/60s`, checkout `3/60s`, accounts invite `10/60s` theo `family:<x-family-id>`, `@SkipThrottle()` cho webhook PayOS). Helper `provisionAuthUser()` (`server/src/accounts/provisioning.ts`) hỗ trợ `AUTH_INVITE_MODE=email|temp_password`.
   - **Lớp v1 (Supabase):** `AuthModule`, `AccountsModule`, `FamilyModule`, `PreparationsModule`, `MemoriesModule`, `PlansModule` (`PaymentProvider` `Mock`/`PayOS` với webhook HMAC-SHA256 idempotent), truy vấn qua `SupabaseService` (`createAnonClient` / `createUserClient` / `createAdminClient`).
   - **Lớp v2 (`server/src/v2/` + `server/src/local-db/`):**
     - `LocalDbService` (`@electric-sql/pglite`) tự động chạy chuỗi `supabase/migrations_v2/` & `supabase/seeds_v2/` vào `server/.local-db/huong-hoa-v2` (hoặc `memory://` khi test).
     - `V2AuthModule` (OTP Email, đổi/quên mật khẩu, sửa hồ sơ & avatar), `V2FamiliesModule` (đa gia phả, mã mời `HH-XXXXXX`, 5 vai trò `owner`/`admin`/`treasurer`/`editor`/`member`), `V2BillingModule` (`FREE`, `FAMILY_PRO`, `CLAN_PRO`, `CLAN_LIFETIME`, add-on, `/pay/:token`, `v_family_entitlements`).
     - `V2EventsModule` (điều phối lễ giỗ 2 tầng, `events.ics`, mâm cỗ, việc nhiều người phụ trách, RSVP & public `/api/v2/rsvp/:token`).
     - `V2FinancesModule` (`S4-01`): sổ thu chi & hùn giỗ (`public.memorial_finances` + `public.finance_receipts`), phân quyền `owner`/`admin`/`treasurer` & gate `features.finance`, không xóa vật lý (hủy mềm + `audit_logs`), idempotent qua `request_id` và khóa lạc quan `version`.
     - `V2NotificationsModule` (`S4-05`): scheduler quét nhắc lịch 7/3/1 ngày theo múi giờ `Asia/Ho_Chi_Minh`, chống gửi trùng bằng `dedup_key` & gửi qua `V2MailService` (Gmail SMTP / Resend / console fallback).
     - `V2WorkspaceModule`: cầu nối Local DB cho các trang gia phả, lịch giỗ, ký ức và tài khoản.
   - **Lịch âm – dương & Xuất `.ics`:** Triển khai duy nhất ở backend (`server/src/family/lunar.ts`, `server/src/family/memorial.ts`, `server/src/family/ics.ts`) theo thuật toán Hồ Ngọc Đức cho dải năm `1801..2198`, hỗ trợ tháng thiếu (30 → 29), 3 chính sách năm nhuận (`regular`, `leap`, `both`), lễ Tiên thường / Chính giỗ và xuất `.ics` (RFC 5545).

3. **Tầng Dữ liệu (v1 Supabase & v2 Local DB / PostgreSQL 16):**
   - **v1 (`supabase/migrations/`):** **12 migrations** (`202611280001` → `202612140001`), RLS, triggers, RPC `SECURITY DEFINER` và 2 Private Storage buckets (`portraits`, `memories`).
   - **v2 (`supabase/migrations_v2/`):** **9 migrations** (`202612200001` → `202612240001`) + 3 seeds (`supabase/seeds_v2/`), ràng buộc toàn vẹn `QD-01`..`QD-08`, view quyền lợi `public.v_family_entitlements`, bảng thông báo chống gửi trùng (`dedup_key`), sổ thu chi có lịch sử kiểm toán & `finance_receipts`. Hỗ trợ đồng thời PGlite nhúng và Docker PostgreSQL 16 (`docker-compose.local-db.yml`, `localhost:5432`, DB `huong_hoa_v2`).

## 2. Ranh giới phân quyền đa gia đình (Defense-in-Depth)

Quyền truy cập của mọi thao tác được kiểm chứng độc lập tại **3 lớp**:

1. **UI Layer:** Ẩn/vô hiệu hóa thao tác quản trị theo vai trò (`owner`/`admin`/`treasurer`/`editor`/`member` ở v2; `Admin`/`Member` ở v1) và feature gates từ `v_family_entitlements.features`.
2. **API Guard (`FamilyAccessGuard` / `V2AuthGuard`):** Chặn user chưa đổi mật khẩu tạm, xác minh phiên chưa bị thu hồi, kiểm tra vai trò và gói cước ngay trong transaction/request.
3. **Database RLS & Triggers:** Cô lập dữ liệu triệt để theo `family_id` / `family_owner_id`, khóa các cột bất biến và đảm bảo tính toàn vẹn (`QD-01`..`QD-08`).

## 3. Lộ trình mở rộng kiến trúc (Sprint 4–5) `[PROPOSED / đang triển khai]`

- **`S4-02` (`P4-02`):** Kho Văn khấn tự điền thông tin (`public.ritual_prayer_templates`, gate `features.prayer_book`).
- **`S4-03`:** Tích hợp `PaymentProvider` (PayOS HMAC-SHA256) vào `V2BillingService` & `V2CheckoutPage` / `V2PayForMePage`.
- **`S4-04` (`P4-03`):** Đúc kết kinh nghiệm sau giỗ (`public.memorial_journals`, gợi ý lại năm sau).
- **`S4-06` (`S3-08` carryover):** Playwright E2E Smoke Suite (5 luồng lõi headless trên CI).
- **`P5-04` (Sprint 5):** Migrate bộ `supabase/migrations_v2/` & chuyển Storage ảnh sang Supabase Cloud.
