# Quy trình Kỹ thuật, Git, CI & Doc-Sync

Tài liệu SSOT quy định kỷ luật phối hợp cho toàn đội ngũ và AI agent làm việc trên repository Hương Hỏa.

---

## 1. Quy tắc quản trị SSOT Tài liệu

1. **Một chủ đề – Một nguồn sự thật:** Mỗi chủ đề kỹ thuật chỉ có đúng 1 tài liệu SSOT đăng ký tại [docs/README.md](../README.md).
2. **Đóng băng khu vực `docs/archive/`:** Toàn bộ tệp trong `docs/archive/` ở trạng thái `read-only` và có banner cảnh báo đầu tệp (`[ARCHIVED - DO NOT USE AS CURRENT SPEC]` hoặc `[ACADEMIC COURSE REPORT - NOT CODE SSOT]`). Không lấy đặc tả từ `archive/` để code.
3. **Code-Evidence Rule:** Chỉ ghi tên file, bảng DB, RPC, endpoint và biến env thực tế có trên `main`. Đề xuất tương lai chưa merge phải gắn nhãn `[PROPOSED]`.

---

## 2. Sáu cải tiến quy trình áp dụng từ Sprint 3

1. **Quản trị Git & Nhánh:**
   - Dùng một mô hình nhánh thống nhất: `main` luôn xanh; tách nhánh `feat/<id>-<slug>` hoặc `fix/<id>-<slug>` từ `main` và mở PR về `main` (không giữ nhánh trung gian `Develop` gây merge vòng).
   - Xóa nhánh feature ngay sau khi merge (kể cả `origin/S2-06` sau khi hoàn tất `S3-04`).
   - Mọi thay đổi interface/contract dùng chung (như `x-family-id`) phải cập nhật E2E test và mock trong cùng PR.
2. **Vệ sinh Working Tree & Dependencies:**
   - Không commit thư mục sinh tự động (`.archify/`), file HTML export tạm (`Analysis_Report.html`, `Design_Report.html`) hay file scratch — đã chặn tại `.gitignore`.
   - Không để thay đổi lockfile dở dang trong `git stash`; mọi sửa đổi `package.json` phải cập nhật `package-lock.json` và kiểm chứng `npm ci`.
3. **Tự động hóa CI & Chuẩn môi trường Node 22:**
   - Thống nhất **Node.js 22** qua `.nvmrc`, Dockerfiles (`node:22-alpine`) và `.github/workflows/ci.yml`.
   - Mọi PR vào `main` bắt buộc vượt qua CI cả `client` (`typecheck`, `lint`, `verify`, `build`) và `server` (`lint`, `test`, `test:e2e`, `test:migrations`, `test:db`, `build`).
4. **Kỷ luật Contract-First & Không Mock Âm Thầm:**
   - Chốt schema SQL + DTO/API contract trước khi nối UI; không merge màn hình phụ thuộc `localStorage`/state tạm khi tính năng yêu cầu lưu trữ đa thiết bị.
   - Không để nút bấm không có handler: chức năng chưa phát hành phải ẩn hoặc gắn trạng thái vô hiệu hóa rõ ràng.
   - Luồng checkout mô phỏng phải gắn nhãn môi trường `[SANDBOX / MOCK PAYMENT]` cho tới khi tích hợp cổng thanh toán thật.
5. **Tách bạch Tài liệu Học thuật & Tài liệu Kỹ thuật:**
   - Báo cáo môn học được cô lập trong `docs/archive/academic/` với nhãn `[ACADEMIC COURSE REPORT - NOT CODE SSOT]`.
6. **Quản trị Backlog & Tracking sống:**
   - Cập nhật duy nhất tại `docs/sprints/sprint-3-tracking.md` (đang chờ hoàn thiện) trong chính PR đóng task; không tạo thêm file tracking rời rạc ở gốc `docs/`.

---

## 3. PR Doc-Sync Checklist (bắt buộc trong `.github/pull_request_template.md`)

- [ ] Có thêm/sửa Supabase migration hoặc RPC/RLS? → Đã cập nhật `docs/database/supabase-setup.md` & `docs/database/schema-and-migrations.md`.
- [ ] Có thêm/sửa endpoint, DTO, header hoặc mã lỗi API? → Đã cập nhật `docs/api/api-reference.md`.
- [ ] Có thêm/sửa biến môi trường, script `package.json`, hoặc `docker-compose.yml`? → Đã cập nhật `README.md` / `docs/guides/development.md`.
- [ ] Đã cập nhật trạng thái task trong `docs/sprints/sprint-3-tracking.md` (không tạo file tracking rời rạc mới).
