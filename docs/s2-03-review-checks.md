# S2-03 — Nghiệm thu các sửa lỗi review

Thuật toán Hồ Ngọc Đức, xử lý ngày 30 tháng thiếu, ba cách cúng năm nhuận và các mốc Tiểu tường/Đại tường/Cát kỵ được giữ nguyên. Các thay đổi tập trung vào nhập liệu, tải dữ liệu, kiểm tra hồ sơ và khả năng chạy lại kiểm thử.

## Những thay đổi cần kiểm tra

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Ở Lịch giỗ, xóa từng chữ số của năm bằng Backspace | Ô giữ đúng phần đang gõ, không tự bật về năm cũ; lịch chưa tải năm chưa hợp lệ. |
| Xóa trắng rồi gõ một năm khác, nhấn Enter hoặc rời ô | Áp dụng năm nguyên 1801–2198. Giá trị chưa đủ/sai phạm vi được trả về năm đang xem khi xác nhận. |
| Dùng Tháng trước/sau qua tháng 12 hoặc tháng 1 | Ô năm và lịch cùng cập nhật đúng năm mới. |
| Một ô ngày chứa Tiên thường người A và Chính giỗ người B | Nhãn truy cập của ô đọc đủ tên và loại cả hai nghi lễ; panel chi tiết vẫn hiển thị cả hai. |
| Sửa người đã mất, xóa Năm mất rồi lưu | Bốn trường `lunar_day`, `lunar_month`, `death_lunar_year` về null, `death_lunar_leap` về false; không mắc lỗi vì giá trị âm lịch đang bị ẩn. |
| Gửi hồ sơ sống nhưng còn năm mất âm lịch qua API/RPC | Bị từ chối trước khi thay đổi dữ liệu. |
| Gửi giờ Chính giỗ hoặc Tiên thường như 24:00, 09:60 | API từ chối. RPC cũng chặn giờ 24:00 dù kiểu time của PostgreSQL có thể nhận giá trị này. |
| Mở ứng dụng sau đăng nhập | Một request `GET /api/family/memorials?years=...` trả thành viên và lịch năm hiện tại/năm sau; backend đọc gia phả một lần. GET không chạy seed. |
| Xem năm mới rồi quay lại năm đã tải | Chỉ năm chưa có được tải; năm đã có dùng cache, không tải lại toàn bộ ba năm. |
| Lưu/ẩn/hiện hồ sơ rồi quay lại lịch | Cache năm được xóa và lịch tính lại từ dữ liệu mới. |
| Đăng xuất hoặc chuyển tài khoản | Xóa cache, năm chọn, cảnh báo, lỗi, trạng thái tải/thất bại và lựa chọn chuẩn bị; request cũ không ghi đè phiên mới. |
| Hồ sơ thiếu thông tin lịch giỗ | Thông báo nằm inline trong Lịch giỗ; không có thanh cố định che Trang chủ/Chuẩn bị. |
| Mở Chuẩn bị vào giữa ngày có giỗ hôm nay | Tự chọn ngày giỗ hôm nay, không bỏ qua vì đã quá 00:00. |

## Database

- Cài mới: migration gốc S2-03 đã dùng `ADD COLUMN IF NOT EXISTS`, `DROP FUNCTION IF EXISTS` và transaction. Chạy các file theo thứ tự tên.
- Database đã cài S2-03: chỉ bổ sung `202612080004_s2_03_review_validation.sql`, không chạy lại setup/seed.
- Khi ghép S2-02: schema `202612070001` trước các migration S2-02; `202612080004` chạy sau S2-02 `202612080003` nếu có. Giữ `@UseGuards(FamilyAccessGuard)` ở cấp `FamilyController` để cả truy vấn một năm và truy vấn nhiều năm được bảo vệ.
- Hàm lưu kiểm tra quyền qua `private.hh_family_owner(true)` khi S2-02 đã cài, nên không biến Member thành người được ghi hay chuyển dữ liệu về owner của Admin phụ. Các trường lịch của caller cũ chỉ gửi 19 trường được giữ nguyên; caller S2-03 gửi đủ 23 trường vẫn cập nhật được.
- Kiểm tra migration bao gồm chạy lặp, nâng cấp từ bản cũ, không đổi dữ liệu hiện có, ràng buộc S2-05, quyền ghi và owner chia sẻ qua helper S2-02. Không có thay đổi seed trong lượt review này.

## Chạy kiểm tra trên máy khác hoặc CI

Từ gốc repo:

```powershell
npm.cmd --prefix server ci
npm.cmd --prefix server test
npm.cmd --prefix server run test:e2e
npm.cmd --prefix server run test:migrations
npm.cmd --prefix server run test:migrations:upgrade
npm.cmd --prefix server run test:db
npm.cmd --prefix server run test:db:memorials
npm.cmd --prefix server run test:db:upgrade
npm.cmd --prefix server run build
npm.cmd --prefix server run lint
npm.cmd --prefix client ci
npm.cmd --prefix client run check
```

`memorial.spec.ts` chạy trực tiếp trong Vitest, không cần `client/node_modules` hoặc biên dịch thủ công sang data URL. `npm run test:memorial` vẫn là lệnh tắt cho nhóm này. PGlite là devDependency trong server và lockfile; script SQL không dùng thư mục tạm.

Sau khi giải quyết conflict với Develop có S2-02, đã kiểm tra 38 unit test (gồm 8 nhóm nghiệm thu lịch), 19 kiểm tra HTTP, hai chế độ migration lịch và ba chế độ kiểm tra phân quyền SQL. `test:db:memorials` dùng migration S2-03 thực tế, sau đó S2-02 001/002/003 và S2-03 004. FE typecheck/lint/verify/build và BE build đạt; backend lint có hai cảnh báo tham số chưa dùng ở scaffold members có từ trước. Edge với API giả lập đã xác nhận các thao tác trong bảng, số request tải lịch, cache, payload khi xóa năm mất, dọn trạng thái giữa hai tài khoản, quyền Member và cập nhật menu/quyền sửa/cache lịch khi đổi vai trò.

Chưa benchmark tải production. Các kiểm tra SQL chạy trên PostgreSQL/PGlite độc lập, không sửa dữ liệu Supabase của người dùng.

Đối chiếu API trên Supabase thật: tài khoản hiện có đọc được 12 thành viên; batch 2026/2027 trả 3 ngày giỗ mỗi năm và kết quả năm 2026 khớp endpoint một năm. Không ghi hoặc seed hồ sơ trong lượt kiểm tra này.
