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
| **S3-07** | `docs/s3-07-qa-and-doc-sync` | Kiểm thử hồi quy tích hợp, cập nhật SSOT `docs/` & gắn tag `v0.3.0-sprint3` | Trường + Cả nhóm | P1 | 2 | Pending | Phụ thuộc `S3-03`..`S3-06`. |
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
| **Checkpoint 1** | Cuối Ngày 2 | `S3-00`, `S3-01`, `S3-05` đã merge `main` xanh CI; contract API `S3-02` đã chốt cho FE `S3-04`. | Pending |
| **Checkpoint 2** | Cuối Ngày 4 | Toàn bộ P0 (`S3-00`..`S3-05`) & `S3-06` đã merge `main`; đóng feature freeze tối Ngày 4. | Pending |
| **Release `v0.3.0-sprint3`** | Chiều Ngày 5 | Hồi quy Docker Compose + CI xanh 100%, SSOT `docs/` đồng bộ (`S3-07`), gắn tag `v0.3.0-sprint3`. | Pending |
