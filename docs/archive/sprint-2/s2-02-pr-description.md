> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Mô tả PR lịch sử của S2-02 (`4da143e`, trước PR #10 multi-family). Xem SSOT hiện tại tại [docs/README.md](../../README.md).

## S2-02 — Đăng nhập và phân quyền gia đình

Admin và Member đăng nhập vào cùng gia phả; Member chỉ đọc. Admin có trang quản trị để tạo tài khoản, đổi vai trò, khóa/mở khóa. Backend, SQL RPC và RLS cùng kiểm tra quyền hiện tại; gia đình luôn phải còn một Admin hoạt động.

Đã xử lý các góp ý review: logout thu hồi phiên database và refresh token Supabase hiện tại; tạo tài khoản lỗi có thể thử lại an toàn; lời mời xác thực một lần và thử lại mật khẩu được; hủy lời mời không khôi phục tài khoản cũ. Ảnh lỗi không làm mất gia phả. Header lấy quyền từ state đã xác thực; polling bỏ qua tab ẩn, không chồng yêu cầu và chỉ làm mới gia phả khi cần. Dọn luồng đăng ký công khai không dùng ở FE.

SQL dùng định nghĩa RPC tường minh và điều kiện owner trực tiếp trong policy. Đã kiểm tra caller 19/23 trường, giữ dữ liệu S2-03 khi client cũ lưu hồ sơ và nâng cấp từ migration đã triển khai.

### Database và tích hợp PR #4

- Cài mới: giữ thứ tự `202612070001` (S2-03, khi ghép PR #4) → S2-02 `202612080001` → `202612080002` → `202612080003`.
- Database đã chạy 001/002: chỉ bổ sung `202612080003_s2_02_review_hardening.sql`; không chạy lại setup/seed.
- Giữ `@UseGuards(FamilyAccessGuard)` ở cấp `FamilyController` khi ghép endpoint `GET /api/family/memorials`. Có kiểm tra HTTP xác nhận GET thêm vào controller vẫn kế thừa guard, Member được đọc, khách/tài khoản khóa bị chặn.
- Không mang lại phiên bản RPC dùng `auth.uid()` làm owner sau khi áp dụng migration mới.

### Validation

- FE: `npm.cmd run check`.
- BE: 26 unit test, 10 kiểm tra HTTP, build; lint có hai cảnh báo tham số chưa dùng có từ trước ở scaffold members.
- PostgreSQL/PGlite: `npm.cmd run test:db`, `test:db:memorials`, `test:db:upgrade`; dependency nằm trong devDependencies/lockfile, không dùng `.tmp`.
- Edge: thử lại/hủy kích hoạt, đồng bộ vai trò, chống giả mạo giao diện qua localStorage, tab ẩn và tải lại gia phả có điều kiện.
- Supabase thật: Member đọc được 12 thành viên; logout chặn truy vấn database và làm refresh token hết hiệu lực.

Checklist chi tiết: [docs/s2-02-acceptance.md](s2-02-acceptance.md). Chưa kiểm tra nhận email SMTP thật hoặc benchmark tải production.
