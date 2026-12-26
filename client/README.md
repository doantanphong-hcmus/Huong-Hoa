# Hương Hỏa Frontend

Frontend React 19, TypeScript 5.9, Vite 8, **Tailwind CSS v4** (`@tailwindcss/vite`) và hệ thống stylesheet `client/src/styles/` (14 tệp CSS) cho hệ thống Hương Hỏa.

## Yêu cầu môi trường

- **Node.js 22 LTS** (`.nvmrc` = `22`). Các script `verify:*` (bao gồm `verify:calendar` và `verify:preparation`) dùng Vite `ssrLoadModule` để thực thi ổn định trên Node 22.

## Kiến trúc Frontend chính

- `src/app/App.tsx`: điều hướng SPA (`history.pushState`/`popstate`) và **code-splitting theo trang** bằng `React.lazy` / `Suspense` giúp giữ chunk JS chính (`dist/assets/index-*.js`) dưới `500 kB`.
- `src/lib/api.ts`: client HTTP v1 (`/api/*`, tự động gắn Bearer JWT + `x-family-id`).
- `src/lib/v2Api.ts`: client HTTP v2 (`/api/v2/*` cho OTP Email, đa gia phả 5 vai trò, billing/entitlements, điều phối lễ giỗ 2 tầng, RSVP `/rsvp/:token` và thông báo nhắc lịch `S4-05`).
- `src/styles/`: 14 stylesheet kết hợp Tailwind CSS v4 với design tokens gốc của Hương Hỏa (`#f7f0df`, `#344527`, `#c9a66d`, self-hosted `Be Vietnam Pro` & `Lora`).

## Chạy tại máy

```bash
npm ci
npm run dev
```

Vite dev server tự proxy `/api` sang `http://localhost:3000`. Nếu cần trỏ sang URL backend khác, cấu hình `VITE_API_URL` trong `client/.env` (xem `.env.example` gốc).

## Kiểm tra trước khi tích hợp

```bash
npm run check
```

Lệnh chạy tuần tự `typecheck` (`tsc -b`), `lint` (`eslint --max-warnings 0`), `verify` (`verify:calendar`, `verify:family`, `verify:preparation`, `verify:api`, `verify:plans`) và `build` (`vite build`).

## Docker & Nginx SPA

Image Docker frontend build bằng `node:22-alpine` và phục vụ qua `nginx:alpine` kèm `client/nginx.conf`:
- `try_files $uri $uri/ /index.html;` để F5 trực tiếp trên các route SPA như `/dashboard/:slug/family` hoặc `/dashboard/:slug/preparation/:eventId` không bị lỗi `404`.
- `location /api/` proxy về `http://server:3000` (với `client_max_body_size 30m;` hỗ trợ upload ảnh/video kỷ niệm) trong mạng Docker Compose.

```bash
docker build -t huong-hoa-frontend .
docker run --rm -p 8080:80 huong-hoa-frontend
```

Mở `http://localhost:8080` để xem ứng dụng.
