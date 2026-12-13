> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Mô tả PR lịch sử của S2-03 (`c00ffc8`). Xem SSOT hiện tại tại [docs/README.md](../../README.md).

## S2-03 — Sửa các góp ý review lịch giỗ âm dương

Ô năm trên Lịch giỗ cho phép xóa/gõ lại và xác nhận bằng Enter/blur. Xóa năm mất dương lịch dọn luôn các trường âm lịch bị ẩn. Nhãn ô ngày đọc đủ các nghi lễ trùng ngày; Chuẩn bị vẫn chọn ngày giỗ hôm nay sau 00:00. Cảnh báo lịch được đặt inline trong trang Lịch giỗ.

Ứng dụng tải lịch nhiều năm và danh sách thành viên bằng một request, backend đọc gia phả một lần, không seed khi GET. Cache theo năm được xóa khi sửa hồ sơ hoặc đổi tài khoản; logout dọn toàn bộ cảnh báo/lỗi/trạng thái lịch và không để request cũ cập nhật phiên mới. Endpoint `?year=` hiện có vẫn hoạt động; `?years=` nhận tối đa ba năm và từ chối tham số sai trước khi đọc dữ liệu.

Giữ nguyên thuật toán Hồ Ngọc Đức và ràng buộc S2-05. Bổ sung kiểm tra năm mất âm lịch còn sót trên hồ sơ sống, kiểm tra cả hai giờ cúng; migration gốc chạy lặp được và có bản hiệu chỉnh cho database đã cài.

### Validation

- Sau khi hợp nhất Develop có S2-02: 38 unit test qua `npm --prefix server test`, gồm các mốc đối chiếu, round-trip 1990–2035, tháng thiếu, ba chế độ nhuận và các mốc năm giỗ.
- 19 kiểm tra HTTP, gồm tải theo nhóm năm một lần, từ chối batch không hợp lệ và guard thực tế trên cả endpoint một năm/nhiều năm.
- `test:migrations` và `test:migrations:upgrade`: cài mới/nâng cấp, chạy lặp, giữ dữ liệu, ràng buộc S2-05, caller 19/23 trường và helper quyền S2-02.
- `test:db`, `test:db:memorials`, `test:db:upgrade`: phân quyền, ảnh private và dữ liệu chia sẻ; kiểm tra cả chuỗi migration S2-03 → S2-02 → S2-03 004 thực tế.
- FE `check` và BE `build` đạt. BE lint có hai cảnh báo tham số chưa dùng có từ trước ở scaffold members.
- Edge sau merge: Backspace/gõ lại năm, cache và số request, xóa năm mất rồi lưu, hai nghi lễ trùng ngày, ngày giỗ hôm nay, đăng xuất/đăng nhập tài khoản khác và cập nhật menu/quyền sửa/cache khi đổi vai trò.
- Lượt đối chiếu Supabase trước merge: đọc 12 thành viên, batch 2026/2027 có 3 ngày giỗ mỗi năm, kết quả khớp endpoint một năm; không ghi hồ sơ. Lượt giải quyết conflict chỉ kiểm tra SQL độc lập và API giả lập, không chạy migration/seed trên Supabase thật.

### Migration và ghép S2-02

Database đã cài S2-03 chỉ cần bổ sung `202612080004_s2_03_review_validation.sql`, không chạy lại seed. Khi ghép S2-02, giữ thứ tự schema S2-03 `202612070001` → S2-02 `202612080001`/`002`/`003` → S2-03 `202612080004`. Giữ guard cấp `FamilyController` cho cả `GET /api/family/memorials?year=` và `?years=`. Hàm lưu dùng helper phân quyền S2-02 khi có, đồng thời giữ trường lịch khi caller cũ không gửi cấu hình mới.

Đã giải quyết conflict với Develop: giữ user/role đã xác thực và quyền Member từ S2-02 cùng cache lịch của S2-03; đổi vai trò làm mới lịch qua batch hiện có. `FamilyService` giữ phần ký URL ảnh private và xử lý lỗi ảnh của S2-02 cùng các trường âm lịch/validation của S2-03.

Checklist: [s2-03-review-checks.md](s2-03-review-checks.md). Chưa benchmark tải production.
