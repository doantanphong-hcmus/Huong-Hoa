# Hương Hỏa — Nền tảng Gia phả & Quản lý Ngày giỗ Gia đình

Ứng dụng web giúp các dòng họ Việt Nam lưu giữ cây gia phả nhiều đời, quản lý hồ sơ người quá cố và bài vị số, quy đổi ngày giỗ âm – dương lịch theo năm, phân quyền thành viên theo từng gia đình, chuẩn bị lễ giỗ và lưu giữ ký ức gia đình.

## Kiến trúc & Công nghệ thực tế

| Tầng | Công nghệ hiện tại | Ghi chú |
| --- | --- | --- |
| **Frontend (`client/`)** | React 19, TypeScript 5.9, Vite 8, CSS thuần (`client/src/styles/`), `fetch` (`client/src/lib/api.ts`) | Không dùng Axios, React Router hay Tailwind CSS; routing qua `history.pushState`/`popstate`. |
| **Backend (`server/`)** | NestJS 12 (`@nestjs/common` `^12.0.1`), TypeScript 6, `@supabase/supabase-js` `^2.120.0`, `@nestjs/throttler` | Xác thực và phân quyền theo request qua `FamilyAccessGuard` (`@AdminOnly` / `@MemberAllowed`) + header `x-family-id`; rate limiting đa tầng (`AppThrottlerGuard`, `trust proxy = 1`); cổng thanh toán `PaymentProvider` (`Mock`/`PayOS`) với webhook HMAC-SHA256; không dùng TypeORM. |
| **Database & Storage (`supabase/`)** | PostgreSQL trên Supabase, RLS, RPC (`SECURITY DEFINER`), Supabase Auth, Private Storage buckets (`portraits`, `memories`) | Gồm 12 file SQL migration tuần tự trong `supabase/migrations/` (`202611280001` → `202612140001`). |
| **CI / Container** | Node.js 22 LTS (`.nvmrc`), GitHub Actions (`.github/workflows/ci.yml`), Docker Compose (`node:22-alpine`, Nginx SPA + `/api/` proxy) | Không cần container PostgreSQL cục bộ khi phát triển/test nhờ Supabase + PGlite. |
| **Kiểm thử** | Vitest (`^4.1.2`), Supertest, PGlite (`@electric-sql/pglite` `^0.6.2`), `oxlint`, ESLint | Test DB/migration chạy độc lập trên PGlite, không làm bẩn Supabase thật. |

## Cấu trúc thư mục chính

```text
Huong-Hoa/
├── .github/                 # CI workflow (ci.yml), CODEOWNERS & pull_request_template.md (PR Doc-Sync Checklist)
├── .nvmrc                   # Node 22 LTS
├── client/                  # Frontend React + Vite + plain CSS + Nginx config
│   ├── src/
│   │   ├── app/             # App shell & điều hướng
│   │   ├── components/      # AppHeader, v.v.
│   │   ├── features/        # accounts, auth, calendar, family, home, landing, memories, plans, preparation
│   │   ├── lib/             # api.ts (fetch client + refresh token + x-family-id)
│   │   └── styles/          # 11 stylesheet CSS thuần + fonts self-hosted (Be Vietnam Pro, Lora)
│   ├── scripts/             # verify-*.mjs (chạy qua Vite ssrLoadModule trên Node 22)
│   ├── nginx.conf           # SPA try_files + proxy /api/ -> http://server:3000
│   └── README.md            # Hướng dẫn riêng Frontend
├── server/                  # Backend NestJS 12
│   ├── src/
│   │   ├── auth/            # AuthController, AuthService, FamilyAccessGuard
│   │   ├── accounts/        # AccountsController, AccountsService, provisioning.ts (mời email/temp_password, khóa/đổi role)
│   │   ├── family/          # FamilyController, FamilyService, lunar.ts, memorial.ts, ics.ts (RFC 5545)
│   │   ├── preparations/    # PreparationsController, PreparationsService (tasks, assignees & households)
│   │   ├── memories/        # MemoriesController, MemoriesService (posts, likes, bucket memories)
│   │   ├── plans/           # PlansController, PlansService, PaymentProvider (Mock/PayOS), PaymentsWebhookController
│   │   ├── security/        # AppThrottlerGuard, throttle.config.ts (rate limiting đa tầng)
│   │   └── supabase/        # SupabaseService (anon / user JWT / admin client)
│   ├── scripts/             # seed-5gen.mjs, seed-large-tree.mjs
│   └── test/                # Unit/E2E specs, migration-check.mjs, permissions-db.mjs
├── supabase/
│   ├── migrations/          # 12 migrations chuẩn (`202611280001` → `202612140001`)
│   └── seeds/               # Dữ liệu mẫu kiểm thử (s2_02, s2_03, s2_08)
├── docs/                    # Trung tâm tài liệu SSOT (xem docs/README.md)
└── docker-compose.yml       # Cấu hình chạy container server + client (Nginx)
```

## Thiết lập & Chạy tại máy (Quick Start)

Yêu cầu **Node.js 22 LTS** (`.nvmrc` = `22`) và một project Supabase đã chạy đủ 12 migrations trong `supabase/migrations/`.

### 1. Cấu hình biến môi trường

Tạo `server/.env` từ `server/.env.example` (xem chi tiết tại [docs/guides/development.md](docs/guides/development.md)):

```dotenv
PORT=3000
SUPABASE_URL=https://YOUR_PROJECT.supabase.co
SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
SUPABASE_SECRET_KEY=YOUR_BACKEND_SECRET_KEY
CLIENT_ORIGIN=http://localhost:5173
APP_URL=http://localhost:5173
```

Frontend mặc định proxy `/api` tới `http://localhost:3000` qua Vite (`client/vite.config.ts`), nên `client/.env` có thể để trống khi phát triển tại máy.

### 2. Cài đặt & chạy Backend (`server/`)

```bash
cd server
npm install
npm run start:dev
```

Backend lắng nghe tại `http://localhost:3000`.

### 3. Cài đặt & chạy Frontend (`client/`)

```bash
cd client
npm install
npm run dev
```

Frontend chạy tại `http://localhost:5173`.

## Lệnh kiểm tra chất lượng (Verification & Tests)

### Backend (`server/`)

```bash
npm --prefix server run lint              # Kiểm tra oxlint (--type-aware)
npm --prefix server test                  # Unit tests (Vitest, gồm thuật toán âm lịch Hồ Ngọc Đức)
npm --prefix server run test:e2e          # HTTP E2E tests (Supertest)
npm --prefix server run test:migrations   # Kiểm tra chuỗi 12 migrations trên PGlite
npm --prefix server run test:db           # Kiểm tra RLS/RPC đa gia đình trên PGlite
npm --prefix server run build             # Build NestJS (tsc -p tsconfig.build.json)
```

### Frontend (`client/`)

```bash
npm --prefix client run check             # Chạy tuần tự: typecheck -> lint -> verify -> build
```

Chi tiết kịch bản kiểm thử, seed dữ liệu và quy trình QA xem tại [docs/guides/testing-and-qa.md](docs/guides/testing-and-qa.md).

## Tài liệu hệ thống (Single Source of Truth)

Toàn bộ tài liệu sống được quản lý tập trung tại **[docs/README.md](docs/README.md)**:

- **Kiến trúc hệ thống:** [docs/architecture/system-architecture.md](docs/architecture/system-architecture.md) & [system-architecture.svg](docs/architecture/system-architecture.svg)
- **Đặc tả REST API:** [docs/api/api-reference.md](docs/api/api-reference.md)
- **Supabase & Schema/Migrations:** [docs/database/supabase-setup.md](docs/database/supabase-setup.md) & [docs/database/schema-and-migrations.md](docs/database/schema-and-migrations.md)
- **Hướng dẫn phát triển & Kiểm thử:** [docs/guides/development.md](docs/guides/development.md) & [docs/guides/testing-and-qa.md](docs/guides/testing-and-qa.md)
- **ADR Thanh toán & Bảo mật:** [docs/architecture/adr-payment-and-security.md](docs/architecture/adr-payment-and-security.md)
- **Kế hoạch & Theo dõi Sprint 3:** [docs/sprints/sprint-3-plan.md](docs/sprints/sprint-3-plan.md) & [docs/sprints/sprint-3-tracking.md](docs/sprints/sprint-3-tracking.md)
- **Kế hoạch & Theo dõi Sprint 4:** [docs/sprints/sprint-4-plan.md](docs/sprints/sprint-4-plan.md) & [docs/sprints/sprint-4-tracking.md](docs/sprints/sprint-4-tracking.md)
