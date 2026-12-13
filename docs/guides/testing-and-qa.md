# Hướng dẫn Kiểm thử & QA — Hương Hỏa

Tài liệu này là SSOT cho quy trình kiểm thử tự động (Backend, Database PGlite, Frontend) và danh sách kiểm tra nghiệm thu thủ công.

## 1. Bộ lệnh kiểm tra tự động (CI & Local)

Chạy trên **Node.js 22 LTS** (`.nvmrc` = `22`) từ thư mục gốc repository (khớp với `.github/workflows/ci.yml`):

### Backend (`server/`)

```bash
npm --prefix server run lint              # oxlint --type-aware trên src/ và test/
npm --prefix server test                  # Unit tests (Vitest, gồm thuật toán âm lịch Hồ Ngọc Đức)
npm --prefix server run test:e2e          # HTTP E2E tests (Supertest, gồm x-family-id, preparations, memories)
npm --prefix server run test:migrations   # Chạy mới toàn bộ chuỗi 11 migrations trên PGlite
npm --prefix server run test:migrations:upgrade  # Kiểm tra nâng cấp từ bản cũ trên PGlite
npm --prefix server run test:db           # Kiểm tra RLS, RPC đa gia đình, Admin/Member, S3-07/S3-08 trên PGlite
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
