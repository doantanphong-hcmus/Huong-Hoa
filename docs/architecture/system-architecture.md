# Kiến trúc Hệ thống — Hương Hỏa

![Sơ đồ kiến trúc hệ thống Hương Hỏa](system-architecture.svg)

## 1. Tổng quan kiến trúc 3 tầng

Hương Hỏa tách biệt rạch ròi ba lớp trách nhiệm và không cho Frontend giữ khóa quản trị (`SUPABASE_SECRET_KEY`):

1. **Frontend SPA (`client/`):**
   - React `19.3.1`, TypeScript `5.9.3`, Vite `8.3.8`, 11 tệp CSS thuần trong `client/src/styles/` (tokens chuẩn hóa trong `base.css`, self-hosted `Be Vietnam Pro` & `Lora`; không dùng Tailwind CSS hay UI framework ngoài).
   - Giao tiếp HTTP qua `fetch` trong `client/src/lib/api.ts`: tự động gắn `Authorization: Bearer <access_token>` và `x-family-id: <family_uuid>`, gộp làm mới token đồng thời qua `refreshInFlight`, phát sự kiện `huong-hoa-session-ended` khi phiên hết hạn hoặc bị thu hồi.
   - Điều hướng SPA bằng `history.pushState`/`popstate` trong `client/src/app/App.tsx`; trong Docker được phục vụ qua `nginx:alpine` với `client/nginx.conf` (`try_files $uri $uri/ /index.html;` + proxy `/api/` → `http://server:3000`).

2. **Backend API (`server/`):**
   - NestJS `12` (`^12.0.1`), TypeScript `6`, `@supabase/supabase-js` (`^2.120.0`), `@nestjs/throttler`. Không sử dụng TypeORM ở runtime; `@nestjs/observe` chỉ khởi tạo khi có `OBSERVE_APP_KEY`/`OBSERVE_APP_SECRET` thật.
   - **Bảo mật & Rate Limiting:** `server/src/main.ts` bật `app.set('trust proxy', 1)` khớp `X-Forwarded-For` từ Nginx; `AppThrottlerGuard` (`server/src/security/app-throttler.guard.ts`) áp dụng giới hạn đa tầng (global `60/60s`, login `5/60s`, refresh/password `10/60s`, checkout `3/60s`, accounts invite `10/60s` theo `family:<x-family-id>`, `@SkipThrottle()` cho webhook PayOS). Helper dùng chung `provisionAuthUser()` (`server/src/accounts/provisioning.ts`) hỗ trợ `AUTH_INVITE_MODE=email|temp_password`.
   - Toàn bộ dữ liệu nghiệp vụ đi qua `SupabaseService` (`server/src/supabase/supabase.service.ts`) với 3 chế độ client:
     - `createAnonClient()`: đăng nhập / refresh token.
     - `createUserClient(accessToken, familyId)`: chuyển tiếp JWT người dùng + header `x-family-id` để PostgreSQL RLS và RPC tự kiểm tra quyền.
     - `createAdminClient()`: dùng `SUPABASE_SECRET_KEY` cho các thao tác đặc quyền Auth Admin (tạo/mời user mới, gỡ cờ `hh_must_change_password`, thu hồi phiên) và ghi/đối soát `payment_transactions`.
   - **Lịch âm – dương & Xuất `.ics`:** Triển khai duy nhất ở backend (`server/src/family/lunar.ts`, `server/src/family/memorial.ts`, `server/src/family/ics.ts`) theo thuật toán Hồ Ngọc Đức cho dải năm `1801..2198`, hỗ trợ tháng thiếu (30 → 29), 3 chính sách năm nhuận (`regular`, `leap`, `both`), Tiểu tường / Đại tường / Cát kỵ, lễ Tiên thường và xuất tệp lịch **`.ics` (RFC 5545)** kèm `VTIMEZONE` `Asia/Ho_Chi_Minh` và `VALARM` `-P3D`/`-P1D`.
   - **Modules nghiệp vụ:** `AuthModule`, `AccountsModule`, `FamilyModule`, `PreparationsModule` (`/api/preparations`, gồm `assignees` & `assigned_to`), `MemoriesModule` (`/api/memories`), `PlansModule` (`/api/plans`, `/api/payments/webhook`, `PaymentProvider` `Mock`/`PayOS` với webhook HMAC-SHA256 idempotent).

3. **Supabase Platform (`supabase/migrations/`):**
   - PostgreSQL với **12 migrations** (`202611280001` → `202612140001`), Row Level Security (RLS), triggers kiểm tra quyền ghi và hàm `SECURITY DEFINER` trong schema `public` và `private`.
   - `private.hh_family_owner(require_admin)` đọc JWT `auth.uid()`, kiểm tra `private.hh_revoked_sessions`, đối chiếu header `x-family-id` với `public.family_accounts`, kiểm tra `is_locked` và vai trò `Admin`/`Member`.
   - Giao dịch thanh toán (`public.payment_transactions`) khóa RLS `service_role`-only và cấp gia đình idempotent qua RPC `public.complete_payment_transaction(...)` (`FOR UPDATE`).
   - Hai Private Storage buckets:
     - `portraits`: ảnh thờ lưu theo `<family_owner_id>/...`, signed URL 300s.
     - `memories`: ảnh/video kỷ niệm gia đình lưu theo `<family_owner_id>/<author_id>/...` (ảnh `<= 5MB`, video `<= 25MB`).

## 2. Ranh giới phân quyền đa gia đình (Multi-Family Defense-in-Depth)

Quyền truy cập của mọi thao tác được kiểm chứng độc lập tại **3 lớp**:

1. **UI Layer:** Ẩn nút sửa/ẩn/quản trị đối với `Member`; hiển thị Family Picker khi tài khoản thuộc nhiều gia đình.
2. **API Guard (`FamilyAccessGuard`):** Chặn người dùng chưa đổi mật khẩu tạm (`PASSWORD_CHANGE_REQUIRED`), mặc định yêu cầu `Admin` cho method khác `GET` hoặc `@AdminOnly()`, và mở có kiểm soát cho các hành động Member hợp lệ qua `@MemberAllowed()` (như cập nhật `done` trên công việc chuẩn bị hoặc đăng/thích/sửa ký ức của chính mình).
3. **Database RLS & Triggers:** Ngay cả khi gọi trực tiếp PostgREST/RPC bằng JWT người dùng, các chính sách RLS (`private.hh_can_read_family`, `private.hh_is_family_admin`, `private.hh_memories_family`) và trigger (`private.hh_guard_memorial_task_write`, `private.hh_guard_family_memory_update`) vẫn cô lập triệt để dữ liệu theo `family_owner_id`.

## 3. Lộ trình mở rộng kiến trúc (Sprint 4) `[PROPOSED]`

- **Kiểm thử E2E trình duyệt (`S3-08` stretch):** Bổ sung bộ Playwright E2E smoke headless cho 4 luồng lõi trên CI/local.
- **Mở rộng cổng thanh toán trên `PaymentProvider`:** Bổ sung `VNPayPaymentProvider` (thẻ quốc tế / kiều bào) hoặc `SePayPaymentProvider` mà không cần sửa bảng `payment_transactions` (xem [ADR Payment & Security](adr-payment-and-security.md)).
- **Tính năng nghiệp vụ M04/M05 nâng cao:** RSVP khách mời công khai (`/rsvp/:token`), Sổ thu chi lễ giỗ, Nhật ký giỗ và Nhắc hẹn Email định kỳ.
