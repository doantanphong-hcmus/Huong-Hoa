# Kế hoạch Sprint 4 — Hương Hỏa (`v0.4.0-sprint4`)

- **Thời lượng:** 7 ngày làm việc (Ngày 1 → Ngày 7, Feature Freeze tối Ngày 6)
- **Nhân lực:** 4 thành viên Nhóm 12 (Phạm Minh Trường, Đoàn Tấn Phong, Nguyễn Hữu Tường Vân, Lê Thành Vinh)
- **Mốc phát hành mục tiêu:** `v0.4.0-sprint4`
- **Tài liệu liên quan:** [Theo dõi Sprint 4](./sprint-4-tracking.md) · [Tổng kết Sprint 3](./sprint-3-tracking.md) · [ADR-001 Payment & Security](../architecture/adr-payment-and-security.md) · [Quy trình & Doc-Sync](./doc-reorg-and-process.md)

> **Ghi chú SSOT:** Các đường dẫn thuộc kiến trúc v2 (`supabase/migrations_v2/...`, `docs/TEAM_HANDOFF_AND_BACKLOG.md`, `docker-compose.local-db.yml`, `server/src/v2/...`, `client/src/features/v2/...`) hiện nằm trên nhánh `feat/v2-phase1-2` `[PROPOSED / chờ merge qua S4-00]`, chưa có trên `main`.

---

## 1. Bối cảnh Baseline & Mục tiêu Sprint 4

### Baseline xuất phát
- **Nhánh `main`:** đang tại tag `v0.3.0-sprint3` (`2a2bb30`) — hoàn thành 8/8 task P0+P1 của Sprint 3 (`S3-00`..`S3-07`), còn task stretch P2 `S3-08` (Playwright E2E smoke) chuyển tiếp sang Sprint 4.
- **Nhánh `feat/v2-phase1-2`:** tại commit `ac33711` (12 commits v2 Phase 1–3 ngày 20/12/2026) — đã xây dựng PGlite Local DB, Tailwind CSS v4, xác thực OTP Email, đa gia phả, gói cước/billing, điều phối lễ giỗ 2 tầng (việc cần lo, nhiều người phụ trách, RSVP công khai `/rsvp/:token`, mâm cỗ, ký ức theo sự kiện). Nhánh này hiện **chậm 3 commits** so với `main` (`e4d1f87`, `50357ab`, `2a2bb30` của `S3-07`) và chưa được merge về `main`.
- **Vệ sinh nhánh remote:** còn 3 nhánh cũ đã merge cần dọn (`origin/feat/s3-04-purchase-ui-polling`, `origin/feat/s3-05-calendar-ics-export`, `origin/feat/s3-06-preparation-assignees`).

### Kết quả kiểm thử toàn diện baseline (`feat/v2-phase1-2` — 22/12/2026)
- **Tự động:**
  - `server`: `oxlint` (`0` warnings / `0` errors), `build` sạch, **10 unit suites / 66 tests** pass, `test:migrations:v2` (7 migrations + 2 seeds + replay + ràng buộc QD & RPC billing) pass, `test:migrations` & `test:db` (12 migrations v1) pass. E2E tổng **41/41 chức năng pass**, nhưng chạy song song có **1 flake timeout `5000ms`** tại `test/security.e2e-spec.ts` (`POST /api/plans/checkout`) do 4 suite PGlite/Nest boot cùng lúc.
  - `client`: `typecheck`, `eslint` (`0` warnings), 5 script `verify:*`, `vite build` pass. Cảnh báo bundle JS `index-*.js` đạt **`551.53 kB`** (`> 500 kB`).
- **Kiểm thử trình duyệt thực (`http://localhost:5175` → API `:3100`):** 7/7 luồng pass (`0` console errors, `0` failed network `>= 400` bất thường), ghi nhận các tồn đọng cần giải quyết trong Sprint 4:
  1. **Landing Page chưa hoàn chỉnh:** Hero chưa có CTA chính & gợi ý cuộn; `Pagination` (`1..4`) chưa click chuyển slide được; thiếu nội dung làm nổi bật tính năng v2, quy trình 3 bước, tóm tắt gói cước & FAQ.
  2. **Thiếu Footer cho toàn bộ các trang sau đăng nhập** (và `/services`): hiện chỉ có `LandingPage` có `<footer>`.
  3. **Cảnh báo UI/UX & điều hướng:** `/accounts` chỉ có dropdown 2 vai trò thay vì 5 vai trò v2 (`owner`, `admin`, `treasurer`, `editor`, `member`), dòng bản thân vẫn bật nút **Khóa**, không hiện mã mời chữ `HH-DOAN26`; `/billing` cả 3 tab đều nền xanh giống nhau; `/family` tab `Bài vị số` dính chữ metadata; header/`/services` dùng `"Đăng kí"` không đồng nhất `"Đăng ký"`, mô tả `Gói Nhà Thờ Tổ` lặp lại `Gói Gia Tộc`, khoảng giữa header `/services` để trống; sau khi đăng nhập đang đẩy về `/` thay vì `/families`/`/dashboard`; `/preparation` lệch cách hiển thị số mâm (`3 mâm tiệc` vs `gợi ý 2 mâm`); trang chặn quyền `/accounts` & `/billing` hiển thị chữ thuần.
  4. **CI & Sai lệch tài liệu (Doc-Sync Drift):** `.github/workflows/ci.yml` chưa chạy `test:migrations:v2`; `server/vitest.config.e2e.ts` thiếu `testTimeout` đủ lớn; `docker-compose.local-db.yml` dùng cổng **`5432`** & DB **`huong_hoa_v2`** trong khi `docs/TEAM_HANDOFF_AND_BACKLOG.md` ghi `localhost:54322` & `huonghoa_v2`; `server/.env.example` thiếu `SMTP_USER`/`SMTP_PASS`.
  5. **Đối chiếu schema SQL thực tế của v2:** Bảng tài chính thực tế là `public.memorial_finances` (gộp thu/chi qua `entry_type: 'contribution' | 'expense'`, không tách 2 bảng như tài liệu bàn giao ghi); bảng thông báo thực tế là `public.notifications` (chưa có bảng `notification_jobs`).

### 4 trụ cột Sprint 4 Goal
1. **Ổn định nền tảng & hợp nhất v2 về `main` (`S4-00`):** Sync 3 commits `S3-07`, hợp nhất `feat/v2-phase1-2` vào `main`, dọn nhánh cũ, bổ sung `test:migrations:v2` vào CI, xử lý flake timeout E2E và vá toàn bộ 6 cảnh báo QA UI.
2. **Hoàn thiện Landing Page & hệ thống Footer dùng chung (`S4-00b`):** Nâng cấp Landing Page phản ánh đúng năng lực v2 (Hero CTA, click `Pagination`, quy trình 3 bước, tóm tắt gói & FAQ) và tách `AppFooter` dùng chung cho toàn bộ trang sau đăng nhập & `/services`.
3. **Hoàn thiện nghiệp vụ Phase 4 & PayOS v2 (`S4-01`, `S4-02`, `S4-03`, `S4-04`, `S4-05`):** Khép kín vòng đời đám giỗ với Sổ Thu Chi & Hùn Giỗ (`treasurer`), Kho Văn khấn tự điền, Đúc kết kinh nghiệm sau giỗ, Nhắc lịch giỗ tự động qua Email/Thông báo và nối `PaymentProvider` (PayOS HMAC-SHA256) từ Sprint 3 vào `V2BillingService`.
4. **Kiểm thử tự động trình duyệt, tối ưu đóng gói & đồng bộ SSOT (`S4-06`, `S4-07`):** Triển khai Playwright E2E smoke (5 luồng lõi trên CI), code-split bundle client xuống `< 500 kB`, đồng bộ toàn bộ SSOT `docs/` theo thực tế v2 và phát hành tag `v0.4.0-sprint4`.

### Capacity & Phân bổ ưu tiên (7 ngày × 4 người)
- Cam kết **26 SP (P0 + P1)** + **3 SP Stretch (P2)**:
  - **P0 (Bắt buộc — 5 tasks / 15 SP):** `S4-00` (2 SP), `S4-00b` (3 SP), `S4-01` (4 SP), `S4-02` (3 SP), `S4-03` (3 SP).
  - **P1 (Hoàn thiện trong sprint — 4 tasks / 11 SP):** `S4-04` (2 SP), `S4-05` (3 SP), `S4-06` (3 SP), `S4-07` (3 SP).
  - **P2 (Stretch — 1 task / 3 SP):** `S4-08`.
- **Ranh giới loại trừ (chuyển Sprint 5 / Production Release):** **`P5-04` (Migrate `supabase/migrations_v2/` & chuyển Storage ảnh sang Supabase Cloud)** được giữ ngoài Sprint 4 để đảm bảo cả nhóm phát triển/kiểm thử nhanh trên PGlite Local DB và chỉ migrate lên Cloud sau khi toàn bộ Phase 4 đã ổn định và xanh Playwright.

---

## 2. Kiến trúc, Quy tắc & Dependency Graph

1. **Khóa thứ tự hợp nhất `S4-00`:** Toàn bộ nhánh tính năng `S4-00b`, `S4-01`..`S4-06` chỉ tách mới từ `main` sau khi `S4-00` đã hợp nhất sạch `feat/v2-phase1-2` và xanh CI.
2. **Feature Flag & Feature Gates:**
   - Cổng thanh toán bọc sau `PAYMENT_PROVIDER=mock|payos` (mặc định `mock`, hiển thị `[SANDBOX / MOCK PAYMENT]`).
   - Email nhắc lịch dùng `V2MailService` (Gmail SMTP / Resend, fallback in terminal ở môi trường dev).
   - Quyền dùng tính năng Phase 4 kiểm tra qua `public.v_family_entitlements.features` (`finance`, `prayer_book`, `email_reminders`, `audit_logs`, `pdf_export`).
3. **Bám sát schema SQL thực tế trong `supabase/migrations_v2/`:**
   - Không sửa schema lớn; dùng đúng `public.memorial_finances`, `public.ritual_prayer_templates`, `public.memorial_journals`, `public.notifications`, `public.audit_logs`.
   - Nếu `S4-05` cần khóa/bảng chống gửi trùng email, đăng ký trước **tối đa 1 migration** tại [sprint-4-tracking.md](./sprint-4-tracking.md).

### Đồ thị phụ thuộc (Dependency Graph — 7 ngày)

```text
Ngày 1:   [S4-00 Sync/Merge v2 + Fix QA + CI/Timeout] (Trường, Vân)
             ├──► [S4-00b Landing Page + AppFooter] (Vân)               [Ngày 2–3]
             ├──► [S4-01 Sổ Thu Chi memorial_finances] (Phong BE → Vân FE) [Ngày 2–5]
             ├──► [S4-02 Kho Văn khấn tự điền] (Vinh)                   [Ngày 1–2]
             ├──► [S4-03 PayOS HMAC vào V2 Billing] (Phong BE → Vân FE) [Ngày 3–6]
             ├──► [S4-04 Đúc kết kinh nghiệm sau giỗ] (Vinh)            [Ngày 3–4]
             └──► [S4-05 Nhắc lịch giỗ Email & Thông báo] (Trường/Phong) [Ngày 2–4]
                                                                    │
Ngày 5–6: ──► [S4-06 Playwright E2E Smoke (5 luồng)] (Vinh) ◄───────┘ (cần S4-00b, S4-01, S4-02)
Ngày 6–7: ──► Feature Freeze tối Ngày 6 ──► [S4-07 SSOT v2 + Code-split + Hồi quy + v0.4.0-sprint4] (+ [S4-08 P2])
```

---

## 3. Backlog Chi tiết Sprint 4 (`S4-00`, `S4-00b`, `S4-01` .. `S4-08`)

| ID | Nhánh chuẩn | Tiêu đề | Prio | SP | Size | Owner | Phụ thuộc |
| --- | --- | --- | --- | ---: | --- | --- | --- |
| **S4-00** | `chore/s4-00-merge-v2-and-qa-fixes` | Hợp nhất `feat/v2-phase1-2` → `main`, dọn nhánh cũ, CI `test:migrations:v2`, timeout E2E & vá bug QA | P0 | 2 | S | Trường + Vân | Không |
| **S4-00b** | `feat/s4-00b-landing-and-app-footer` | Hoàn thiện Landing Page & thêm `AppFooter` dùng chung cho toàn bộ trang sau đăng nhập / `/services` | P0 | 3 | M | Vân | S4-00 |
| **S4-01** | `feat/s4-01-finance-ledger` | **P4-01:** Sổ Thu Chi & Hùn Giỗ (`public.memorial_finances`, phân quyền `treasurer`/`owner`) | P0 | 4 | M | Phong + Vân | S4-00 |
| **S4-02** | `feat/s4-02-prayer-templates` | **P4-02:** Kho Văn khấn tự điền thông tin (`public.ritual_prayer_templates`, xem/in A4/lưu bản riêng) | P0 | 3 | M | Vinh | S4-00 |
| **S4-03** | `feat/s4-03-v2-payos-integration` | Tích hợp `PaymentProvider` (PayOS HMAC-SHA256) vào `V2BillingService` & `V2CheckoutPage` | P0 | 3 | M | Phong + Vân | S4-00 |
| **S4-04** | `feat/s4-04-memorial-journals` | **P4-03:** Đúc kết kinh nghiệm sau giỗ (`public.memorial_journals`, gợi ý lại năm sau) | P1 | 2 | S | Vinh | S4-00 |
| **S4-05** | `feat/s4-05-email-reminders` | **P4-04:** Nhắc lịch giỗ tự động qua Email & Thông báo (7/3/1 ngày, chống gửi trùng) | P1 | 3 | M | Trường + Phong | S4-00 |
| **S4-06** | `test/s4-06-playwright-smoke` | **S3-08 (Carryover):** Playwright E2E Smoke Suite (5 luồng lõi headless trên CI) | P1 | 3 | M | Vinh | S4-00b, S4-01, S4-02 |
| **S4-07** | `docs/s4-07-v2-ssot-and-release` | Đồng bộ SSOT `docs/` v2, code-split client (`< 500 kB`), hồi quy toàn phần & tag `v0.4.0-sprint4` | P1 | 3 | M | Trường + Cả nhóm | S4-00..S4-06 |
| **S4-08** | `feat/s4-08-phase5-stretch` | *(Stretch)* Chọn 1–2 mục: `P5-01` Audit Logs, `P5-02` OG thiệp Zalo `/rsvp/:token`, `P5-03` Xuất PDF Sổ Giỗ | P2 | 3 | M | Cả nhóm | Sau P0+P1 |

---

### Đặc tả Acceptance Criteria & Verification cho từng Task

#### `S4-00` — Hợp nhất `feat/v2-phase1-2` → `main`, Fix CI/Timeout & Vá cảnh báo QA (P0 · 2 SP · Trường + Vân)
- **Phạm vi:** `.github/workflows/ci.yml`, `server/vitest.config.e2e.ts`, `AccountsPage.tsx`, `V2BillingPage.tsx`, `FamilyPage.tsx`, `V2ServicesPage.tsx`, `App.tsx`, `PublicHeader.tsx`, `PreparationPage.tsx`.
- **Acceptance Criteria:**
  - [ ] Đồng bộ 3 commits `S3-07` (`e4d1f87`, `50357ab`, `2a2bb30`) vào `feat/v2-phase1-2` và hợp nhất sạch về `main` qua PR xanh CI; xóa 3 nhánh remote cũ `feat/s3-04..06`.
  - [ ] Bổ sung bước `npm run test:migrations:v2` vào job `Server Checks` trong `.github/workflows/ci.yml`.
  - [ ] Cấu hình `testTimeout: 15000` (hoặc cấu hình pool ổn định) trong `server/vitest.config.e2e.ts` để chấm dứt flake timeout khi chạy E2E song song.
  - [ ] Vá các cảnh báo QA UI: (a) `/accounts` hiển thị/quản lý đúng 5 vai trò v2, vô hiệu hóa nút **Khóa** với chính bản thân, hiển thị rõ mã mời chữ (`HH-DOAN26`); (b) `/billing` phân biệt rõ trạng thái tab active; (c) `/family` tab `Bài vị số` tách khoảng cách/dấu ngăn metadata rõ ràng; (d) `/services` sửa mô tả trùng của `Gói Nhà Thờ Tổ`; (e) thống nhất chính tả `"Đăng ký"`, điều hướng mượt sau login (`/families` hoặc `/dashboard`), làm rõ ghi chú số mâm (`đã đặt X / gợi ý Y`), và bọc layout cho trang chặn quyền `/accounts` & `/billing`.
- **Verification:** CI xanh 3/3 jobs (gồm `test:migrations:v2`), `npm --prefix server run test:e2e` chạy lặp không flake, `npm --prefix client run check` xanh.

#### `S4-00b` — Hoàn thiện Landing Page & Thêm `AppFooter` dùng chung (P0 · 3 SP · Vân)
- **Phạm vi:** `client/src/features/landing/LandingPage.tsx`, `client/src/components/PublicHeader.tsx`, `client/src/components/AppFooter.tsx` *(mới)*, `client/src/styles/landing.css`, `client/src/app/App.tsx`, `client/src/features/v2/V2ServicesPage.tsx`.
- **Acceptance Criteria:**
  - [ ] **Hero & tương tác Landing Page:** bổ sung nút CTA chính (*Bắt đầu miễn phí* / *Vào gia phả*) và gợi ý cuộn ở Slide 1; chuyển `Pagination` (`1..4`) thành nút bấm chuyển slide trực tiếp, có trạng thái truy cập `aria-current="step"`.
  - [ ] **Nội dung Landing Page đầy đủ cho v2:** giới thiệu nổi bật các năng lực thực tế (lịch giỗ âm–dương + `.ics`, chuẩn bị lễ 2 tầng, mâm cỗ, thiệp mời RSVP Zalo, đa gia phả), khu vực quy trình bắt đầu 3 bước, tóm tắt gói dịch vụ (dẫn mượt sang `/services`) và FAQ ngắn.
  - [ ] **Đồng nhất `PublicHeader`:** hiển thị điều hướng hợp lý khi ở `/services` (không để trống khoảng giữa header) và đảm bảo toàn bộ nhãn dùng `"Đăng ký"`.
  - [ ] **`AppFooter` dùng chung:** tạo component `client/src/components/AppFooter.tsx` bản gọn, đồng bộ bảng màu `#f7f0df` / `#344527` / `#c9a66d` (thương hiệu, liên kết nhanh Gia phả / Lịch giỗ / Chuẩn bị / Gói cước / Hỗ trợ / Chính sách, bản quyền), **ẩn hoàn toàn khi `@media print`** để không ảnh hưởng bản in A4, và gắn thống nhất cho toàn bộ trang sau đăng nhập + `V2ServicesPage`.
- **Verification:** `npm --prefix client run check` xanh; kiểm tra thủ công & responsive (mobile/desktop/print preview) trên Landing, `/services`, `/dashboard`, `/calendar` (in A4), `/preparation`.

#### `S4-01` — P4-01: Sổ Thu Chi & Hùn Giỗ (P0 · 4 SP · Phong BE + Vân FE)
- **Phạm vi:** Bảng `public.memorial_finances` (đã có trong `202612200006_v2_finance_journals_memories_audit.sql`), module BE `server/src/v2/events/` (hoặc `finances/`), tab *Thu chi* trong `EventDetailView.tsx`.
- **Acceptance Criteria:**
  - [ ] API CRUD khoản thu (`entry_type: 'contribution'`) và chi (`entry_type: 'expense'`) gắn với `event_id` (hỗ trợ `payment_method: 'cash' | 'bank_transfer' | 'in_kind'`, `actor_name`, `note`, `occurred_at`, tùy chọn `receipt_path`).
  - [ ] Phân quyền chặt: chỉ `owner`, `admin`, `treasurer` được thêm/sửa/xóa; các vai trò khác (`editor`, `member`) được xem minh bạch tổng hợp; áp dụng feature gate `features.finance` từ `v_family_entitlements` (từ gói `FAMILY_PRO` trở lên).
  - [ ] Tự tính chính xác `total_contribution`, `total_expense`, `balance` (`thu - chi`) trên server và hiển thị rõ ràng trạng thái dư/thiếu trên UI.
  - [ ] Có unit/E2E test kiểm tra phân quyền (`member` gọi ghi trả `403`, `treasurer` ghi thành công) và tổng kết số tiền.
- **Verification:** `npm --prefix server test && npm --prefix server run test:e2e && npm --prefix client run check`.

#### `S4-02` — P4-02: Kho Văn khấn tự điền thông tin (P0 · 3 SP · Vinh)
- **Phạm vi:** Bảng `public.ritual_prayer_templates` (đã seed 2 mẫu chuẩn), API nội suy trong `server/src/v2/`, UI xem/in A4 & quản lý mẫu văn khấn riêng trong chi tiết dịp giỗ.
- **Acceptance Criteria:**
  - [ ] API liệt kê mẫu văn khấn lọc theo `ritual_kind` (8 loại lễ) & `region_dialect` (`all`, `north`, `central`, `south`), trả về cả mẫu hệ thống (`family_id IS NULL`) và mẫu riêng của gia đình.
  - [ ] Tự động nội suy chính xác các biến `{{family_name}}`, `{{address}}`, `{{ancestors_list}}`, `{{lunar_date_text}}` từ dữ liệu gia phả & dịp giỗ đang mở.
  - [ ] Cho phép `owner`/`admin`/`editor` lưu/sửa/xóa bản văn khấn riêng cho gia đình; hỗ trợ chế độ đọc cỡ chữ lớn trên điện thoại và bản in A4 sạch (không dính `AppHeader`/`AppFooter`).
  - [ ] Áp dụng feature gate `features.prayer_book`.
- **Verification:** Unit test nội suy biến + E2E test CRUD mẫu riêng + `npm --prefix client run check`.

#### `S4-03` — Tích hợp PayOS HMAC-SHA256 vào V2 Billing (P0 · 3 SP · Phong BE + Vân FE)
- **Phạm vi:** Tái sử dụng `server/src/plans/payment-provider.ts` & `payos.provider.ts` (từ Sprint 3), nối vào `V2BillingService` / `V2BillingController` và `V2CheckoutPage.tsx` / `V2PayForMePage.tsx`.
- **Acceptance Criteria:**
  - [ ] Bọc cổng thanh toán sau `PAYMENT_PROVIDER=mock|payos` (mặc định `mock`), hỗ trợ đủ mua gói (`FAMILY_PRO`, `CLAN_PRO`, `CLAN_LIFETIME`), nâng cấp tính bù trừ (proration), add-on và `/pay/:token`.
  - [ ] Webhook HMAC-SHA256 (`crypto.timingSafeEqual`) idempotent cho đơn hàng v2 (`payment_orders`), chống kích hoạt gói 2 lần khi retry, và `@SkipThrottle()` cho webhook.
  - [ ] UI `V2CheckoutPage` & `V2PayForMePage`: hiển thị màn hình VietQR + polling trạng thái khi `pending` (`payos`) và nhãn **`[SANDBOX / MOCK PAYMENT]`** khi `sandbox: true` (`mock`).
- **Verification:** Unit/E2E test chữ ký HMAC hợp lệ, sai chữ ký, lệch số tiền và idempotent retry + `npm --prefix client run check`.

#### `S4-04` — P4-03: Đúc kết kinh nghiệm sau giỗ (P1 · 2 SP · Vinh)
- **Phạm vi:** Bảng `public.memorial_journals` (`summary`, `lessons_learned`, `leftover_notes`, `recommended_trays_next_year`, `is_sealed`), API & UI trong chi tiết dịp giỗ và modal tạo dịp giỗ.
- **Acceptance Criteria:**
  - [ ] Ghi/cập nhật đúc kết sau giỗ (hỗ trợ khóa niêm phong `is_sealed` khi hoàn tất lưu trữ); phân quyền ghi cho `owner`/`admin`/`editor`.
  - [ ] Khi tạo dịp giỗ mới cho cùng cụ (hoặc cùng `source_event_id`) vào năm sau, hiển thị banner/gợi ý xem lại lưu ý & `recommended_trays_next_year` từ năm trước.
- **Verification:** E2E test CRUD + khóa `is_sealed` + `npm --prefix client run check`.

#### `S4-05` — P4-04: Nhắc lịch giỗ tự động qua Email & Thông báo (P1 · 3 SP · Trường + Phong)
- **Phạm vi:** Bảng `public.notifications` (+ 1 migration dedup nếu cần, đăng ký trước tại [sprint-4-tracking.md](./sprint-4-tracking.md)), `V2MailService`, scheduler quét định kỳ.
- **Acceptance Criteria:**
  - [ ] Worker/scheduler quét các dịp giỗ sắp tới ở 3 mốc **7 ngày / 3 ngày / 1 ngày** trước ngày Chính giỗ, tạo bản ghi `public.notifications` và gửi email qua `V2MailService` (Gmail SMTP / Resend, fallback log terminal ở dev).
  - [ ] Cơ chế chống gửi trùng (idempotency key theo `user_id + event_id + reminder_stage`), đảm bảo restart server không gửi lặp email.
  - [ ] Tích hợp hiển thị thông báo trên chuông `AppHeader` (đánh dấu đã đọc) và áp dụng gate `features.email_reminders`.
- **Verification:** Unit/E2E test mốc 7/3/1 ngày và chống gửi trùng khi chạy scheduler 2 lần liên tiếp.

#### `S4-06` — S3-08 (Carryover): Playwright E2E Smoke Suite (P1 · 3 SP · Vinh)
- **Phạm vi:** Cấu hình Playwright (chạy headless trên local & GitHub Actions), 5 kịch bản smoke cho v2.
- **Acceptance Criteria:**
  - [ ] Bao phủ 5 luồng lõi: (1) Landing (Hero CTA, click `Pagination`, FAQ) → `/services` + kiểm tra `AppFooter`; (2) Login Trưởng tộc → Gia phả 4 đời & Lịch giỗ `.ics`; (3) Chuẩn bị lễ 2 tầng + F5 reload giữ nguyên URL chi tiết; (4) Tab *Thu chi* & *Văn khấn* (xem/nội suy); (5) Public RSVP `/rsvp/:token` + đăng nhập `member` xác nhận giới hạn quyền.
  - [ ] Chạy ổn định trên CI (không phụ thuộc cổng `3000`/`5173` cứng nếu xung đột, lưu trace/screenshot khi fail).
- **Verification:** Chạy thành công headless trên local và job Playwright xanh trên CI.

#### `S4-07` — Đồng bộ SSOT `docs/` v2, Code-split & Release `v0.4.0-sprint4` (P1 · 3 SP · Trường + Cả nhóm)
- **Phạm vi:** `README.md`, `client/README.md`, `docs/`, `server/.env.example`, `docker-compose.local-db.yml`, `client/src/app/App.tsx`, [sprint-4-tracking.md](./sprint-4-tracking.md).
- **Acceptance Criteria:**
  - [ ] Sửa lệch `docker-compose.local-db.yml` / `docs/TEAM_HANDOFF_AND_BACKLOG.md` (thống nhất cổng `5432` & DB `huong_hoa_v2`) và bổ sung `SMTP_USER` / `SMTP_PASS` vào `server/.env.example`.
  - [ ] Áp dụng `React.lazy` / `Suspense` tách các trang nặng để chunk JS chính xuống `< 500 kB`.
  - [ ] Cập nhật toàn bộ tài liệu SSOT (`README.md`, `docs/architecture/`, `docs/api/`, `docs/database/`, `docs/guides/`) phản ánh đúng kiến trúc v2, Tailwind CSS v4, PGlite/migrations v2 và toàn bộ tính năng Phase 1–4; kiểm tra `0` broken markdown links.
  - [ ] Hồi quy toàn phần xanh, ghi nhận Sprint 4 Review/Retrospective và gắn annotated tag `v0.4.0-sprint4` trên `main`.
- **Verification:** Full `server` + `client` + Playwright checks xanh, `0` broken links trong `docs/`, bundle JS chính `< 500 kB`.

#### `S4-08` *(Stretch P2)* — Hạng mục Phase 5 chọn lọc (P2 · 3 SP · Cả nhóm)
- **Acceptance Criteria:** Chỉ triển khai sau khi toàn bộ `S4-00`..`S4-07` đã xanh (chọn 1–2 mục):
  - **`P5-01`:** Nhật ký kiểm toán (`public.audit_logs`, gate `features.audit_logs` cho `CLAN_PRO`).
  - **`P5-02`:** Open Graph metadata preview cho route `/rsvp/:token` để dán link Zalo hiện thiệp đẹp.
  - **`P5-03`:** Xuất PDF Sổ Giỗ / bảng phân công cho 1 dịp giỗ.

---

## 4. Lộ trình 7 ngày, 3 Checkpoints & Phân bổ tải

| Ngày | Phạm Minh Trường (PO/Lead/DevOps) | Đoàn Tấn Phong (SM/BE-DB) | Nguyễn Hữu Tường Vân (FE) | Lê Thành Vinh (FS/QA) |
| --- | --- | --- | --- | --- |
| **Ngày 1** | **S4-00:** Sync 3 commits `S3-07`, rebase/merge v2 → `main`, dọn nhánh cũ, CI `test:migrations:v2`, timeout E2E | Review **S4-00**; chốt API contract **S4-01** (`memorial_finances`) | **S4-00:** Vá bug QA UI (`/accounts`, `/billing`, `/family`, header) | **S4-02 (BE):** API văn khấn + nội suy biến + unit test |
| **Ngày 2** | Review **S4-00b**, **S4-02**; thiết kế dedup & scheduler **S4-05** | **S4-01 (BE):** API thu/chi + phân quyền `treasurer`/`owner` + E2E | **S4-00b:** Hoàn thiện Landing Page (Hero CTA, section v2, FAQ, `PublicHeader`) | **S4-02 (FE):** UI xem/in A4 & lưu bài khấn riêng → PR **S4-02** |
| **Checkpoint 1** *(Cuối Ngày 2)* | **`S4-00` & `S4-02` đã merge `main` xanh CI; BE `S4-01` sẵn sàng cho FE.** | | | |
| **Ngày 3** | **S4-05 (BE):** Scheduler quét 7/3/1 ngày + ghi `notifications` + chống gửi trùng | **S4-01 (BE):** Hoàn tất PR BE; bắt đầu **S4-03** (nối `PaymentProvider` vào `V2BillingService`) | **S4-00b:** Xây `AppFooter` dùng chung, bọc toàn bộ trang sau đăng nhập + `/services` → PR **S4-00b** | **S4-04 (BE + FE):** API & UI *Đúc kết kinh nghiệm sau giỗ* (`memorial_journals`) |
| **Ngày 4** | **S4-05:** Test SMTP/fallback console + UI thông báo/bật tắt nhắc lịch → PR **S4-05** | **S4-03 (BE):** Webhook HMAC-SHA256 idempotent cho `payment_orders` v2 + E2E | **S4-01 (FE):** Xây tab *Thu chi* (form thu/chi, tổng hợp dư thiếu) | **S4-04:** Gợi ý kinh nghiệm năm trước khi tạo giỗ mới → PR **S4-04** |
| **Checkpoint 2** *(Cuối Ngày 4)* | **`S4-00b`, `S4-04` đã merge `main`; `S4-01` & `S4-05` hoàn tất phần lõi.** | | | |
| **Ngày 5** | Review **S4-01**, **S4-03**, **S4-04**; bắt đầu code-split bundle client | **S4-03 (BE):** Hoàn tất PR PayOS v2; hỗ trợ review **S4-05** | **S4-01 (FE):** Hoàn thiện quyền `treasurer` + gate `features.finance` → PR **S4-01** | **S4-06:** Dựng cấu hình Playwright + viết kịch bản luồng 1–3 |
| **Ngày 6** | **S4-07 (Phần 1):** Code-split client (`< 500 kB`), cập nhật `README`, `docs/`, `.env.example`, `docker-compose.local-db.yml` | Review **S4-06** & hỗ trợ tích hợp **S4-03** end-to-end | **S4-03 (FE):** Nối VietQR + polling + nhãn Sandbox trên `V2CheckoutPage` & `V2PayForMePage` → PR **S4-03** | **S4-06:** Hoàn thiện luồng 4–5 + gắn Playwright vào CI → PR **S4-06** |
| **Checkpoint 3** *(Tối Ngày 6 — Feature Freeze)* | **100% P0 + P1 (`S4-00`..`S4-06`) đã merge `main`, Playwright & CI xanh; đóng băng tính năng.** | | | |
| **Ngày 7** | **S4-07 (Phần 2):** Hồi quy toàn phần, chốt SSOT `docs/`, Review/Retro & gắn tag `v0.4.0-sprint4` | Fix bug hồi quy + review Doc-Sync | Fix UI/responsive hồi quy (Landing + `AppFooter` trên mobile/desktop/in A4) | Chạy full QA checklist + Playwright *(chỉ làm `S4-08` nếu không còn bug)* |

### Tổng kết phân bổ tải (7 ngày)
- **Phạm Minh Trường:** ~7 SP (`S4-00` BE/CI, `S4-05`, `S4-07` lead)
- **Đoàn Tấn Phong:** ~7 SP (`S4-01` BE, `S4-03` BE, hỗ trợ `S4-05` & review)
- **Nguyễn Hữu Tường Vân:** ~7 SP (`S4-00` UI, `S4-00b` Landing + `AppFooter`, `S4-01` FE, `S4-03` FE)
- **Lê Thành Vinh:** ~8 SP (`S4-02`, `S4-04`, `S4-06` Playwright)

---

## 5. Quản trị Rủi ro & Kế hoạch dự phòng

| Rủi ro | Mức độ | Biện pháp giảm thiểu |
| --- | --- | --- |
| **Xung đột khi rebase `feat/v2-phase1-2` với 3 commits `S3-07`** | Cao | Giải quyết dứt điểm ngay Ngày 1 trong `S4-00`; không tách nhánh tính năng mới trước khi `main` xanh CI. |
| **Chưa có khóa PayOS thật hoặc Gmail SMTP trong tuần** | Trung bình | Giữ feature flag `PAYMENT_PROVIDER=mock\|payos` (badge `[SANDBOX / MOCK PAYMENT]`) và fallback in email/OTP ra console; kiểm chứng HMAC-SHA256 bằng unit/E2E vector thật. |
| **E2E PGlite chạy song song tiếp tục flake timeout** | Trung bình | Cố định `testTimeout: 15000` trong `server/vitest.config.e2e.ts` ở `S4-00` và kiểm chứng chạy lặp trên CI. |
| **Rủi ro gửi lặp email nhắc lịch khi restart server** | Trung bình | Lưu khóa dedup (`user_id + event_id + reminder_stage`) trong DB trước khi gửi (`S4-05`). |
| **Tràn phạm vi nếu cố migrate Supabase Cloud sớm** | Cao | Khóa ranh giới: để **`P5-04` (Supabase Cloud Migration)** sang Sprint 5 sau khi Phase 4 ổn định & Playwright xanh 100%. |

---

## 6. Definition of Done (DoD)

1. **100% PR đi qua nhánh riêng & CI xanh:** Không commit trực tiếp code tính năng vào `main`; mỗi PR có `>= 1` peer review và xanh đủ `Repo Hygiene`, `Client Checks`, `Server Checks` (gồm `test:migrations:v2`) và Playwright smoke (`S4-06`).
2. **Bảo mật, phân quyền & toàn vẹn:** `memorial_finances` chỉ cho `owner`/`admin`/`treasurer` ghi; feature gates đọc từ `v_family_entitlements.features`; PayOS webhook verify HMAC (`timingSafeEqual`) + idempotent.
3. **Chất lượng UI & đóng gói:** Landing Page có CTA & `Pagination` tương tác đầy đủ; mọi trang sau đăng nhập có `AppFooter` (ẩn khi `@media print`); không còn warning UI P0/P1 mở; chunk JS chính `< 500 kB`.
4. **Đồng bộ SSOT (`PR Doc-Sync`):** Cập nhật đầy đủ `README.md`, `docs/`, `.env.example`, `docker-compose.local-db.yml` theo thực tế v2 (`0` broken links); gắn tag `v0.4.0-sprint4`.
