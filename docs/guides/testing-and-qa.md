# Hướng dẫn Kiểm thử & QA — Hương Hỏa

Tài liệu này là SSOT cho quy trình kiểm thử tự động (Backend, Database PGlite, Frontend) và danh sách kiểm tra nghiệm thu thủ công.

## 1. Bộ lệnh kiểm tra tự động (CI & Local)

Chạy trên **Node.js 22 LTS** (`.nvmrc` = `22`) từ thư mục gốc repository (khớp với `.github/workflows/ci.yml`):

### Backend (`server/`)

```bash
npm --prefix server run lint              # oxlint --type-aware trên src/ và test/
npm --prefix server test                  # Unit tests (Vitest: âm lịch Hồ Ngọc Đức, .ics RFC 5545, PaymentProvider, throttle, preparations, accounts, auth)
npm --prefix server run test:e2e          # HTTP E2E tests (Supertest: v1 + v2 phase1-2, phase3, finances S4-01, reminders S4-05)
npm --prefix server run test:migrations:v2 # Chạy mới & replay idempotent 9 migrations + 3 seeds v2 trên PGlite (QD-01..08, billing RPC)
npm --prefix server run test:migrations   # Chạy mới toàn bộ chuỗi 12 migrations v1 trên PGlite (gồm S3-01 payment_transactions)
npm --prefix server run test:migrations:upgrade  # Kiểm tra nâng cấp từ bản cũ trên PGlite
npm --prefix server run test:db           # Kiểm tra RLS, RPC đa gia đình, Admin/Member, S3-07/S3-08 & S3-01 payment_transactions trên PGlite
npm --prefix server run test:db:memorials # Kiểm tra DB kết hợp migration lịch giỗ
npm --prefix server run test:db:upgrade   # Kiểm tra DB sau nâng cấp từ fixture S2-03
npm --prefix server run build             # Biên dịch NestJS (tsc -p tsconfig.build.json)
```

> Tất cả các kiểm tra SQL/migration (`test:migrations*`, `test:db*`) chạy độc lập trong tiến trình qua `@electric-sql/pglite`, không cần Docker PostgreSQL và không làm thay đổi dữ liệu Supabase thật.

### Frontend (`client/`)

```bash
npm --prefix client run typecheck         # TypeScript (tsc -b)
npm --prefix client run lint              # ESLint (--max-warnings 0)
npm --prefix client run verify            # Chạy verify:calendar, verify:family, verify:preparation, verify:api, verify:plans (qua Vite ssrLoadModule)
npm --prefix client run build             # Vite production build
npm --prefix client run check             # Chạy gộp toàn bộ 4 bước trên
```

---

## 2. Kịch bản nghiệm thu chức năng cốt lõi (Manual QA Checklist)

### Lịch giỗ âm dương & Chuẩn bị lễ (`CalendarPage`, `PreparationPage`, `HomePage`)

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Ở Lịch giỗ, dùng dropdown chọn năm `1801–2198` hoặc điều hướng Tháng trước/sau qua tháng 12 / tháng 1 | Dropdown năm và lưới lịch cập nhật đồng bộ đúng năm mới; chỉ chấp nhận năm nguyên `1801..2198`. |
| Xem năm mới rồi quay lại năm đã tải | Chỉ năm chưa có trong cache được gọi qua `GET /api/family/memorials?years=...`; năm đã tải dùng cache. |
| Một ô ngày chứa Tiên thường người A và Chính giỗ người B | Nhãn truy cập của ô đọc đủ tên và loại cả hai nghi lễ; panel chi tiết hiển thị đầy đủ cả hai. |
| Sửa người đã mất, xóa Năm mất rồi lưu | Bốn trường `lunar_day`, `lunar_month`, `death_lunar_year` về `null`, `death_lunar_leap` về `false`. |
| Gửi hồ sơ sống nhưng còn năm mất âm lịch qua API/RPC | Bị từ chối (`400 Bad Request` / SQL exception) trước khi thay đổi dữ liệu. |
| Gửi giờ Chính giỗ hoặc Tiên thường không hợp lệ (ví dụ `24:00`, `09:60`) | API và RPC đều từ chối. |
| Lưu/ẩn/hiện hồ sơ rồi quay lại Lịch giỗ | Cache năm được xóa và lịch tính lại từ dữ liệu mới. |
| Mở Chuẩn bị vào giữa ngày có giỗ hôm nay | Tự chọn ngày giỗ hôm nay, không bỏ qua vì đã quá `00:00`. |
| Tạo/sửa/xóa việc hoặc hộ khách mời, đánh dấu hoàn thành rồi reload trang | Dữ liệu được lưu bền vững trên Supabase (`memorial_tasks`, `memorial_households`); Member chỉ cập nhật được trạng thái `done` của task được phép. |
| Đăng xuất hoặc chuyển tài khoản / chuyển gia phả (`x-family-id`) | Xóa cache lịch, năm chọn, cảnh báo, lỗi và lựa chọn chuẩn bị; request cũ không ghi đè phiên mới. |
| Hồ sơ thiếu thông tin lịch giỗ | Cảnh báo hiển thị inline trong Lịch giỗ, không che khuất Trang chủ/Chuẩn bị. |

### Ký ức gia đình (`MemoriesPage`)

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Đăng bài viết mới kèm ảnh (`<= 5MB`) hoặc video (`<= 25MB`) rồi reload | Media lưu trên private bucket `memories`, bài viết lưu trên `family_memories` và tải lại bằng signed URL. |
| Thành viên khác trong gia đình bấm Thích hoặc sửa/xóa bài | Toggle like cập nhật `family_memory_likes`; chỉ tác giả hoặc Admin cùng gia đình được sửa/xóa bài. |
| Tài khoản thuộc gia đình B truy cập ký ức / media gia đình A | Bị từ chối bởi `FamilyAccessGuard` và RLS (`private.hh_memories_family`). |

### Phân quyền đa gia đình & Tài khoản (`Auth`, `FamilyPicker`, `AccountsPage`)

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Tài khoản có mật khẩu tạm (`must_change_password = true`) gọi API dữ liệu | `FamilyAccessGuard` trả `403` với `code: "PASSWORD_CHANGE_REQUIRED"`; chỉ cho phép `POST /api/auth/password` & `logout`. |
| Đăng nhập tài khoản thuộc `>= 2` gia phả | Chuyển tới `/families` (`FamilyPicker`); mọi request tiếp theo gửi header `x-family-id`. |
| Đăng nhập tài khoản `Member` | Không thấy nút thêm/sửa/ẩn hồ sơ, không thấy hồ sơ `is_hidden = true`, không truy cập được `/api/accounts`; gọi API ghi bị chặn `403` (trừ các endpoint gắn `@MemberAllowed()`). |
| Admin tự khóa hoặc tự hạ quyền khi là Admin hoạt động cuối cùng | Bị từ chối ở RPC `change_family_account`: `"Gia đình phải còn ít nhất một Admin đang hoạt động."` |
| Đăng xuất (`POST /api/auth/logout`) | Thu hồi session hiện tại trong `private.hh_revoked_sessions` + Supabase Auth (`scope=local`). |

### Thanh toán PayOS / Sandbox, Rate Limiting & Email Verification (`S3-01`..`S3-04`)

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Mở `PurchasePage` với `PAYMENT_PROVIDER=mock`, chọn gói `small`/`big`/`payg` (nhập `seat_count` cho `payg`) và bấm xác nhận | Gửi `idempotency_key` ổn định (chống double-click), hiển thị rõ nhãn **`[SANDBOX / MOCK PAYMENT]`** trên màn hình thành công và trên biên nhận A4 (`Receipt.tsx`) kèm `order_code`. |
| Mở `PurchasePage` với `PAYMENT_PROVIDER=payos` | Nhận `status: "pending"`, hiển thị mã VietQR / link thanh toán PayOS và tự động polling `GET /api/plans/orders/:orderCode` (3s/lần, không lộ mật khẩu tạm). |
| Gửi `POST /api/payments/webhook/payos` sai chữ ký hoặc lệch số tiền | Từ chối `400`/`401`, không cấp gia đình; gửi lặp webhook hợp lệ 2 lần vẫn chỉ cấp đúng 1 gia đình (`idempotent: true`, không bị rate-limit nhờ `@SkipThrottle()`). |
| Gọi vượt ngưỡng `POST /api/plans/checkout` (`> 3/60s`) hoặc `POST /api/auth/login` (`> 5/60s`) qua Nginx (`http://localhost:5173/api/...`) | Trả `429 Too Many Requests` theo đúng IP client (`trust proxy = 1` + `X-Forwarded-For`). |
| Bật `AUTH_INVITE_MODE=email` khi mời thành viên (`POST /api/accounts`) hoặc sau khi PayOS webhook `paid` | Gửi link kích hoạt qua Supabase `inviteUserByEmail` (`redirectTo: ${APP_URL}/activate`), không đặt `email_confirm: true` khi đơn còn `pending`. |

### Xuất lịch `.ics` RFC 5545 & Phân công Chuẩn bị lễ (`S3-05`, `S3-06`)

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Bấm **"Tải lịch (.ics)"** cả năm trên `CalendarPage` hoặc nút tải lẻ trên `CalendarPage`/`HomePage` | Gọi `GET /api/family/memorials.ics` kèm Bearer + `x-family-id`, tải tệp `.ics` có `VTIMEZONE` `Asia/Ho_Chi_Minh`, cả sự kiện Tiên thường & Chính giỗ, 2 `VALARM` (`-P3D`, `-P1D`), `UID` ổn định (import lại vào Google/Apple Calendar không nhân đôi). |
| Admin thêm/sửa việc trên `PreparationPage` và chọn **"Người phụ trách"** trong dropdown (`GET /api/preparations/assignees`) | Lưu `assigned_to` và hiển thị `assigned_to_name` trên danh sách việc; Member thấy rõ badge phân công và trạng thái quyền tick (`canToggleMemorialTask`). |
| Member mở `HomePage` xem widget **"Việc của tôi"** | Ưu tiên hiển thị các công việc được gán cho `user.id` trước, sau đó đến việc chưa phân công. |

### Docker Compose & Nginx Reverse Proxy (`S3-07`)

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Chạy `docker compose config --quiet && docker compose up -d --build` | Hai container `genealogy-server` (`node:22-alpine`) và `genealogy-client` (`nginx:alpine`) build & chạy ổn định; `http://localhost:5173/` và SPA fallback (`/services`) trả `200`, proxy `/api/plans` trả `200` JSON, rate limit `/api/plans/checkout` trả `429` sau ngưỡng. |

### Kiến trúc v2, Sổ Thu Chi, Nhắc lịch giỗ & Đóng gói Frontend (`S4-00`, `S4-00b`, `S4-01`, `S4-05`, `S4-07`)

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Chạy `npm --prefix server run db:v2:reset && npm --prefix server run test:migrations:v2` | Nạp sạch 9 migrations (`202612200001`..`202612240001`) + 3 seeds v2 trên PGlite, replay idempotent pass, kiểm chứng `QD-01`..`QD-08` và RPC `apply_paid_order`. |
| Mở tab *Thu chi* trong chi tiết dịp giỗ (`v2-finances.e2e-spec.ts`) | `owner`/`admin`/`treasurer` ghi/sửa/hủy mềm kèm `audit_logs` & ảnh chứng từ riêng (`<= 5MB`); `editor`/`member` chỉ xem; khóa lạc quan `version` và `request_id` chống ghi trùng; `BigInt` tính tổng thu/chi/dư. |
| Đăng ký / đăng nhập / quên mật khẩu qua OTP Email (`v2-phase1-2.e2e-spec.ts`) | Chặn brute-force khi sai OTP nhiều lần; nếu chưa cấu hình `SMTP_USER`/`SMTP_PASS` hoặc `RESEND_API_KEY`, server in OTP ra terminal dev. |
| Tạo dịp giỗ 2 tầng & gửi link công khai `/rsvp/:token` (`v2-phase3.e2e-spec.ts`) | F5 giữ nguyên URL chi tiết `/dashboard/:slug/preparation/:eventId`; nhiều người cùng phụ trách 1 việc; link `/rsvp/:token` gửi RSVP & lời nhắn không cần đăng nhập. |
| Trigger nhắc lịch 7/3/1 ngày 2 lần liên tiếp (`v2-reminders.e2e-spec.ts`) | Lần 1 tạo `public.notifications` và gửi/log email; lần 2 chống trùng (`skipped_duplicates`) không gửi lặp; chuông `AppHeader` hiển thị số chưa đọc & hỗ trợ bật/tắt email cá nhân. |
| Chạy `npm --prefix client run check` | Typecheck, ESLint (`0` warnings), 5 script `verify:*` và `vite build` đều xanh; chunk JS chính `dist/assets/index-*.js` `< 500 kB` (không có cảnh báo chunk size). |
