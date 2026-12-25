# Hướng dẫn Phát triển (Development Guide)

Tài liệu SSOT cho thiết lập môi trường lập trình, biến môi trường, seed dữ liệu và vận hành Docker tại máy.

---

## 1. Yêu cầu môi trường

- **Node.js 22 LTS** (`v22.14.0+`, đồng bộ qua `.nvmrc` = `22`).
- **npm** đi kèm Node 22 (cài đặt riêng cho `server/` và `client/`).
- Một project **Supabase** đã chạy đủ 12 migrations trong `supabase/migrations/` (xem [supabase-setup.md](../database/supabase-setup.md)).
- *(Tùy chọn)* Docker Engine + Docker Compose để kiểm tra build container.

---

## 2. Biến môi trường (`.env`)

### Backend (`server/.env` hoặc `.env` tại gốc repo)

`ConfigModule` (`server/src/app.module.ts`) đọc theo thứ tự ưu tiên: biến môi trường tiến trình → `server/.env` → `.env` gốc.

| Biến | Bắt buộc | Mô tả & Fallback |
| --- | --- | --- |
| `PORT` | Không | Cổng HTTP của NestJS (mặc định `3000`). |
| `SUPABASE_URL` | Có | URL project Supabase (fallback: `VITE_SUPABASE_URL`). |
| `SUPABASE_PUBLISHABLE_KEY` | Có | Anon / Publishable key (fallback: `SUPABASE_ANON_KEY`, `VITE_SUPABASE_PUBLISHABLE_KEY`). |
| `SUPABASE_SECRET_KEY` | Có (cho Auth Admin) | Service Role / Secret key dùng tạo user & gỡ cờ mật khẩu tạm (fallback: `SUPABASE_SERVICE_ROLE_KEY`). **Không bao giờ** đặt prefix `VITE_` hoặc đưa xuống client. |
| `CLIENT_ORIGIN` | Khuyến nghị | Danh sách origin CORS phân tách bằng dấu `,` (ví dụ `http://localhost:5173`). |
| `APP_URL` | Khuyến nghị | URL gốc của Frontend (mặc định dev `http://localhost:5173`; dùng tạo `redirectTo` `${APP_URL}/activate` khi `AUTH_INVITE_MODE=email`). |
| `PAYMENT_PROVIDER` | Không | `mock` (mặc định dev/CI, hoàn tất ngay với badge Sandbox) hoặc `payos` (VietQR + Webhook). |
| `PAYOS_CLIENT_ID` / `PAYOS_API_KEY` / `PAYOS_CHECKSUM_KEY` | Khi `PAYMENT_PROVIDER=payos` | Thông tin kênh thanh toán PayOS Sandbox/Live và khóa HMAC-SHA256 để ký/xác thực webhook (`/api/payments/webhook/payos`). |
| `PAYOS_API_BASE_URL` | Không | URL API PayOS (mặc định `https://api-merchant.payos.vn`). |
| `OBSERVE_APP_KEY` / `OBSERVE_APP_SECRET` | Không | Khóa cho `@nestjs/observe`; chỉ kích hoạt khi có cặp key thật. |
| `THROTTLE_TTL_MS` | Không | Cửa sổ thời gian rate limit tính bằng ms (mặc định `60000`). |
| `THROTTLE_LIMIT` | Không | Ngưỡng request mặc định toàn cục mỗi cửa sổ (mặc định `60`; nếu đặt `> 60` sẽ nới tương ứng cho các route giới hạn chặt khi test/E2E). |
| `THROTTLE_DISABLED` | Không | Đặt `true` để tắt `@nestjs/throttler` ở môi trường kiểm thử cục bộ (mặc định `false`). |
| `AUTH_INVITE_MODE` | Không | Chế độ mời người dùng mới (v1): `temp_password` (mặc định) hoặc `email` (gửi link kích hoạt qua `inviteUserByEmail`). |
| `SMTP_USER` / `SMTP_PASS` | Không | Tài khoản & App Password Gmail SMTP (ưu tiên gửi OTP, link mời & email nhắc lịch giỗ v2 qua `V2MailService`; bỏ trống sẽ dùng Resend hoặc in ra console dev). |
| `SMTP_HOST` / `SMTP_PORT` | Không | Cấu hình máy chủ SMTP (mặc định `smtp.gmail.com` / `465`). |
| `RESEND_API_KEY` / `MAIL_FROM` | Không | Khóa Resend fallback và địa chỉ người gửi (mặc định `"Hương Hỏa <onboarding@resend.dev>"`). |
| `DB_MODE` | Không | `local` (mặc định chạy PGlite v2) hoặc `supabase-only` (tắt khởi tạo PGlite). |
| `LOCAL_DB_DIR` | Không | Đường dẫn lưu PGlite (mặc định `server/.local-db/huong-hoa-v2`, hoặc `memory` khi chạy test). |
| `LOCAL_JWT_SECRET` | Không | Khóa ký JWT nội bộ cho chế độ Local DB v2. |
| `REMINDER_SCHEDULER_DISABLED` | Không | Đặt `true` để tắt scheduler quét nhắc lịch giỗ tự động `S4-05` (mặc định tự tắt khi `NODE_ENV=test` / `VITEST=true`). |
| `REMINDER_POLL_INTERVAL_MS` | Không | Chu kỳ quét nhắc lịch giỗ tính bằng ms (mặc định `3600000` — 1 giờ). |

### Thiết lập PayOS Sandbox & SMTP kiểm thử (Sprint 3)
1. **PayOS Sandbox (`PAYMENT_PROVIDER=payos`):**
   - Tạo kênh thanh toán trong PayOS Dashboard, lấy `Client ID`, `API Key`, `Checksum Key` đưa vào `server/.env`.
   - Khi test webhook ở local, mở tunnel (ví dụ `cloudflared tunnel --url http://localhost:3000` hoặc `ngrok http 3000`) và trỏ Webhook URL trên PayOS về `<tunnel-url>/api/payments/webhook/payos`.
   - Nếu chưa có khóa PayOS, giữ `PAYMENT_PROVIDER=mock` để chạy toàn bộ luồng checkout với nhãn `[SANDBOX / MOCK PAYMENT]`.
2. **SMTP kiểm thử cho Email Verification:**
   - Trên Supabase Dashboard (`Project Settings → Authentication → SMTP Settings`), điền SMTP provider (Resend / Gmail App Password / Mailtrap sandbox) và thêm `${APP_URL}/activate` vào `Authentication → URL Configuration → Redirect URLs`.

### Frontend (`client/.env`)

| Biến | Bắt buộc | Mô tả |
| --- | --- | --- |
| `VITE_API_URL` | Không | Để trống khi chạy `npm run dev` (Vite proxy `/api` → `http://localhost:3000`). Chỉ điền nếu trỏ trực tiếp sang backend URL khác. |

---

## 3. Chạy phát triển tại máy (Local DB v2 mặc định)

```bash
# 1. Cài dependencies
npm --prefix server install
npm --prefix client install

# 2. (Tùy chọn) Reset & nạp lại Local DB v2 khi có migration/seed mới
npm --prefix server run db:v2:reset

# 3. Chạy Backend (port 3000) — tự nạp 8 migrations & 2 seeds v2 vào PGlite
npm --prefix server run start:dev

# 4. Chạy Frontend (port 5173) ở terminal khác
npm --prefix client run dev
```

Tài khoản demo Local DB v2 (mật khẩu chung `HuongHoa@2026`): `truongho@huonghoa.local` (`owner`), `phoban@huonghoa.local` (`admin`), `thuquy@huonghoa.local` (`treasurer`), `bientap@huonghoa.local` (`editor`), `conchau@huonghoa.local` (`member`).

*(Tùy chọn)* Xem SQL trực quan bằng DataGrip/DBeaver trên Docker PostgreSQL 16:
```bash
docker compose -f docker-compose.local-db.yml up -d
```
Thông số kết nối: Host `localhost`, Port **`5432`**, Database **`huong_hoa_v2`**, User `postgres`, Password `postgres`.

---

## 4. Nạp dữ liệu mẫu (Seeding)

### SQL Seeds (`supabase/seeds/`) — Chạy trong Supabase SQL Editor
- `supabase/seeds/s2_02_member_access.sql`: dữ liệu kiểm thử phân quyền Admin / Member.
- `supabase/seeds/s2_03_complete_existing.sql`: điền bổ sung trường lịch giỗ âm lịch cho hồ sơ quá cố hiện có (chỉ chạy một lần trên dữ liệu mẫu; điền `target_email` nếu tài khoản thuộc nhiều gia phả).
- `supabase/seeds/s2_08_full_5gen_seed.sql`: bộ dữ liệu gia phả 5 thế hệ đầy đủ.

### Node Seed Scripts (`server/scripts/`)
Dùng khi cần sinh nhanh gia phả mẫu lớn qua Supabase Admin API (yêu cầu `SUPABASE_URL` và `SUPABASE_SECRET_KEY` trong env):
- `node server/scripts/seed-5gen.mjs`
- `node server/scripts/seed-large-tree.mjs`

---

## 5. Chạy bằng Docker Compose

Hệ thống runtime dùng **Supabase** nên không cần container PostgreSQL cục bộ (`node:22-alpine` thống nhất cho cả `server` và `client`, kèm `client/nginx.conf` cho SPA fallback `try_files` + proxy `/api/` sang `server:3000` với `X-Forwarded-For` khớp `trust proxy = 1`). Tệp `docker-compose.yml` truyền đầy đủ các biến môi trường Sprint 3 (`PAYMENT_PROVIDER`, `PAYOS_*`, `THROTTLE_*`, `AUTH_INVITE_MODE`).

```bash
# Kiểm tra cú pháp cấu hình Compose
docker compose config --quiet

# Build và khởi động server + client
docker compose up --build

# Chạy nền & xem log
docker compose up -d --build
docker compose logs -f server client

# Dừng container
docker compose down
```

---

## 6. Kiểm tra trước khi tạo PR

```bash
# Backend
npm --prefix server run lint
npm --prefix server test
npm --prefix server run test:e2e
npm --prefix server run test:migrations:v2
npm --prefix server run test:migrations
npm --prefix server run test:db
npm --prefix server run build

# Frontend
npm --prefix client run check
```

Xem quy chuẩn commit, nhánh và PR Doc-Sync tại [doc-reorg-and-process.md](../sprints/doc-reorg-and-process.md).
