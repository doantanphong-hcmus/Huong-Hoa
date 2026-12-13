# Hương Hỏa Frontend

Frontend React 19, TypeScript 5.9, Vite 8 và CSS thuần (`client/src/styles/`) cho hệ thống Hương Hỏa.

## Yêu cầu môi trường

- **Node.js 22 LTS** (`.nvmrc` = `22`). Các script `verify:*` (bao gồm `verify:calendar` và `verify:preparation`) dùng Vite `ssrLoadModule` để thực thi ổn định trên Node 22.

## Chạy tại máy

```bash
npm ci
npm run dev
```

Vite dev server tự proxy `/api` sang `http://localhost:3000`. Nếu cần trỏ sang URL backend khác, cấu hình `VITE_API_URL` trong `client/.env` (xem `client/.env.example`).

## Kiểm tra trước khi tích hợp

```bash
npm run check
```

Lệnh chạy tuần tự `typecheck` (`tsc -b`), `lint` (`eslint --max-warnings 0`), `verify` (`verify:calendar`, `verify:family`, `verify:preparation`, `verify:api`, `verify:plans`) và `build` (`vite build`).

## Docker & Nginx SPA

Image Docker frontend build bằng `node:22-alpine` và phục vụ qua `nginx:alpine` kèm `client/nginx.conf`:
- `try_files $uri $uri/ /index.html;` để F5 trực tiếp trên các route SPA như `/dashboard/:slug/family` không bị lỗi `404`.
- `location /api/` proxy về `http://server:3000` (với `client_max_body_size 30m;` hỗ trợ upload ảnh/video kỷ niệm) trong mạng Docker Compose.

```bash
docker build -t huong-hoa-frontend .
docker run --rm -p 8080:80 huong-hoa-frontend
```

Mở `http://localhost:8080` để xem ứng dụng.
