# Kế hoạch Sprint 3 — Hương Hỏa (`v0.3.0-sprint3`)

- **Thời lượng:** 1 tuần (5 ngày làm việc, Ngày 1 → Ngày 5)
- **Nhân lực:** 4 thành viên Nhóm 12 (Phạm Minh Trường, Đoàn Tấn Phong, Nguyễn Hữu Tường Vân, Lê Thành Vinh)
- **Mốc phát hành mục tiêu:** `v0.3.0-sprint3`
- **Tài liệu liên quan:** [ADR-001 Payment & Security](../architecture/adr-payment-and-security.md) · [Theo dõi Sprint 3](./sprint-3-tracking.md) · [Quy trình & Doc-Sync](./doc-reorg-and-process.md)

---

## 1. Bối cảnh Baseline & Mục tiêu Sprint 3

### Baseline xuất phát
- **Mốc mã nguồn:** `main` tại tag `v0.2.0-sprint2` (`29a6b3e`) và hợp nhất PR `#11` (`1eee250`) — đã xanh 100% kiểm thử/build trên Node `v22.14.0`, đủ 11 migrations Supabase, persistence thật cho Chuẩn bị lễ & Ký ức, CI workflow, Docker/Nginx và bộ tài liệu SSOT.
- **Tồn đọng mở màn (`S3-00`):** PR `#11` (`chore/s3-00-repo-hygiene` → `main`) đã merge (`1eee250`), dọn root `package.json`/`package-lock.json`, đồng bộ CI & thêm `.github/CODEOWNERS`; còn cần bật GitHub Ruleset bảo vệ nhánh `main`, xóa nhánh `chore/s3-00-repo-hygiene` và mở PR đưa bộ tài liệu Sprint 3 này lên `main`.

### Sprint 3 Goal
1. **Khóa kỷ luật Trunk-Based:** Hoàn tất `S3-00` (bật GitHub Ruleset cho `main`, xóa nhánh đã merge) và áp dụng **1 Task = 1 Branch = 1 PR**.
2. **Thương mại hóa & Gia cố Bảo mật ([ADR-001](../architecture/adr-payment-and-security.md)):** Thay thế mock checkout bằng bảng `payment_transactions`, tích hợp **PayOS** (VietQR + Webhook HMAC-SHA256 idempotent, bọc sau feature flag `PAYMENT_PROVIDER=mock|payos`), bật `@nestjs/throttler` + `trust proxy` và siết xác minh email trước khi cấp quyền `Admin`.
3. **Hoàn thiện nhanh giá trị sử dụng (M05 & M04):** Thêm xuất lịch giỗ chuẩn **`.ics` (RFC 5545)** cho điện thoại và nối UI **phân công người phụ trách (`assigned_to`)** trên màn hình Chuẩn bị lễ & Trang chủ.

### Capacity & Phân bổ ưu tiên (5 ngày × 4 người)
- Trừ ~20% cho review PR, daily sync và nghiệm thu → cam kết **20 SP (P0 + P1)** + **2 SP Stretch (P2)**:
  - **P0 (Bắt buộc — 6 tasks / 15 SP):** `S3-00` → `S3-05`
  - **P1 (Hoàn thiện trong sprint — 2 tasks / 5 SP):** `S3-06`, `S3-07`
  - **P2 (Stretch — 1 task / 2 SP):** `S3-08`

---

## 2. Kiến trúc, Quy tắc & Dependency Graph

1. **Feature Flag `PAYMENT_PROVIDER=mock|payos`:** Môi trường dev/CI mặc định chạy `mock` (hiển thị rõ nhãn `[SANDBOX / MOCK PAYMENT]` trên UI); bật `payos` khi có đủ `PAYOS_CLIENT_ID`, `PAYOS_API_KEY`, `PAYOS_CHECKSUM_KEY`. Không bao giờ làm gãy flow tạo gia đình ở môi trường dev/demo.
2. **Tối ưu phân công song song (Vertical Slicing):**
   - Tách hoàn toàn **luồng Payment/Security** (Phong + Trường + Vân nửa sau tuần) khỏi **luồng `.ics` & Gán việc `assigned_to`** (Vinh + Vân đầu tuần) để cả 4 người đều có việc độc lập ngay Ngày 1.
3. **Khóa xung đột Migration:** Sprint 3 chỉ dùng **1 migration duy nhất** là `supabase/migrations/202612140001_payment_transactions.sql` (chốt ở Ngày 1 trong `S3-01`), không ai tạo migration song song.

### Đồ thị phụ thuộc (Dependency Graph)

```text
Ngày 1 (Nền tảng song song):
  [S3-00 Repo Hygiene & Ruleset] (Trường)
  [S3-01 Migration payment_transactions] (Phong) ──► [S3-02 PayOS + Webhook + Order API] (Phong)
                                                          ├──► [S3-03 Throttler + Email Verify] (Phong/Trường)
                                                          └──► [S3-04 PurchasePage VietQR + Polling] (Vân)
  [S3-05 Xuất lịch .ics RFC 5545] (Vinh)  [Độc lập]
  [S3-06 Phân công assigned_to UI/BE] (Vân + Vinh)  [Độc lập với Payment]
                                                                      │
Ngày 5 (Hội tụ): ─────────────────────────────────────────────────────┴──► [S3-07 QA + Doc-Sync] (+ [S3-08 Playwright P2])
```

---

## 3. Backlog Chi tiết Sprint 3 (`S3-00` .. `S3-08`)

| ID | Nhánh chuẩn | Tiêu đề | Prio | SP | Size | Owner | Phụ thuộc |
|---|---|---|---|---:|---|---|---|
| **S3-00** | `chore/s3-00-repo-hygiene` | Merge PR vệ sinh repo, bật GitHub Ruleset `main` & chốt bộ tài liệu Sprint 3 | P0 | 1 | S | Trường | Không |
| **S3-01** | `feat/s3-01-payment-schema` | Migration `payment_transactions` + RLS + test migration/DB | P0 | 2 | S | Phong | S3-00 |
| **S3-02** | `feat/s3-02-payos-provider-webhook` | `PaymentProvider` (`Mock`/`PayOS`), Webhook HMAC-SHA256 idempotent & API tra đơn | P0 | 4 | M | Phong | S3-01 |
| **S3-03** | `feat/s3-03-security-hardening` | `@nestjs/throttler` đa tầng, `trust proxy` & Email Verification Hardening | P0 | 3 | M | Phong + Trường | S3-02 |
| **S3-04** | `feat/s3-04-purchase-ui-polling` | `PurchasePage` & `Receipt`: VietQR/redirect PayOS, polling đơn & nhãn Sandbox | P0 | 3 | M | Vân | S3-02 |
| **S3-05** | `feat/s3-05-calendar-ics-export` | Xuất lịch giỗ `.ics` chuẩn RFC 5545 (cả năm & từng dịp) + nút tải FE | P0 | 2 | S | Vinh | S3-00 |
| **S3-06** | `feat/s3-06-preparation-assignees` | Nối phân công người phụ trách (`assigned_to`) trên BE & UI Chuẩn bị lễ / Trang chủ | P1 | 3 | M | Vân + Vinh | S3-00 |
| **S3-07** | `docs/s3-07-qa-and-doc-sync` | Kiểm thử hồi quy tích hợp, cập nhật SSOT `docs/` & gắn tag `v0.3.0-sprint3` | P1 | 2 | S | Trường + Cả nhóm | S3-03..S3-06 |
| **S3-08** | `test/s3-08-playwright-smoke` | *(Stretch)* Bộ Playwright E2E smoke cho 4 luồng lõi | P2 | 2 | S | Vinh | S3-04, S3-05 |

---

### Đặc tả Acceptance Criteria & Verification cho từng Task

#### `S3-00` — Chốt Repo Hygiene & Bật GitHub Ruleset (P0 · 1 SP · Trường)
- **Trạng thái hiện tại:** Đã hoàn thành (PR `#11` `1eee250` & PR `#12`, CI 3/3 jobs xanh, đã xóa nhánh `chore/s3-00-repo-hygiene`).
- **Files chạm:** [`.github/CODEOWNERS`](../../.github/CODEOWNERS), [`.github/workflows/ci.yml`](../../.github/workflows/ci.yml), [docs/README.md](../README.md), [adr-payment-and-security.md](../architecture/adr-payment-and-security.md), `docs/sprints/sprint-3-plan.md`, [sprint-3-tracking.md](./sprint-3-tracking.md).
- **Acceptance Criteria:**
  - [x] Merge `chore/s3-00-repo-hygiene` vào `main` qua PR `#11` (`1eee250`) với CI xanh 100% (`Repo Hygiene`, `Client Checks`, `Server Checks`).
  - [x] Bật GitHub Ruleset trên `main`: yêu cầu PR + tối thiểu 1 approval + required status checks + auto-delete head branches + chỉ cho Squash/Rebase merge.
  - [x] Xóa nhánh đã merge `chore/s3-00-repo-hygiene` (remote & local) và hợp nhất bộ tài liệu Sprint 3 (`sprint-3-plan.md`, `sprint-3-tracking.md`) vào `main` qua PR riêng.
- **Verification:** Tab GitHub Actions xanh trên `main`; root repo không còn `package.json`/`package-lock.json`; API `branches/main` xác nhận có protection/ruleset.

#### `S3-01` — Migration `payment_transactions` & RLS (P0 · 2 SP · Phong)
- **Files chạm:** `supabase/migrations/202612140001_payment_transactions.sql`, [`server/test/migration-check.mjs`](../../server/test/migration-check.mjs), [`server/test/permissions-db.mjs`](../../server/test/permissions-db.mjs).
- **Acceptance Criteria:**
  - [x] Tạo bảng `public.payment_transactions` đúng đặc tả [adr-payment-and-security.md](../architecture/adr-payment-and-security.md#L50-L83) (gồm `order_code` unique, `idempotency_key` unique, `provider`, `plan_id`, `seat_count >= 1`, `amount_vnd > 0`, `status`, `webhook_verified`, `provisioned_family_id`, `provisioned_user_id`, `expires_at`, `paid_at`).
  - [x] Bật RLS + `REVOKE ALL` từ `public`, `anon`, `authenticated` (chỉ `service_role` thao tác).
  - [x] Bổ sung kiểm tra schema & RLS trong `migration-check.mjs` và `permissions-db.mjs`.
- **Verification:** `npm --prefix server run test:migrations && npm --prefix server run test:db`.

#### `S3-02` — `PaymentProvider` (`Mock` + `PayOS`) & Webhook HMAC Idempotent (P0 · 4 SP · Phong)
- **Files chạm:** [`server/src/plans/plans.service.ts`](../../server/src/plans/plans.service.ts), [`server/src/plans/plans.controller.ts`](../../server/src/plans/plans.controller.ts), `server/src/plans/payment-provider.ts`, `server/src/plans/payos.provider.ts`, `server/src/plans/payments-webhook.controller.ts`, [`server/src/plans/plans.service.spec.ts`](../../server/src/plans/plans.service.spec.ts), `server/test/plans.e2e-spec.ts`.
- **Acceptance Criteria:**
  - [x] Tách interface `PaymentProvider` với `MockPaymentProvider` và `PayOSPaymentProvider`, chọn qua `PAYMENT_PROVIDER=mock|payos` (mặc định `mock`).
  - [x] `POST /api/plans/checkout` nhận `idempotency_key` (và `seat_count` cho gói `payg`), tính `amount_vnd` từ `PLANS` trên server (không tin giá client), lưu `payment_transactions` và trả `{ order_code, provider, status, amount, checkout_url, qr_code, sandbox }` (chế độ `mock` hoàn tất tức thì để không gãy dev/demo; chế độ `payos` trả VietQR/checkout link).
  - [x] `POST /api/payments/webhook/payos`: xác thực chữ ký **HMAC-SHA256** bằng `crypto.timingSafeEqual` với `PAYOS_CHECKSUM_KEY`; đối soát `order_code` & `amount_vnd`; khóa hàng bằng `FOR UPDATE` (hoặc RPC transaction) đảm bảo retry webhook nhiều lần vẫn chỉ cấp đúng **1 gia đình** (`provision_family`).
  - [x] `GET /api/plans/orders/:orderCode`: trả trạng thái đơn (`pending/paid/failed/expired`), `family_name`, `plan`, `amount` — **tuyệt đối không lộ mật khẩu tạm** qua endpoint polling công khai.
- **Verification:** `npm --prefix server test && npm --prefix server run test:e2e` (có test chữ ký hợp lệ, sai chữ ký `401/400`, lệch số tiền, và gọi lặp webhook 2 lần vẫn idempotent).

#### `S3-03` — Security Hardening: Rate Limiting & Email Verification (P0 · 3 SP · Phong + Trường)
- **Files chạm:** [`server/package.json`](../../server/package.json), [`server/src/app.module.ts`](../../server/src/app.module.ts), [`server/src/main.ts`](../../server/src/main.ts), [`server/src/auth/auth.controller.ts`](../../server/src/auth/auth.controller.ts), [`server/src/plans/plans.controller.ts`](../../server/src/plans/plans.controller.ts), [`server/src/plans/plans.service.ts`](../../server/src/plans/plans.service.ts), [`server/src/accounts/accounts.service.ts`](../../server/src/accounts/accounts.service.ts), `server/test/security.e2e-spec.ts`.
- **Acceptance Criteria:**
  - [x] Cài `@nestjs/throttler`, cấu hình giới hạn theo bảng [ADR-001](../architecture/adr-payment-and-security.md#L134-L141): mặc định `60/60s`, `/api/auth/login` `5/60s`, `/api/auth/refresh` & `/password` `10/60s`, `/api/plans/checkout` `3/60s`, `POST /api/accounts` `10/60s`, `@SkipThrottle()` cho webhook PayOS; hỗ trợ override qua `THROTTLE_LIMIT`/`THROTTLE_TTL_MS`.
  - [x] Bật `app.set('trust proxy', 1)` trong `server/src/main.ts` (khớp sẵn `X-Forwarded-For` trong [`client/nginx.conf`](../../client/nginx.conf#L15)).
  - [x] Siết Email Verification: ở chế độ `payos`, không gọi `createUser({ email_confirm: true })` khi đơn còn `pending`; chỉ sau khi webhook `paid` mới tạo/kích hoạt user qua Supabase `inviteUserByEmail` / `generateLink` (kèm cờ cấu hình `AUTH_INVITE_MODE=email|temp_password` để giữ fallback mật khẩu tạm khi chưa cấu hình SMTP hoặc cho người lớn tuổi trong `AccountsService.invite()`).
- **Verification:** `npm --prefix server run lint && npm --prefix server test && npm --prefix server run test:e2e` (có E2E test vượt ngưỡng trả `429 Too Many Requests`).

#### `S3-04` — Cập nhật UI `PurchasePage` & `Receipt` cho PayOS + Polling (P0 · 3 SP · Vân)
- **Files chạm:** [`client/src/lib/api.ts`](../../client/src/lib/api.ts), [`client/src/features/plans/PurchasePage.tsx`](../../client/src/features/plans/PurchasePage.tsx), [`client/src/features/plans/Receipt.tsx`](../../client/src/features/plans/Receipt.tsx), [`client/src/styles/onboarding.css`](../../client/src/styles/onboarding.css), [`client/scripts/verify-plans.mjs`](../../client/scripts/verify-plans.mjs).
- **Acceptance Criteria:**
  - [x] Sinh `idempotency_key` (`crypto.randomUUID()`) cho mỗi phiên checkout, chống double-click tạo 2 đơn; hỗ trợ nhập số ghế khởi tạo khi chọn gói `payg`.
  - [x] Nếu phản hồi là `pending` (chế độ PayOS): hiển thị màn hình quét VietQR / nút mở link thanh toán + tự động polling `GET /api/plans/orders/:orderCode` (3s/lần, dừng khi `paid`/`failed`/`expired` hoặc unmount).
  - [x] Nếu phản hồi có `sandbox: true` (chế độ Mock): hiển thị badge/banner rõ ràng **`[SANDBOX / MOCK PAYMENT]`** trên bước xác nhận và trên biên nhận A4.
  - [x] Khi `paid`: hiển thị biên nhận A4 với `order_code` thật và hướng dẫn kiểm tra email kích hoạt (hoặc đăng nhập ngay nếu tài khoản đã tồn tại).
- **Verification:** `npm --prefix client run check` (gồm cập nhật `verify-plans.mjs`) + test tay trên trình duyệt với cả 2 trạng thái `mock` và `pending → paid`.

#### `S3-05` — Xuất lịch giỗ `.ics` chuẩn RFC 5545 (FR-14 / M05) (P0 · 2 SP · Vinh)
- **Files chạm:** `server/src/family/ics.ts`, `server/src/family/ics.spec.ts`, [`server/src/family/family.controller.ts`](../../server/src/family/family.controller.ts), [`client/src/lib/api.ts`](../../client/src/lib/api.ts), [`client/src/features/calendar/CalendarPage.tsx`](../../client/src/features/calendar/CalendarPage.tsx), [`client/src/features/home/HomePage.tsx`](../../client/src/features/home/HomePage.tsx).
- **Acceptance Criteria:**
  - [x] Endpoint `GET /api/family/memorials.ics?year=YYYY` (tùy chọn `&occasion_key=<key>`) dưới `FamilyAccessGuard` (Admin & Member), tái sử dụng `FamilyService.loadMemorials()` nên tự động tôn trọng RLS `is_hidden`, tháng thiếu 30→29 và quy tắc năm nhuận.
  - [x] Tập tin `.ics` tuân thủ RFC 5545: múi giờ `Asia/Ho_Chi_Minh`, có cả sự kiện **Tiên thường** và **Chính giỗ** với `UID` ổn định (import lại không nhân đôi), gắn 2 `VALARM` nhắc trước **3 ngày (`-P3D`)** và **1 ngày (`-P1D`)**, escape đúng ký tự đặc biệt & line-folding UTF-8.
  - [x] FE thêm nút **"Tải lịch (.ics)"** cả năm trên `CalendarPage` và tải lẻ từng ngày giỗ trên danh sách sắp tới (`fetch` kèm Bearer + `x-family-id` → Blob download).
- **Verification:** Unit test `ics.spec.ts` kiểm tra định dạng RFC 5545 + `npm --prefix client run check` + import thử file `.ics` vào Google Calendar hoặc Apple Calendar.

#### `S3-06` — Phân công người phụ trách (`assigned_to`) trên Chuẩn bị lễ & Trang chủ (P1 · 3 SP · Vân + Vinh)
- **Files chạm:** [`server/src/preparations/preparations.controller.ts`](../../server/src/preparations/preparations.controller.ts), [`server/src/preparations/preparations.service.ts`](../../server/src/preparations/preparations.service.ts), [`server/src/preparations/preparations.service.spec.ts`](../../server/src/preparations/preparations.service.spec.ts), [`client/src/lib/api.ts`](../../client/src/lib/api.ts), [`client/src/features/preparation/PreparationPage.tsx`](../../client/src/features/preparation/PreparationPage.tsx), [`client/src/features/home/HomePage.tsx`](../../client/src/features/home/HomePage.tsx).
- **Acceptance Criteria:**
  - [x] BE bổ sung `GET /api/preparations/assignees` (hoặc trả kèm trong `GET /api/preparations`) danh sách thành viên đang hoạt động (`user_id`, `full_name`) cho mọi thành viên cùng gia đình (giải quyết việc `GET /api/accounts` đang `@AdminOnly()`), đồng thời gắn `assigned_to_name` cho mỗi task.
  - [x] UI `PreparationPage`: modal thêm/sửa việc của Admin có dropdown chọn **"Người phụ trách"** (*Chưa phân công* hoặc thành viên trong họ); danh sách việc hiển thị rõ tên người phụ trách; Member thấy rõ việc nào mình được phép tick hoàn thành (`canToggleMemorialTask`).
  - [x] UI `HomePage`: widget **"Việc của tôi"** ưu tiên lọc/hiển thị rõ các việc được gán cho `user.id` hoặc chưa phân công.
- **Verification:** `npm --prefix server test && npm --prefix server run test:e2e && npm --prefix client run check`.

#### `S3-07` — Kiểm thử hồi quy, Cập nhật SSOT & Release `v0.3.0-sprint3` (P1 · 2 SP · Trường + Cả nhóm)
- **Files chạm:** [`docker-compose.yml`](../../docker-compose.yml), [`.env.example`](../../.env.example), [`client/nginx.conf`](../../client/nginx.conf), [`README.md`](../../README.md), [`docs/README.md`](../README.md), [system-architecture.md](../architecture/system-architecture.md), [adr-payment-and-security.md](../architecture/adr-payment-and-security.md), [api-reference.md](../api/api-reference.md), [schema-and-migrations.md](../database/schema-and-migrations.md), [supabase-setup.md](../database/supabase-setup.md), [development.md](../guides/development.md), [testing-and-qa.md](../guides/testing-and-qa.md), [sprint-3-tracking.md](./sprint-3-tracking.md).
- **Acceptance Criteria:**
  - [x] Toàn bộ CI + chạy tay trên Docker Compose (`docker compose up --build`) qua Nginx đều xanh cho các luồng: Purchase (Mock + PayOS sandbox), Throttle `429`, `.ics` download, phân công `assigned_to`.
  - [x] Cập nhật đầy đủ 12 migrations, endpoints mới (`/api/payments/webhook/payos`, `/api/plans/orders/:orderCode`, `/api/family/memorials.ics`, `/api/preparations/assignees`) và biến env mới (`PAYMENT_PROVIDER`, `PAYOS_*`, `THROTTLE_*`, `AUTH_INVITE_MODE`) trong bộ SSOT `docs/`.
  - [ ] Gắn annotated tag `v0.3.0-sprint3` trên `main` ngay sau khi PR `S3-07` được merge (Sprint Review / Retrospective đã ghi nhận trong [sprint-3-tracking.md](./sprint-3-tracking.md)).
- **Verification:** Toàn bộ bộ lệnh check của `client` & `server` trả về 0; `docker compose config` hợp lệ và smoke test qua Nginx `:5173` xanh.

#### `S3-08` *(Stretch P2)* — Playwright E2E Smoke Suite (P2 · 2 SP · Vinh)
- **Acceptance Criteria:** 4 kịch bản smoke chạy headless trên CI/local: (1) Landing → Services → Purchase (mock), (2) Login → Family Tree & Tablet, (3) Calendar + tải `.ics`, (4) Preparation thêm/gán việc & Memories. Chỉ làm khi toàn bộ `S3-00`..`S3-07` đã xanh.

---

## 4. Lộ trình 5 ngày & Các mốc Checkpoint

| Ngày | Phạm Minh Trường (PO/Lead/DevOps) | Đoàn Tấn Phong (SM/BE-DB) | Nguyễn Hữu Tường Vân (FE) | Lê Thành Vinh (FS/FE-QA) |
|---|---|---|---|---|
| **Ngày 1** | **S3-00:** Bật GitHub Ruleset, dọn nhánh `chore/s3-00-repo-hygiene`, PR tài liệu Sprint 3 | **S3-01:** Migration `202612140001_payment_transactions.sql` + RLS + test | **S3-06 (FE):** Thiết kế/nối dropdown & badge `assigned_to` trên `PreparationPage` | **S3-05 (BE):** Viết `ics.ts` RFC 5545 + `GET /api/family/memorials.ics` + unit test |
| **Ngày 2** | Review `S3-01`, `S3-05`; chuẩn bị env PayOS Sandbox & SMTP test | **S3-02 (Phần 1):** Chốt DTO checkout/order + `PaymentProvider` + `Mock`/`PayOS` | **S3-06 (FE):** Hoàn thiện `HomePage` "Việc của tôi" + mở PR `S3-06` | **S3-05 (FE):** Nút tải `.ics` + mở PR `S3-05`; hỗ trợ BE `assignees` cho `S3-06` |
| **Checkpoint 1 (Cuối Ngày 2)** | `S3-00`, `S3-01`, `S3-05` đã merge `main` xanh CI; contract API `S3-02` đã chốt cho FE `S3-04`. | | | |
| **Ngày 3** | **S3-03 (Phối hợp):** Cấu hình Email Verification + kiểm tra `nginx.conf` `X-Forwarded-For` | **S3-02 (Phần 2):** Webhook HMAC-SHA256 + `FOR UPDATE` idempotent + E2E → mở PR `S3-02` | **S3-04 (Phần 1):** Nối `idempotency_key`, `payg` seats, màn hình VietQR & polling | Review `S3-02`; hỗ trợ hoàn tất & merge `S3-06` |
| **Ngày 4** | Review `S3-03`, `S3-04`; bắt đầu cập nhật SSOT (`S3-07`) | **S3-03:** Cài `@nestjs/throttler`, `trust proxy`, email verify + E2E `429` → mở PR `S3-03` | **S3-04 (Phần 2):** Nhãn `[SANDBOX / MOCK PAYMENT]`, biên nhận A4, `verify-plans.mjs` → mở PR `S3-04` | Test tay tích hợp PayOS sandbox/mock, import `.ics` Google/Apple Calendar; bắt đầu `S3-08` nếu kịp |
| **Checkpoint 2 (Cuối Ngày 4)** | Toàn bộ P0 (`S3-00`..`S3-05`) & `S3-06` đã merge `main`; đóng feature freeze tối Ngày 4. | | | |
| **Ngày 5** | **S3-07:** Hồi quy Docker Compose, hoàn tất SSOT `docs/`, demo & gắn tag `v0.3.0-sprint3` | Fix bug phát sinh từ hồi quy + review Doc-Sync | Fix UI/responsive phát sinh từ hồi quy | Hoàn tất QA checklist (và `S3-08` nếu đạt tiến độ) |

---

## 5. Quản trị Rủi ro & Kế hoạch dự phòng

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
|---|---|---|
| **Chưa kịp duyệt tài khoản PayOS Sandbox/Live trong tuần** | Cao | Bọc sau `PAYMENT_PROVIDER=mock\|payos`. Kiểm chứng đầy đủ `PayOSPaymentProvider` và chữ ký HMAC-SHA256 bằng unit/E2E test dùng vector ký thật; demo bằng `mock` (có badge `[SANDBOX]`) hoặc chuyển ngay sang `payos` khi có key. |
| **Chưa cấu hình SMTP/Resend cho Supabase Auth** | Trung bình | Dùng cờ `AUTH_INVITE_MODE=email\|temp_password`: mặc định giữ luồng an toàn không cấp `email_confirm: true` khi đơn `pending`, và cho phép bật gửi email kích hoạt ngay khi điền SMTP trên Supabase Dashboard. |
| **`@nestjs/throttler` làm fail E2E test hàng loạt** | Trung bình | Đọc `THROTTLE_LIMIT` / `THROTTLE_TTL_MS` từ env (hoặc tắt ở các spec không test throttle), chỉ bật giới hạn chặt trong `security.e2e-spec.ts` và môi trường staging/prod. |
| **Xung đột file `plans.service.ts` giữa `S3-02` và `S3-03`** | Thấp | Hai task chạy tuần tự bởi cùng owner chính (`S3-02` merge Ngày 3 → `S3-03` tách mới từ `main` Ngày 3–4). |
| **Phạm vi 5 ngày bị tràn nếu cố thêm tính năng M04 lớn** | Trung bình | Giữ cứng ranh giới: **KHÔNG đưa** RSVP Guest `/rsvp/:token`, Sổ thu chi, Nhật ký giỗ hay Nhắc hẹn Email định kỳ vào Sprint 3 — đưa vào backlog **Sprint 4**. |

---

## 6. Definition of Done (DoD)

1. **100% PR đi qua nhánh riêng & CI xanh:** Không commit trực tiếp vào `main`; mỗi PR có `>= 1` peer review và xanh đủ 3 job (`Repo Hygiene`, `Client Checks`, `Server Checks`).
2. **Bảo mật & Toàn vẹn giao dịch:** `payment_transactions` khóa RLS `service_role`-only; webhook verify HMAC bằng `timingSafeEqual` + idempotent khi retry; rate-limit có E2E test trả `429`.
3. **Đồng bộ SSOT (`PR Doc-Sync`):** Mọi migration, endpoint, biến env mới được cập nhật trong `docs/` ngay trong Sprint 3; gắn tag `v0.3.0-sprint3`.
