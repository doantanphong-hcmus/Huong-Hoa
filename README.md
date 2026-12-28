# Hương Hỏa — Nền tảng Gia phả & Quản lý Ngày giỗ Gia đình

Ứng dụng web giúp các dòng họ Việt Nam lưu giữ cây gia phả nhiều đời, quản lý hồ sơ người quá cố và bài vị số, quy đổi ngày giỗ âm – dương lịch theo năm, phân quyền thành viên theo từng gia đình, điều phối chuẩn bị lễ giỗ 2 tầng, thiệp mời RSVP công khai qua Zalo, nhắc lịch tự động qua email/thông báo và lưu giữ ký ức gia đình.

## Kiến trúc & Công nghệ thực tế

| Tầng | Công nghệ hiện tại | Ghi chú |
| --- | --- | --- |
| **Frontend (`client/`)** | React 19, TypeScript 5.9, Vite 8, **Tailwind CSS v4** (`@tailwindcss/vite`) + 15 stylesheet trong `client/src/styles/`, `fetch` (`api.ts` & `v2Api.ts`) | Code-splitting theo trang bằng `React.lazy`/`Suspense` (chunk JS chính `< 500 kB`); routing qua `history.pushState`/`popstate`. |
| **Backend (`server/`)** | NestJS 12 (`@nestjs/common` `^12.0.1`), TypeScript 6, `@supabase/supabase-js` `^2.120.0`, `@nestjs/throttler`, `nodemailer` & `resend` | Hỗ trợ song song API v1 (`/api/*` với Supabase & `FamilyAccessGuard`) và API v2 (`/api/v2/*` với PGlite Local DB, OTP Email, đa gia phả 5 vai trò, billing/entitlements, điều phối lễ giỗ 2 tầng, sổ thu chi `S4-01`, RSVP công khai `/rsvp/:token`, nhắc lịch 7/3/1 ngày `S4-05`). |
| **Database & Storage** | **v2 Local DB:** PGlite (`server/.local-db/huong-hoa-v2`) / Docker PostgreSQL 16 (`docker-compose.local-db.yml`, `localhost:5432`, DB `huong_hoa_v2`)<br>**v1 Cloud:** Supabase PostgreSQL + RLS + Private Storage (`portraits`, `memories`) | Gồm 12 migrations v1 (`supabase/migrations/`), **9 migrations v2** (`supabase/migrations_v2/`, `202612200001` → `202612240001`) và 3 seeds v2 (`supabase/seeds_v2/`). |
| **CI / Container** | Node.js 22 LTS (`.nvmrc`), GitHub Actions (`.github/workflows/ci.yml`), Docker Compose (`node:22-alpine`, Nginx SPA + `/api/` proxy) | CI chạy cả `test:migrations` (v1) lẫn `test:migrations:v2` (v2). |
| **Kiểm thử** | Vitest (`^4.1.2`), Supertest, PGlite (`@electric-sql/pglite` `^0.6.2`), `oxlint`, ESLint | Test DB/migration chạy độc lập trên PGlite, không làm bẩn Supabase thật. |

## Cấu trúc thư mục chính

```text
Huong-Hoa/
├── .github/                      # CI workflow (ci.yml), CODEOWNERS & pull_request_template.md
├── .nvmrc                        # Node 22 LTS
├── client/                       # Frontend React + Vite + Tailwind v4 + CSS + Nginx config
│   ├── src/
│   │   ├── app/                  # App shell, routing & React.lazy code-splitting
│   │   ├── components/           # AppHeader (kèm chuông thông báo S4-05), AppFooter (S4-00b), PublicHeader, OnboardingShell
│   │   ├── features/             # accounts, auth, calendar, family, home, landing, memories, plans, preparation (kèm FinanceTab S4-01), v2
│   │   ├── lib/                  # api.ts (v1) & v2Api.ts (v2 OTP, đa gia phả, billing, events, notifications)
│   │   └── styles/               # 15 stylesheet CSS (tokens base.css, fonts Be Vietnam Pro & Lora, finance.css)
│   ├── scripts/                  # verify-*.mjs (chạy qua Vite ssrLoadModule trên Node 22)
│   ├── nginx.conf                # SPA try_files + proxy /api/ -> http://server:3000
│   └── README.md                 # Hướng dẫn riêng Frontend
├── server/                       # Backend NestJS 12
│   ├── src/
│   │   ├── auth/                 # API v1 Auth & FamilyAccessGuard
│   │   ├── accounts/             # API v1 Accounts & provisioning.ts
│   │   ├── family/               # API v1 Family, lunar.ts, memorial.ts, ics.ts (RFC 5545)
│   │   ├── preparations/         # API v1 Preparations
│   │   ├── memories/             # API v1 Memories
│   │   ├── plans/                # API v1 Plans & PaymentProvider (Mock/PayOS)
│   │   ├── security/             # AppThrottlerGuard & throttle.config.ts
│   │   ├── local-db/             # LocalDbService (PGlite tự động apply migrations_v2 & seeds_v2)
│   │   ├── v2/                   # API v2: auth, families, billing, events, finances (S4-01), notifications (S4-05), mail, workspace bridge
│   │   └── supabase/             # SupabaseService (anon / user JWT / admin client)
│   ├── scripts/                  # reset-local-db.mjs, seed-5gen.mjs, seed-large-tree.mjs
│   └── test/                     # Unit/E2E specs (v1 + v2), migration-check.mjs, v2-migration-check.mjs, permissions-db.mjs
├── supabase/
│   ├── migrations/               # 12 migrations v1 (`202611280001` → `202612140001`)
│   ├── seeds/                    # Dữ liệu mẫu v1 (s2_02, s2_03, s2_08)
│   ├── migrations_v2/            # 9 migrations v2 (`202612200001` → `202612240001`) & README hướng dẫn
│   └── seeds_v2/                 # 01_catalog_and_templates.sql, 02_demo_5gen_family.sql, 03_finance_demo.sql
├── docs/                         # Trung tâm tài liệu SSOT (xem docs/README.md)
├── docker-compose.yml            # Container runtime server + client (Nginx)
└── docker-compose.local-db.yml   # PostgreSQL 16 cục bộ (localhost:5432, DB huong_hoa_v2) cho DataGrip/DBeaver
```

## Thiết lập & Chạy tại máy (Quick Start)

Yêu cầu **Node.js 22 LTS** (`.nvmrc` = `22`).

### 1. Cấu hình biến môi trường

Tạo `server/.env` từ `server/.env.example` (xem chi tiết tại [docs/guides/development.md](docs/guides/development.md)):

```dotenv
PORT=3000
APP_URL=http://localhost:5173
CLIENT_ORIGIN=http://localhost:5173

# Chế độ Local DB v2 mặc định (không bắt buộc khóa Supabase khi chạy Preview v2)
# DB_MODE=local
# SMTP_USER=email_cua_ban@gmail.com
# SMTP_PASS=xxxx_xxxx_xxxx_xxxx
```

> Nếu chạy chế độ v1 / Supabase Cloud, điền thêm `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`, `SUPABASE_SECRET_KEY`.

### 2. Chạy Backend & Frontend (tự động nạp PGlite Local DB v2)

```bash
# Nạp mới / reset Local DB v2 (tùy chọn khi pull migration/seed mới)
npm --prefix server run db:v2:reset

# Cài đặt & chạy Backend (http://localhost:3000)
npm --prefix server install
npm --prefix server run start:dev

# Cài đặt & chạy Frontend (http://localhost:5173)
npm --prefix client install
npm --prefix client run dev
```

Tài khoản demo có sẵn (mật khẩu chung `HuongHoa@2026`):
- Trưởng tộc (`owner`): `truongho@huonghoa.local`
- Phó ban (`admin`): `phoban@huonghoa.local`
- Thủ quỹ (`treasurer`): `thuquy@huonghoa.local`
- Biên tập (`editor`): `bientap@huonghoa.local`
- Thành viên (`member`): `conchau@huonghoa.local`

*(Tùy chọn xem SQL bằng DataGrip/DBeaver)*: chạy `docker compose -f docker-compose.local-db.yml up -d` và kết nối `localhost:5432`, user `postgres`, pass `postgres`, DB `huong_hoa_v2`.

## Lệnh kiểm tra chất lượng (Verification & Tests)

### Backend (`server/`)

```bash
npm --prefix server run lint                # Kiểm tra oxlint (--type-aware)
npm --prefix server test                    # Unit tests (Vitest)
npm --prefix server run test:e2e            # HTTP E2E tests (Supertest, gồm v1 + v2)
npm --prefix server run test:migrations:v2  # Kiểm tra 9 migrations + 3 seeds v2 trên PGlite
npm --prefix server run test:migrations     # Kiểm tra 12 migrations v1 trên PGlite
npm --prefix server run test:db             # Kiểm tra RLS/RPC v1 đa gia đình trên PGlite
npm --prefix server run build               # Build NestJS (tsc -p tsconfig.build.json)
```

### Frontend (`client/`)

```bash
npm --prefix client run check               # typecheck -> lint -> verify -> build
```

Chi tiết kịch bản kiểm thử và quy trình QA xem tại [docs/guides/testing-and-qa.md](docs/guides/testing-and-qa.md).

## Tài liệu hệ thống (Single Source of Truth)

Toàn bộ tài liệu sống được quản lý tập trung tại **[docs/README.md](docs/README.md)**:

- **Bàn giao v2 & Backlog Phase 4–5:** [docs/TEAM_HANDOFF_AND_BACKLOG.md](docs/TEAM_HANDOFF_AND_BACKLOG.md)
- **Hướng dẫn Migrations & Seeds v2:** [supabase/migrations_v2/README.md](supabase/migrations_v2/README.md)
- **Kiến trúc hệ thống:** [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md) & [system-architecture.svg](docs/architecture/system-architecture.svg)
- **Đặc tả REST API (v1 + v2):** [docs/api/api-reference.md](docs/api/api-reference.md)
- **Supabase & Schema/Migrations:** [docs/database/supabase-setup.md](docs/database/supabase-setup.md) & [docs/database/schema-and-migrations.md](docs/database/schema-and-migrations.md)
- **Hướng dẫn phát triển & Kiểm thử:** [docs/guides/development.md](docs/guides/development.md) & [docs/guides/testing-and-qa.md](docs/guides/testing-and-qa.md)
- **ADR Thanh toán & Bảo mật:** [docs/architecture/adr-payment-and-security.md](docs/architecture/adr-payment-and-security.md)
- **Kế hoạch & Theo dõi Sprint 3:** [docs/sprints/sprint-3-plan.md](docs/sprints/sprint-3-plan.md) & [docs/sprints/sprint-3-tracking.md](docs/sprints/sprint-3-tracking.md)
- **Kế hoạch & Theo dõi Sprint 4:** [docs/sprints/sprint-4-plan.md](docs/sprints/sprint-4-plan.md) & [docs/sprints/sprint-4-tracking.md](docs/sprints/sprint-4-tracking.md)
