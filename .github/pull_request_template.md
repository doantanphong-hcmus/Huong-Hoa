## Mô tả thay đổi (Summary)

- Task ID (ví dụ: `S3-01`):
- Tóm tắt ngắn gọn thay đổi và phạm vi ảnh hưởng:

## Loại thay đổi (Type of Change)

- [ ] Bug fix (sửa lỗi không phá vỡ tương thích)
- [ ] Feature (tính năng mới / hoàn thiện nghiệp vụ)
- [ ] Refactor / Chore (dọn mã, CI/Docker, cấu hình)
- [ ] Documentation (cập nhật tài liệu SSOT)

## PR Doc-Sync Checklist

- [ ] Có thêm/sửa Supabase migration hoặc RPC/RLS? → Đã cập nhật `docs/database/supabase-setup.md` & `docs/database/schema-and-migrations.md`.
- [ ] Có thêm/sửa endpoint, DTO, header hoặc mã lỗi API? → Đã cập nhật `docs/api/api-reference.md`.
- [ ] Có thêm/sửa biến môi trường, script `package.json`, hoặc `docker-compose.yml`? → Đã cập nhật `README.md` / `docs/guides/development.md`.
- [ ] Đã đóng task trong `docs/sprints/sprint-4-tracking.md` (không tạo thêm file tracking rời rạc mới).

## Kiểm thử (Verification)

- [ ] `client`: `npm ci && npm run typecheck && npm run lint && npm run verify && npm run build`
- [ ] `server`: `npm ci && npm run lint && npm test && npm run test:e2e && npm run test:migrations && npm run test:migrations:v2 && npm run test:db && npm run build`
