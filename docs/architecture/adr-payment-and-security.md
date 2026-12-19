# ADR-001: Tích hợp Cổng Thanh toán & Gia cố Bảo mật (Payment Gateway & Security Hardening)

- **Mã quyết định:** ADR-001 (`S3-12`)
- **Trạng thái:** Accepted & Implemented — Đã triển khai đầy đủ trong Sprint 3 (`S3-01`, `S3-02`, `S3-03`, `S3-04` · `v0.3.0-sprint3`)
- **Phạm vi mã nguồn liên quan (trên `main`):**
  - `supabase/migrations/202612140001_payment_transactions.sql` (`public.payment_transactions`, `public.payment_order_code_seq`, `public.complete_payment_transaction`)
  - `server/src/plans/payment-provider.ts`, `server/src/plans/payos.provider.ts`, `server/src/plans/payments-webhook.controller.ts`, `server/src/plans/plans.service.ts`, `server/src/plans/plans.controller.ts`
  - `server/src/security/throttle.config.ts`, `server/src/security/app-throttler.guard.ts`, `server/src/main.ts`
  - `server/src/accounts/provisioning.ts`, `server/src/accounts/accounts.service.ts`, `server/src/auth/auth.controller.ts`
  - `client/src/features/plans/PurchasePage.tsx`, `client/src/features/plans/Receipt.tsx`, `client/src/features/plans/checkout.ts`
  - `supabase/migrations/202612120001_plan_multi_family.sql` (`public.families`, `public.provision_family()`)

---

## 1. Bối cảnh & Vấn đề (Baseline cuối Sprint 2)

Trên baseline cuối Sprint 2, endpoint `POST /api/plans/checkout` chỉ là **thanh toán mô phỏng (mock)** (đã được thay thế hoàn toàn bởi kiến trúc bên dưới trong Sprint 3):
1. Bất kỳ người dùng ẩn danh nào gọi `POST /api/plans/checkout` đều có thể tạo ngay user trong Supabase Auth (`email_confirm: true`) và gọi `provision_family(...)` để tạo `public.families` mà **không qua thanh toán thật**.
2. Chưa có bảng lưu giao dịch (`payment_transactions`), chưa có idempotency key chống xử lý trùng, và chưa có cơ chế đối soát webhook.
3. Chưa có rate limiting (`@nestjs/throttler`) cho các endpoint nhạy cảm (`/api/auth/login`, `/api/plans/checkout`) và chưa có xác minh quyền sở hữu email trước khi cấp quyền `Admin` gia đình.

Ba gói dịch vụ cần hỗ trợ trong `PLANS`:
- `small`: **99,000 VND / năm** (`member_limit: 31`)
- `big`: **249,000 VND / năm** (`member_limit: 100`)
- `payg`: **3,500 VND / tài khoản / năm** (`member_limit: null`; Sprint 3 cần nhân theo số ghế khởi tạo hoặc chu kỳ nạp)

---

## 2. So sánh Cổng Thanh toán: PayOS vs VNPay vs SePay

| Tiêu chí | **PayOS (VietQR)** | **VNPay (Payment Gateway)** | **SePay (Biến động số dư / VA)** |
| --- | --- | --- | --- |
| **Trải nghiệm người dùng Việt** | Rất tốt: quét VietQR tự điền số tiền & nội dung, hỗ trợ hầu hết app ngân hàng Việt Nam. | Tốt: hỗ trợ VNPAY-QR, thẻ nội địa ATM, thẻ quốc tế Visa/Master, ví VNPAY. | Tốt: chuyển khoản ngân hàng qua VietQR + Virtual Account (VA) / mã giao dịch. |
| **Cơ chế xác thực Webhook** | Chữ ký **HMAC-SHA256** trên dữ liệu giao dịch sắp xếp theo key (`checksumKey`). | Checksum **HMAC-SHA512** trên query string IPN (`vnp_SecureHash`) + đối soát `vnp_TxnRef` & `vnp_Amount`. | Xác thực qua **API Key / Bearer Token** trong header webhook + kiểm tra nội dung chuyển khoản & số tiền (ít chuẩn chữ ký payload hơn PayOS/VNPay). |
| **Hồ sơ pháp lý & Onboarding** | Nhanh (hỗ trợ cá nhân/hộ kinh doanh lẫn doanh nghiệp, kết nối tài khoản ngân hàng trực tiếp). | Chặt chẽ (thường yêu cầu giấy phép ĐKKD doanh nghiệp, ký hợp đồng merchant & duyệt IPN sandbox → prod). | Nhanh (liên kết tài khoản ngân hàng cá nhân/doanh nghiệp qua Open Banking / SMS / VA). |
| **Cấu trúc chi phí** | Miễn phí hoặc phí rất thấp trên mỗi giao dịch VietQR chuyển khoản ngân hàng trực tiếp (tiền về thẳng tài khoản). | Phí % giao dịch + phí cố định tùy phương thức (QR/ATM ~1.1%–1.5%, thẻ quốc tế ~2.5%+); tiền đối soát theo kỳ T+1/T+N. | Thu phí gói theo tháng/lượt giao dịch webhook (tiền chuyển thẳng về tài khoản ngân hàng, 0% chiết khấu trên giá trị đơn với gói cơ bản). |
| **Thời gian tích hợp kỹ thuật** | **Ngắn (1–2 ngày):** REST API tạo link thanh toán + 1 endpoint webhook HMAC-SHA256 + API kiểm tra trạng thái. | **Trung bình (3–5 ngày):** Ký URL redirect, xử lý ReturnURL + IPN riêng, chuẩn hóa mã lỗi VNPay & múi giờ GMT+7. | **Ngắn (1–2 ngày):** Tự sinh QR theo chuẩn VietQR + nhận webhook đối soát mã đơn (`HH<order_code>`). |
| **Độ phù hợp với giá gói Hương Hỏa (`3.5k` – `249k`)** | **Cao nhất:** Gói `payg` mệnh giá nhỏ (3,500 VND hoặc bội số ghế) không bị phí tối thiểu cao ăn mòn; UX quét QR hợp với đối tượng gia đình. | Thấp hơn cho đơn nhỏ dưới 10k; phù hợp hơn khi cần thẻ quốc tế hoặc thanh toán cho kiều bào nước ngoài. | Cao cho chuyển khoản nội địa, nhưng phụ thuộc regex nội dung chuyển khoản nếu không dùng VA riêng. |

### Quyết định kiến trúc (Decision)

1. **Chọn PayOS làm cổng thanh toán chính (Primary Gateway)** cho Sprint 3 vì hỗ trợ VietQR chuẩn, tiền về trực tiếp, xác thực webhook bằng **HMAC-SHA256**, SDK/REST đơn giản (1–2 ngày tích hợp) và phù hợp các gói giá `99k` / `249k` / `payg`.
2. **Thiết kế tầng Payment Abstraction (`PaymentProvider` interface)** trong NestJS để dễ bổ sung **VNPay** (cho thẻ quốc tế / kiều bào) hoặc **SePay** (dự phòng ngân hàng) mà không sửa bảng `payment_transactions`.
3. **Trong khi chưa kích hoạt cổng thật (cuối Sprint 2):** Mọi UI/API liên quan (`PurchasePage`, `Receipt`) phải hiển thị rõ nhãn `[SANDBOX / MOCK PAYMENT]` theo nguyên tắc Contract-First.

---

## 3. Thiết kế Schema `public.payment_transactions` & Luồng Webhook HMAC Idempotent

### 3.1. Schema đã triển khai (`supabase/migrations/202612140001_payment_transactions.sql`)

> Bảng `public.payment_transactions`, sequence `public.payment_order_code_seq`, trigger `payment_transactions_touch_updated_at` và RPC `public.complete_payment_transaction(...)` đã được hợp nhất trên `main` qua `S3-01` và kiểm chứng bởi `test:migrations` / `test:db`.

```sql
create table public.payment_transactions (
  id uuid primary key default gen_random_uuid(),
  order_code bigint not null unique,                 -- Mã đơn số nguyên cho VietQR/PayOS (ví dụ sinh từ sequence)
  idempotency_key text not null unique,              -- Khóa chống tạo trùng đơn từ client (UUID v4)
  provider text not null check (provider in ('payos', 'vnpay', 'sepay', 'mock')),
  provider_tx_id text,                               -- Mã giao dịch phía cổng thanh toán
  plan_id text not null check (plan_id in ('small', 'big', 'payg')),
  seat_count int not null default 1 check (seat_count >= 1),
  amount_vnd int not null check (amount_vnd > 0),
  buyer_email text not null,
  buyer_full_name text not null check (char_length(btrim(buyer_full_name)) between 1 and 120),
  family_name text not null check (char_length(btrim(family_name)) between 1 and 120),
  status text not null default 'pending'
    check (status in ('pending', 'paid', 'failed', 'expired', 'refunded')),
  checkout_url text,
  qr_code text,
  webhook_verified boolean not null default false,
  raw_webhook jsonb,
  provisioned_family_id uuid references public.families(id) on delete set null,
  provisioned_user_id uuid references auth.users(id) on delete set null,
  expires_at timestamptz not null,
  paid_at timestamptz,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index payment_transactions_status_idx on public.payment_transactions(status, created_at);
create index payment_transactions_email_idx on public.payment_transactions(lower(buyer_email));

alter table public.payment_transactions enable row level security;
revoke all on public.payment_transactions from public, anon, authenticated;
-- Chỉ backend (service_role) được đọc/ghi giao dịch và xử lý webhook.
```

### 3.2. Luồng Webhook HMAC & Idempotency End-to-End

```text
Client (PurchasePage)
  │ 1. POST /api/plans/checkout { plan_id, family_name, email, full_name, idempotency_key }
  ▼
NestJS PlansController (Throttled)
  │ 2. Kiểm tra idempotency_key trong payment_transactions:
  │    - Nếu đã có & còn pending -> trả lại checkout_url/order_code cũ.
  │    - Nếu chưa có -> tính amount_vnd từ PLANS (KHÔNG tin giá từ client),
  │      lưu payment_transactions (status = 'pending'), gọi PayOS tạo Payment Link.
  ▼
Client mở VietQR / PayOS Checkout URL
  │ 3. Người dùng chuyển khoản thành công
  ▼
PayOS Server ──► POST /api/payments/webhook/payos (Raw JSON + signature)
  │ 4. Verify HMAC-SHA256 bằng PAYOS_CHECKSUM_KEY (so sánh bằng crypto.timingSafeEqual)
  │    - Sai chữ ký -> trả 401/400 ngay, ghi audit log cảnh báo.
  │ 5. Đối soát order_code, amount_vnd === payload.data.amount, status === '00' (paid)
  │ 6. Khóa transaction theo order_code (`FOR UPDATE` hoặc pg_advisory_xact_lock):
  │    - Nếu transaction.status đã là 'paid' và provisioned_family_id IS NOT NULL:
  │      -> Trả 200 OK (idempotent no-op, KHÔNG tạo gia đình lần 2!).
  │    - Nếu đang 'pending':
  │      a) Tìm/tạo Auth user (xem Mục 4.2 về xác minh email)
  │      b) Gọi RPC provision_family(user_id, family_name, plan_id, member_limit)
  │      c) Cập nhật status = 'paid', webhook_verified = true, paid_at = now(),
  │         provisioned_family_id, provisioned_user_id.
  ▼
Client poll GET /api/plans/orders/:orderCode (hoặc nhận redirect returnUrl)
  │ 7. Khi status === 'paid' -> hiển thị biên lai thật & hướng dẫn đăng nhập/kích hoạt.
```

### 3.3. Quy tắc bất biến an toàn thanh toán

- **Server-authoritative pricing:** Giá tiền (`amount_vnd`) và `member_limit` luôn lấy từ `PLANS` trên server; webhook phải xác nhận `payload.amount >= tx.amount_vnd` trước khi chuyển trạng thái `paid`.
- **Idempotency kép:**
  1. Phía tạo đơn: `idempotency_key` (`unique`) ngăn tạo nhiều QR/link khi user double-click.
  2. Phía webhook: `status = 'paid'` + lock hàng giao dịch (`FOR UPDATE`) bảo đảm PayOS retry webhook nhiều lần vẫn chỉ cấp đúng **1 gia đình**.
- **Rollback an toàn:** Nếu bước `provision_family` lỗi sau khi nhận webhook, transaction giữ trạng thái cần retry (`paid` nhưng `provisioned_family_id IS NULL` hoặc log cảnh báo P0 để worker đối soát lại), tuyệt đối không nuốt lỗi.
- **Không lộ mật khẩu tạm qua polling công khai:** `GET /api/plans/orders/:orderCode` chỉ trả trạng thái đơn (`pending/paid/failed`) và `family_name`; thông tin đăng nhập lần đầu gửi qua email xác thực hoặc phiên kích hoạt một lần.

---

## 4. Đặc tả Gia cố Bảo mật đã triển khai trong Sprint 3 (Security Hardening)

### 4.1. Rate Limiting với `@nestjs/throttler` (`S3-03`)

Đã cài đặt `@nestjs/throttler` trong `server/package.json` và cấu hình đa tầng trong `AppModule`, `server/src/security/throttle.config.ts` và `server/src/security/app-throttler.guard.ts`:

| Nhóm Endpoint | Giới hạn đề xuất | Mục tiêu bảo vệ |
| --- | --- | --- |
| **Mặc định toàn cục (`default`)** | `60 requests / 60s` theo IP | Chống quét API & quá tải cơ bản. |
| **`POST /api/auth/login`** | `5 requests / 60s` theo IP + key `email` | Chống brute-force & credential stuffing vào tài khoản gia phả. |
| **`POST /api/auth/refresh` & `POST /api/auth/password`** | `10 requests / 60s` theo IP/user | Giảm lạm dụng làm mới phiên hoặc thử đổi mật khẩu liên tục. |
| **`POST /api/plans/checkout`** | `3 requests / 60s` theo IP | Ngăn tạo spam đơn thanh toán và user rác trong Supabase Auth. |
| **`POST /api/accounts`** | `10 requests / 60s` theo `family_owner_id` | Ngăn Admin bị chiếm phiên spam tạo tài khoản hàng loạt. |
| **`POST /api/payments/webhook/:provider`** | `@SkipThrottle()` (bảo vệ bằng **HMAC-SHA256** + allowlist IP cổng thanh toán) | Không chặn nhầm webhook retry hợp lệ từ PayOS/VNPay. |

> **Lưu ý hạ tầng:** Khi triển khai sau Nginx reverse proxy (`client/nginx.conf` hoặc Load Balancer), NestJS cần bật `app.set('trust proxy', 1)` (hoặc đọc `X-Forwarded-For` tin cậy) để `ThrottlerGuard` lấy đúng IP thật của client thay vì IP container Nginx.

### 4.2. Xác minh Email trước khi cấp quyền chính thức (`Email Verification Hardening` — `S3-03`)

Trước Sprint 3, cả `PlansService.checkout()` và `AccountsService.invite()` đều gọi `admin.auth.admin.createUser({ ..., email_confirm: true })`, chưa kiểm chứng người tạo gia đình có thực sự sở hữu email nhập vào hay không (nguy cơ đăng ký bằng email người khác hoặc sai chính tả dẫn đến mất quyền khôi phục).

**Triển khai thực tế trong Sprint 3 (`server/src/accounts/provisioning.ts`):**

1. **Với người mua mới qua `PlansService` (Self-service Checkout):**
   - Ở chế độ `PAYMENT_PROVIDER=payos`, không tạo/cấp `email_confirm: true` khi đơn còn `pending`.
   - Chỉ sau khi webhook `POST /api/payments/webhook/payos` xác thực HMAC và đơn chuyển sang `paid`:
     - Nếu `email` chưa tồn tại trong `auth.users`: gọi `provisionAuthUser()` theo cờ `AUTH_INVITE_MODE=email|temp_password` (chế độ `email` gọi `inviteUserByEmail` với `redirectTo: '${APP_URL}/activate'`, không đặt `email_confirm: true`; chế độ `temp_password` làm fallback khi chưa cấu hình SMTP).
     - Nếu `email` đã tồn tại trong `auth.users`: gọi `complete_payment_transaction` gắn gia đình mới vào tài khoản hiện có mà không ghi đè mật khẩu cũ.
2. **Với Admin mời người thân qua `AccountsService.invite()`:**
   - Dùng chung `provisionAuthUser()`, hỗ trợ `AUTH_INVITE_MODE` toàn cục hoặc ghi đè `invite_mode` theo từng request (`email` gửi link kích hoạt qua `inviteUserByEmail`, hoặc `temp_password` cấp mật khẩu tạm dùng 1 lần cho người lớn tuổi).
   - Bắt buộc đổi mật khẩu (`hh_must_change_password: true`) ngay lần đăng nhập đầu tiên vẫn được giữ nguyên qua `FamilyAccessGuard`.
3. **Biến môi trường đang hoạt động trên `main`:**
   - `PAYMENT_PROVIDER` (`mock` | `payos`), `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`, `PAYOS_API_BASE_URL`
   - `THROTTLE_TTL_MS`, `THROTTLE_LIMIT`, `THROTTLE_DISABLED`
   - `AUTH_INVITE_MODE` (`temp_password` | `email`), `APP_URL`
