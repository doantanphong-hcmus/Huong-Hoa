# Theo dõi Tiến độ Sprint 4 (`sprint-4-tracking.md`)

> Tài liệu theo dõi sống duy nhất cho Sprint 4 (chu kỳ 7 ngày, `v0.4.0-sprint4`). Cập nhật trạng thái ngay trong PR hoàn thành từng task theo quy tắc **PR Doc-Sync** tại [doc-reorg-and-process.md](./doc-reorg-and-process.md) và đặc tả chi tiết tại [sprint-4-plan.md](./sprint-4-plan.md).

---

## 1. Bảng Tiến độ Tasks (`S4-00`, `S4-00b`, `S4-01` .. `S4-08`)

| ID | Nhánh chuẩn | Task | Owner | Prio | SP | Trạng thái | PR / Bằng chứng kiểm chứng |
| --- | --- | --- | --- | --- | ---: | --- | --- |
| **S4-00** | `chore/s4-00-merge-v2-and-qa-fixes` | Hợp nhất `feat/v2-phase1-2` → `main` (sync 3 commits `S3-07`), dọn nhánh `s3-04..06`, thêm `test:migrations:v2` vào CI, tăng `testTimeout` E2E & vá 6 cảnh báo QA UI | Trường + Vân | P0 | 2 | Done | PR #18 đã merge vào `main`; xóa 3 nhánh `feat/s3-04..06`; `server` lint/unit (66/66)/migrations v1+v2/db/build pass; `test:e2e` 3/3 lượt (41/41 tests ~19.9s); `client check` pass |
| **S4-00b** | `feat/s4-00b-landing-and-app-footer` | Hoàn thiện Landing Page (Hero CTA, section v2, FAQ, `PublicHeader` `/services`, thiết kế cuộn tự nhiên thay scroll-jack) & thêm `AppFooter` dùng chung (ẩn khi `@media print`) | Vân | P0 | 3 | Done | PR #20 đã merge vào `main` (26/12/2026); thiết kế lại Landing cuộn tự nhiên (`#story`, `#features`, `#how-it-works`, `#plans`, `#faq`), thêm `AppFooter` (`workspace`/`public`, ẩn khi `@media print`), điều hướng `PublicHeader` trên `/services`; CI 3/3 pass |
| **S4-01** | `feat/s4-01-finance-ledger` | **P4-01:** Sổ Thu Chi & Hùn Giỗ (`public.memorial_finances`, phân quyền `treasurer`/`owner`/`admin`, gate `features.finance`) | Phong + Vân | P0 | 4 | Done | PR #19 đã merge vào `main` (26/12/2026); migration `v2-09` (`202612240001_s4_01_finance_ledger.sql`), seed `03_finance_demo.sql`, `V2FinancesController`/`V2FinancesService` (audit logs, idempotency `request_id`, optimistic locking `version`, private `finance_receipts`), `FinanceTab` lazy-load, `v2-finances.e2e-spec.ts`; CI 3/3 pass |
| **S4-02** | `feat/s4-02-prayer-templates` | **P4-02:** Kho Văn khấn tự điền thông tin (`public.ritual_prayer_templates`, xem/in A4/lưu bản riêng, gate `features.prayer_book`) | Vinh | P0 | 3 | Done | PR #22 đã merge vào `main` (`2eb3f94`); API CRUD + nội suy `{{family_name}}`/`{{address}}`/`{{ancestors_list}}`/`{{lunar_date_text}}`, gate `features.prayer_book`, tab `PrayerTab` lazy-load (bộ lọc loại lễ/vùng miền, chữ lớn, in A4 portal, mặc định loại lễ theo dịp giỗ), đã sửa đăng ký `V2Module` & xóa lockfile thừa; CI 3/3 pass |
| **S4-03** | `feat/s4-03-v2-payos-integration` | Tích hợp `PaymentProvider` (PayOS HMAC-SHA256) vào `V2BillingService` & `V2CheckoutPage` / `V2PayForMePage` | Phong + Vân | P0 | 3 | Pending | — |
| **S4-04** | `feat/s4-04-memorial-journals` | **P4-03:** Đúc kết kinh nghiệm sau giỗ (`public.memorial_journals`, gợi ý lại năm sau) | Vinh | P1 | 2 | Done | PR #23; API `GET`/`PUT .../journal` + `GET .../journal-suggestion`, tab `JournalTab` lazy-load & `JournalHint` trong `CreateEventModal`, đã đăng ký `V2JournalsService`, giữ nguyên `is_sealed` khi `owner` sửa không truyền field, bắt FK `EVENT_HAS_JOURNAL` (`409`) khi xóa dịp giỗ, trạng thái trống cho `member`, mở rộng `v2-journals.e2e-spec.ts`; đã merge `main` (`S4-02`); hygiene, `server` lint (0w/0e)/unit (72/72)/e2e (12 suites, 59/59)/migrations v1+v2/db/build & `client check` pass |
| **S4-05** | `feat/s4-05-email-reminders` | **P4-04:** Nhắc lịch giỗ tự động qua Email & Thông báo (7/3/1 ngày, `V2MailService`, chống gửi trùng) | Trường + Phong | P1 | 3 | Done | PR #17 đã merge vào `main`; migration `v2-08`, scheduler 7/3/1 ngày chống trùng, 5 endpoint `/api/v2/notifications*`, chuông `AppHeader` + bật/tắt email; `server` lint (0w/0e)/unit (68/68)/migrations v1+v2/db/build, `test:e2e` 2/2 (43/43), `client check` pass |
| **S4-06** | `test/s4-06-playwright-smoke` | **S3-08 (Carryover):** Playwright E2E Smoke Suite (5 luồng lõi headless trên CI) | Vinh | P1 | 3 | Pending | — |
| **S4-07** | `docs/s4-07-v2-ssot-and-release` | Đồng bộ SSOT `docs/` v2, code-split client (`< 500 kB`), hồi quy toàn phần & gắn tag `v0.4.0-sprint4` | Trường + Cả nhóm | P1 | 3 | In Progress | Phần 1 xong trên nhánh `docs/s4-07-v2-ssot-and-release` (đã merge `main` sau PR #19 `S4-01` & PR #20 `S4-00b`): gộp `React.lazy`/`Suspense` với `AppFooter`/`landingSection` (`index-*.js`: **`302.70 kB`**, gzip `91.17 kB`, `0` warnings; `FinanceTab-*.js` `22.75 kB`), sửa `docker-compose.local-db.yml` mount đủ 9 migrations + 3 seeds v2 (migration chạy trước seed), cập nhật `.env.example` + `server/.env.example`, đồng bộ toàn bộ SSOT `docs/` (`21` files / `112` links / `0` broken); hygiene, docker compose configs, `client check` & `server` lint (0w/0e)/unit (68/68)/e2e (10 suites, 50/50)/migrations v1+v2 (9 migrations + 3 seeds)/db/build đều pass. Phần 2 (hồi quy cuối sprint + tag `v0.4.0-sprint4`) chờ `S4-02`, `S4-03`, `S4-04`, `S4-06` hợp nhất. |
| **S4-08** | `feat/s4-08-phase5-stretch` | *(Stretch)* Chọn 1–2 mục Phase 5 (`P5-01` Audit Logs, `P5-02` OG thiệp Zalo, `P5-03` Xuất PDF Sổ Giỗ) | Cả nhóm | P2 | 3 | Pending | Chỉ làm sau khi hoàn tất P0 + P1 (`S4-00`..`S4-07`). |

> **Ngoài phạm vi Sprint 4:** `P5-04` (Migrate `supabase/migrations_v2/` & chuyển Storage sang Supabase Cloud) chuyển tiếp sang Sprint 5 / Release Production.

---

## 2. Đăng ký thứ tự Migration Sprint 4

> Toàn bộ bảng Phase 4–5 (`public.memorial_finances`, `public.ritual_prayer_templates`, `public.memorial_journals`, `public.notifications`, `public.audit_logs`) **đã có sẵn** trong bộ `supabase/migrations_v2/` (`202612200001`..`202612200007` trên nhánh `feat/v2-phase1-2`). Chỉ giữ 1 slot duy nhất bên dưới nếu `S4-05` cần bảng/cột khóa chống gửi trùng email nhắc lịch.

| Thứ tự | Tệp migration dự kiến | Task | Owner | Trạng thái | Ghi chú |
| ---: | --- | --- | --- | --- | --- |
| v2-08 | `supabase/migrations_v2/202612230001_v2_notification_dedup.sql` | `S4-05` | Trường + Phong | Done | Mở rộng `public.notifications` (`event_id`, `reminder_stage` ∈ `{1,3,7}`, `dedup_key` unique, `email_sent`, `email_provider`) & `public.user_profiles.email_reminders_enabled`. |
| v2-09 | `supabase/migrations_v2/202612240001_s4_01_finance_ledger.sql` | `S4-01` | Phong | Done | Mở rộng `public.memorial_finances` (`in_kind_description`, `recorded_by_name`, `request_id`, `request_payload`, `version`, `voided_at`/`voided_by`/`void_reason`), tạo bảng `public.finance_receipts` (RLS) & thu hồi quyền ghi trực tiếp từ client trên `memorial_finances`. |

---

## 3. Checkpoints Sprint 4 (7 ngày)

| Mốc | Thời điểm | Điều kiện đạt mốc | Trạng thái |
| --- | --- | --- | --- |
| **Checkpoint 1** | Cuối Ngày 2 | `S4-00` & `S4-02` đã merge `main` xanh CI; BE `S4-01` sẵn sàng cho FE nối giao diện. | Pending |
| **Checkpoint 2** | Cuối Ngày 4 | `S4-00b` & `S4-04` đã merge `main`; phần lõi `S4-01` & `S4-05` hoàn tất. | Pending |
| **Checkpoint 3 (Feature Freeze)** | Tối Ngày 6 | 100% P0 + P1 (`S4-00`..`S4-06`) đã merge `main`, Playwright & CI xanh; đóng băng tính năng. | Pending |
| **Release `v0.4.0-sprint4`** | Chiều Ngày 7 | Hồi quy toàn phần xanh, SSOT `docs/` đồng bộ (`S4-07`), bundle client `< 500 kB`, gắn tag `v0.4.0-sprint4`. | Pending |

---

## 4. Sprint 4 Review & Retrospective (`v0.4.0-sprint4`)

*(Cập nhật vào chiều Ngày 7 sau khi hoàn tất hồi quy `S4-07` và gắn tag `v0.4.0-sprint4`.)*

### 4.1. Kết quả bàn giao (Sprint Review)
- **Tỷ lệ hoàn thành:** _Chờ cập nhật (mục tiêu: 26/26 SP P0+P1)_.
- **Kết quả kiểm thử hồi quy:** _Chờ cập nhật (`server` lint/unit/E2E/migrations v2+v1, `client check`, Playwright smoke, bundle size)_.

### 4.2. Bài học kinh nghiệm (Retrospective)
- **Điểm làm tốt (Keep):** _Chờ cập nhật_.
- **Điểm cần cải thiện cho Sprint 5 (Improve):** _Chờ cập nhật_.

### 4.3. Tag phát hành trên `main`
- _Chưa gắn (dự kiến `v0.4.0-sprint4`)._
