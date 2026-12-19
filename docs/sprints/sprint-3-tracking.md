# Theo dõi Tiến độ Sprint 3 (`sprint-3-tracking.md`)

> Tài liệu theo dõi sống duy nhất cho Sprint 3 (chu kỳ 5 ngày, `v0.3.0-sprint3`). Cập nhật trạng thái ngay trong PR hoàn thành từng task theo quy tắc **PR Doc-Sync** tại [doc-reorg-and-process.md](./doc-reorg-and-process.md).

---

## 1. Bảng Tiến độ Tasks (`S3-00` .. `S3-08`)

| ID | Nhánh chuẩn | Task | Owner | Prio | SP | Trạng thái | PR / Bằng chứng kiểm chứng |
|---|---|---|---|---|---:|---|---|
| **S3-00** | `chore/s3-00-repo-hygiene` | Merge PR vệ sinh repo, bật GitHub Ruleset `main` & chốt bộ tài liệu Sprint 3 | Trường | P0 | 1 | Done | Hoàn tất: PR `#11` (`1eee250`) đã merge (CI 3/3 jobs xanh), bộ tài liệu Sprint 3 hợp nhất qua PR `#12`, đã xóa nhánh `chore/s3-00-repo-hygiene`. |
| **S3-01** | `feat/s3-01-payment-schema` | Migration `payment_transactions` + RLS + test migration/DB | Phong | P0 | 2 | Done | Migration `202612140001_payment_transactions.sql`, RLS `service_role`-only, RPC `complete_payment_transaction`, kiểm chứng qua `test:migrations` & `test:db`. |
| **S3-02** | `feat/s3-02-payos-provider-webhook` | `PaymentProvider` (`Mock`/`PayOS`), Webhook HMAC-SHA256 idempotent & API tra đơn | Phong | P0 | 4 | Done | `PaymentProvider` (`Mock`/`PayOS`), `POST /api/payments/webhook/payos` verify HMAC (`timingSafeEqual`) + RPC `complete_payment_transaction`, `GET /api/plans/orders/:orderCode` không lộ mật khẩu, unit & E2E tests xanh. |
| **S3-03** | `feat/s3-03-security-hardening` | `@nestjs/throttler` đa tầng, `trust proxy` & Email Verification Hardening | Phong + Trường | P0 | 3 | Done | Hoàn tất đầy đủ: `AppThrottlerGuard` đa tầng, `trust proxy = 1`, `@SkipThrottle()` cho PayOS webhook, `provisionAuthUser` (`AUTH_INVITE_MODE=email\|temp_password`) cho `AccountsService` & `PlansService` (chỉ tạo/kích hoạt user sau webhook `paid`), unit + E2E `429` xanh. |
| **S3-04** | `feat/s3-04-purchase-ui-polling` | `PurchasePage` & `Receipt`: VietQR/redirect PayOS, polling đơn & nhãn Sandbox | Vân | P0 | 3 | Done | Hoàn tất `PurchasePage` & `Receipt`: sinh `idempotency_key`, cấu hình `seat_count` cho gói `payg`, màn hình chờ VietQR + polling `GET /api/plans/orders/:orderCode` (3s/lần), badge `[SANDBOX / MOCK PAYMENT]` trên Success & Biên nhận A4, cập nhật `verify-plans.mjs` & `verify-api.mjs`. |
| **S3-05** | `feat/s3-05-calendar-ics-export` | Xuất lịch giỗ `.ics` chuẩn RFC 5545 (cả năm & từng dịp) + nút tải FE | Vinh | P0 | 2 | Done | `server/src/family/ics.ts` + `GET /api/family/memorials.ics` (VTIMEZONE `Asia/Ho_Chi_Minh`, Tiên thường + Chính giỗ, `VALARM` `-P3D`/`-P1D`, line-folding UTF-8), nút tải trên `CalendarPage` & `HomePage`, `ics.spec.ts` + `family.e2e-spec.ts` + `client check` xanh. |
| **S3-06** | `feat/s3-06-preparation-assignees` | Nối phân công người phụ trách (`assigned_to`) trên BE & UI Chuẩn bị lễ / Trang chủ | Vân + Vinh | P1 | 3 | Done | Bổ sung `GET /api/preparations/assignees` (Admin & Member) và `assigned_to_name`; UI `PreparationPage` dropdown chọn người phụ trách + badge trạng thái quyền tick; `HomePage` "Việc của tôi" lọc việc được gán cho user/chưa phân công; unit, E2E & `client check` xanh. |
| **S3-07** | `docs/s3-07-qa-and-doc-sync` | Kiểm thử hồi quy tích hợp, cập nhật SSOT `docs/` & gắn tag `v0.3.0-sprint3` | Trường + Cả nhóm | P1 | 2 | Done | Hồi quy toàn phần xanh (`client check`, `server` lint 0w / 66 unit / 32 E2E / 12 migrations fresh+upgrade / DB RLS fresh+memorials+upgrade / build); `docker compose up --build` qua Nginx `:5173` xanh (đồng bộ biến env Sprint 3 + cô lập volume `/usr/src/app/dist` trong `docker-compose.yml` & bổ sung IPv6 `listen [::]:80;` cho `client/nginx.conf`); đồng bộ toàn bộ SSOT `docs/` & `README.md` (`0` broken links) và ghi nhận Sprint 3 Review/Retrospective (chờ merge PR để gắn tag `v0.3.0-sprint3` trên `main`). |
| **S3-08** | `test/s3-08-playwright-smoke` | *(Stretch)* Bộ Playwright E2E smoke cho 4 luồng lõi | Vinh | P2 | 2 | Pending | Phụ thuộc `S3-04`, `S3-05` (chỉ làm sau khi xong P0 + P1). |

---

## 2. Đăng ký thứ tự Migration Sprint 3

> Quy tắc khóa xung đột: mọi migration mới phải đăng ký trước tại đây và tuân theo định dạng `YYYYMMDDNN_<name>.sql` (được kiểm tra tự động bởi job `Repo Hygiene`).

| Thứ tự | Tệp migration | Task | Owner | Trạng thái | Ghi chú |
|---:|---|---|---|---|---|
| 12 | `supabase/migrations/202612140001_payment_transactions.sql` | `S3-01` | Phong | Done (PR) | Migration duy nhất của Sprint 3 (`public.payment_transactions` + RLS `service_role`-only + `complete_payment_transaction`). |

---

## 3. Checkpoints Sprint 3 (5 ngày)

| Mốc | Thời điểm | Điều kiện đạt mốc | Trạng thái |
|---|---|---|---|
| **Checkpoint 1** | Cuối Ngày 2 | `S3-00`, `S3-01`, `S3-05` đã merge `main` xanh CI; contract API `S3-02` đã chốt cho FE `S3-04`. | Done |
| **Checkpoint 2** | Cuối Ngày 4 | Toàn bộ P0 (`S3-00`..`S3-05`) & `S3-06` đã merge `main`; đóng feature freeze tối Ngày 4. | Done |
| **Release `v0.3.0-sprint3`** | Chiều Ngày 5 | Hồi quy Docker Compose + CI xanh 100%, SSOT `docs/` đồng bộ (`S3-07`), gắn tag `v0.3.0-sprint3`. | Ready to Tag (sau khi merge PR `S3-07`) |

---

## 4. Sprint 3 Review & Retrospective (`v0.3.0-sprint3`)

### 4.1. Kết quả bàn giao (Sprint Review)
- **Hoàn thành cam kết P0 + P1:** **8/8 tasks (`S3-00`..`S3-07`) = 20/20 SP** đã hoàn thiện trên `main` (PR `#11`..`#16` đã merge; `S3-07` nộp PR đồng bộ SSOT & kiểm thử hồi quy). Task stretch P2 `S3-08` (Playwright E2E smoke) chuyển tiếp sang Sprint 4 theo đúng ranh giới ưu tiên.
- **Năng lực mới phát hành:**
  1. **Thanh toán & Toàn vẹn giao dịch (`S3-01`, `S3-02`, `S3-04`):** Bảng `public.payment_transactions` (migration #12, RLS `service_role`-only, RPC `complete_payment_transaction` khóa `FOR UPDATE`), tầng trừu tượng `PaymentProvider` (`Mock` / `PayOS`), webhook HMAC-SHA256 idempotent (`timingSafeEqual`), polling `GET /api/plans/orders/:orderCode` không lộ mật khẩu tạm, UI VietQR/polling, `idempotency_key`, `seat_count` cho gói `payg` và badge `[SANDBOX / MOCK PAYMENT]`.
  2. **Gia cố Bảo mật (`S3-03`):** `@nestjs/throttler` đa tầng (`AppThrottlerGuard`, `trust proxy = 1`, `@SkipThrottle()` cho PayOS webhook) và `provisionAuthUser()` (`AUTH_INVITE_MODE=email|temp_password`).
  3. **Giá trị sử dụng lõi (`S3-05`, `S3-06`):** Xuất lịch giỗ `.ics` chuẩn RFC 5545 (`VTIMEZONE` `Asia/Ho_Chi_Minh`, Tiên thường + Chính giỗ, `VALARM` `-P3D`/`-P1D`, nút tải cả năm & từng dịp) và phân công người phụ trách `assigned_to` (`GET /api/preparations/assignees`, dropdown/badge trên `PreparationPage`, lọc "Việc của tôi" trên `HomePage`).
- **Kết quả kiểm thử hồi quy (`S3-07`, Node `v22.14.0`):**
  - `client`: `typecheck`, `eslint` (`0` warnings), 5 script `verify:*`, `vite build` — **Pass**.
  - `server`: `oxlint` (`0` warnings / `0` errors), **10 unit suites / 66 tests**, **6 E2E suites / 32 tests**, `test:migrations` + `test:migrations:upgrade` (12 migrations), `test:db` + `test:db:memorials` + `test:db:upgrade`, `tsc` build — **Pass**.
  - **Docker Compose + Nginx:** `docker compose config --quiet` và `docker compose up -d --build` (`node:22-alpine` + `nginx:alpine`) chạy xanh; smoke check qua `http://localhost:5173` xác nhận SPA fallback (`200`), proxy `/api/plans` (`200`), `@SkipThrottle()` trên `/api/payments/webhook/payos` và rate limit `429` sau ngưỡng `3/60s` trên `/api/plans/checkout`.
  - **SSOT Markdown Links:** `14/14` tệp SSOT (`README.md`, `client/README.md`, `docs/`) có `0` liên kết gãy.

### 4.2. Bài học kinh nghiệm (Retrospective)
- **Điểm làm tốt (Keep):**
  - Khóa duy nhất 1 migration (`202612140001_payment_transactions.sql`) trong Sprint 3 giúp loại bỏ hoàn toàn xung đột DB giữa các nhánh song song.
  - Bọc cổng thanh toán sau `PAYMENT_PROVIDER=mock|payos` giữ cho dev/CI và demo chạy mượt ngay cả khi chưa gắn khóa PayOS thật.
  - Chạy kiểm thử Docker Compose thật ở `S3-07` đã phát hiện và sửa kịp thời 3 lỗi hạ tầng: thiếu forward các biến env Sprint 3 trong `docker-compose.yml`, thiếu volume `/usr/src/app/dist` làm container ghi đè quyền `root` lên `server/dist` của máy host, và thiếu `listen [::]:80;` trong `client/nginx.conf` (gây lỗi khi truy cập `localhost:5173` qua IPv6).
- **Điểm cần cải thiện cho Sprint 4 (Improve):**
  - Bật auto-delete head branch hoặc dọn nhánh đã merge (`feat/s3-04..06`) ngay sau khi merge PR để giữ danh sách remote branch gọn.
  - Cập nhật `README.md`, `docs/README.md` và `docker-compose.yml` ngay trong từng PR tính năng khi thêm migration/env thay vì dồn sang task QA cuối sprint.
  - Triển khai `S3-08` (Playwright E2E smoke) ở đầu Sprint 4 để tự động hóa kiểm thử giao diện trên trình duyệt thật.

### 4.3. Bước gắn Tag phát hành (sau khi merge PR `S3-07`)
```bash
git checkout main && git pull --ff-only origin main
git tag -a v0.3.0-sprint3 -m "Release v0.3.0-sprint3: PayOS & Security Hardening, ICS export, Preparation assignees, SSOT Doc-Sync"
git push origin v0.3.0-sprint3
```
