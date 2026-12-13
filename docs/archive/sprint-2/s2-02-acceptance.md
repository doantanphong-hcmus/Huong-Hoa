> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Bản nghiệm thu S2-02 ban đầu (mô hình 1 gia đình/user). Đã được thay thế (superseded) bởi `supabase/migrations/202612120001_plan_multi_family.sql` (multi-family + `x-family-id` + plans). Xem SSOT tại [docs/database/schema-and-migrations.md](../../database/schema-and-migrations.md) và [docs/api/api-reference.md](../../api/api-reference.md).

# S2-02 — Đăng nhập và phân quyền gia đình

## Hành vi đã cài đặt

- Mỗi tài khoản có một quyền Admin/Member trong một gia phả. Member dùng chung dữ liệu của Admin qua `family_owner_id`; không sao chép hay tạo lại thành viên gia phả.
- Admin có tab **Quản trị tài khoản**: thêm tài khoản, đổi vai trò, khóa/mở khóa. Có thể đặt mật khẩu khởi tạo hoặc để trống để gửi lời mời email.
- Member chỉ xem hồ sơ đang hiển thị. Các nút thêm/sửa/ẩn, xem hồ sơ đã ẩn và tab quản trị không hiện cho Member. API, SQL RPC và RLS đều kiểm tra quyền độc lập với giao diện.
- Vai trò lấy từ database, không tin `user_metadata` hay dữ liệu FE. Tài khoản mới đăng ký trực tiếp qua Supabase không tự có quyền gia đình; endpoint đăng ký công khai của ứng dụng bị chặn.
- Gia đình phải còn ít nhất một Admin không bị khóa. Kiểm tra này áp dụng cả khi Admin tự khóa/hạ quyền và khi gửi yêu cầu trực tiếp; thao tác đổi quyền được tuần tự hóa theo gia đình trong database.
- Khóa/hạ quyền có hiệu lực ở yêu cầu dữ liệu tiếp theo, không đợi JWT hết hạn. FE kiểm tra phiên mỗi 30 giây khi tab hiện; focus/visibilitychange được giới hạn cách nhau ít nhất 10 giây và không chồng yêu cầu. Chỉ tải lại gia phả khi đổi quyền hoặc cần làm mới ảnh trên trang Gia đình (2 phút). Header và nút thao tác dùng user đã xác thực trong state React.
- Đăng xuất thu hồi phiên hiện tại ở cả database ứng dụng và Supabase Auth (`scope=local`); refresh token của phiên đó không dùng lại được. Các phiên trên thiết bị khác vẫn hoạt động. Nếu một dịch vụ thu hồi lỗi, backend báo lỗi và giao diện hiển thị cảnh báo thay vì báo thành công.
- Ảnh thờ trong bucket `portraits` chuyển sang private, được cấp URL xem trong 5 phút cho người có quyền. Upload trả bản xem trước; database lưu đường dẫn ổn định. Khi ký ảnh bị lỗi hoặc ảnh không còn tồn tại, backend ghi cảnh báo và vẫn trả hồ sơ với ảnh mặc định. Ảnh ở website bên ngoài vẫn theo quyền của website đó.
- Tài khoản tạo dở có marker chỉ backend đặt được trong Auth `app_metadata`, gắn với đúng gia đình. Gửi lại cùng form sẽ tiếp tục cấp quyền/gửi email; không đổi mật khẩu, không xóa user có sẵn và không chuyển tài khoản sang gia đình khác. RPC gán quyền khi thử lại giữ nguyên vai trò/trạng thái đã có. Marker không được dùng làm nguồn phân quyền.
- Lời mời được đổi sang phiên kích hoạt đúng một lần, kể cả React StrictMode. Đặt mật khẩu thất bại có thể gửi lại bằng phiên này. Chỉ ghi phiên đăng nhập sau khi đặt mật khẩu thành công; hủy lời mời về đăng nhập và không khôi phục tài khoản cũ.
- Việc tải gia phả không tự chạy seed nữa. S2-02 không sửa tìm kiếm, bộ lọc hoặc quan hệ trên cây gia phả.

## Áp dụng cho database hiện có

1. Cấu hình backend theo [supabase.md](supabase.md), bao gồm `SUPABASE_SECRET_KEY` hoặc `SUPABASE_SERVICE_ROLE_KEY`. Khóa này không đưa xuống FE.
2. Database mới chạy các migration theo thứ tự tên file, gồm S2-02 `202612080001`, `202612080002`, `202612080003`. Nếu 001/002 đã chạy, **chỉ chạy thêm** `202612080003_s2_02_review_hardening.sql`, không chạy lại setup/seed. Migration mới giữ dữ liệu, định nghĩa RPC tường minh, đặt điều kiện owner trực tiếp trong RLS để dùng index và cho phép thử lại gán quyền an toàn. Các trường S2-03 được giữ nguyên khi client cũ chỉ gửi 19 trường; client S2-03 có thể gửi đủ 23 trường. Không có sửa thân hàm bằng `pg_get_functiondef`/`replace()` trong migration hiện hành. File 001 được cập nhật cho cài mới; file 003 nâng cấp database đã chạy bản 001 cũ.
3. Nếu tài khoản Member được tạo qua Supabase Auth ngoài ứng dụng, chạy `supabase/seeds/s2_02_member_access.sql` sau khi điền `admin_email` và `member_email`. Script chỉ gán tài khoản có sẵn; không tạo người trong gia phả và không ghi đè quyền/gia phả khác. Tài khoản được Admin tạo trong giao diện được gán tự động.
4. Khởi động lại backend để đọc secret key; tải lại FE. Phiên đăng nhập cũ được cập nhật vai trò từ backend.

Database mới chưa có gia phả cần tạo tài khoản Admin đầu tiên trong Supabase Authentication, rồi cấp quyền cho đúng email qua SQL Editor trước khi thêm hồ sơ từ giao diện:

```sql
insert into public.family_accounts(user_id, family_owner_id, role)
select id, id, 'Admin' from auth.users
where lower(email) = lower('THAY_EMAIL_ADMIN')
on conflict (user_id) do nothing;
```

Chỉ dùng bước khởi tạo này cho Admin đầu tiên. Các tài khoản tiếp theo do Admin thêm trong ứng dụng.

Cảnh báo **Potential issue detected / destructive operation** trong SQL Editor xuất hiện vì migration dùng `DROP POLICY` để thay policy cũ. Các câu đó không xóa bảng hay hồ sơ. Nếu xuất hiện `ERROR`, xử lý lỗi trước khi chạy lại; không chạy lại cả file khi migration đã thành công.

Nhánh S2-02 xuất phát từ Develop, không tự mang phần giao diện/thuật toán S2-03 của nhánh khác vào. Khi hợp nhất PR #4, giữ migration S2-03 `202612070001` trước các migration S2-02 và giữ `@UseGuards(FamilyAccessGuard)` ở cấp `FamilyController`, để `GET /api/family/memorials` mới cũng được bảo vệ. Không ghi đè các định nghĩa RPC của 003 bằng phiên bản dùng `auth.uid()` làm owner. Fixture S2-03 chỉ phục vụ kiểm thử, không thay cho migration production của PR #4.

## Kiểm tra trên giao diện

Mở Admin ở cửa sổ thường và Member ở cửa sổ ẩn danh để giữ hai phiên độc lập. Dùng tài khoản Member đã cấp cùng gia phả; không cần tạo hồ sơ gia phả mới.

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Đăng nhập Admin | Có tab Quản trị tài khoản và các nút thêm/sửa/ẩn trong Gia đình. |
| Mở Quản trị tài khoản | Thấy email, họ tên, vai trò và trạng thái của các tài khoản cùng gia phả. |
| Đăng nhập Member, mở Gia đình → Thành viên/Bài vị số | Xem cùng hồ sơ đang hiển thị của Admin; không có nút thêm/sửa/ẩn hay tab quản trị. Hồ sơ Admin đã ẩn không được trả về cho Member. |
| Admin thêm tài khoản với mật khẩu khởi tạo ít nhất 8 ký tự | Tài khoản xuất hiện trong danh sách, mặc định Member và đăng nhập được ngay để xem cùng gia phả. Email không hợp lệ hoặc thuộc tài khoản ngoài phạm vi phục hồi báo lỗi; tài khoản tạo dở của đúng gia đình có thể gửi lại để hoàn tất. |
| Admin bỏ trống mật khẩu khi thêm | Gửi lời mời email. Người nhận mở liên kết, nhập và xác nhận mật khẩu, rồi vào gia đình với quyền đã cấp. |
| Tạo tài khoản lỗi sau khi tạo Auth user hoặc gửi email lỗi | Form giữ thông tin để gửi lại. Lần sau hoàn tất tài khoản đã tạo, không báo kẹt email trùng, không reset mật khẩu/quyền hiện có. |
| Mật khẩu kích hoạt bị từ chối | Sửa mật khẩu và gửi lại được; không xác thực lại mã mời đã dùng. |
| Mở lời mời khi đang giữ tài khoản khác rồi bấm Về đăng nhập | Về đúng màn đăng nhập, không tự vào trang chủ tài khoản cũ, localStorage không giữ phiên cũ. |
| Admin đổi Member thành Admin | Tài khoản đó có quyền ghi ngay trên server; FE hiện tab/nút quản lý sau khi quay lại cửa sổ hoặc trong 30 giây. |
| Admin đổi tài khoản đó về Member | Các yêu cầu ghi mới bị chặn; FE bỏ quyền quản lý sau lần kiểm tra tiếp theo. |
| Admin khóa Member đang đăng nhập | Yêu cầu kế tiếp bị từ chối. FE về đăng nhập khi kiểm tra phiên; đăng nhập lại vẫn báo đã khóa. |
| Admin mở khóa Member | Member đăng nhập lại được và vẫn xem cùng gia phả. |
| Chỉ còn một Admin đang hoạt động | Không thể khóa/hạ quyền Admin đó. Giao diện khóa thao tác kèm lý do; gọi API trực tiếp cũng bị chặn. |
| Đăng xuất rồi tải lại | Không còn truy cập giao diện dữ liệu; token bị từ chối ở database và refresh token Supabase của phiên vừa thoát không dùng lại được. |
| Tab ẩn hoặc đóng hộp confirm/chọn file liên tiếp | Tab ẩn không polling; focus liên tiếp không tạo yêu cầu dồn dập. Khi hiện lại, kiểm tra quyền và làm mới ảnh khi cần. |
| Dịch vụ ký URL ảnh lỗi | Vẫn thấy danh sách/hồ sơ gia phả, ảnh lỗi dùng avatar mặc định; bucket vẫn private. |
| Member cố gửi yêu cầu ghi hoặc sửa role trong localStorage | API/RPC/RLS vẫn chặn; dữ liệu gốc và vai trò trong database không thay đổi. |

Lời mời email cần cấu hình gửi thư Supabase và cho phép URL `APP_URL` trong Auth → URL Configuration. Có thể nghiệm thu luồng tài khoản bằng mật khẩu khởi tạo mà không phụ thuộc hộp thư.

## Bằng chứng kiểm tra

- FE: `npm.cmd run check` — typecheck, lint, kiểm tra dữ liệu/API (bao gồm không ghi đè phiên cũ khi lời mời lỗi) và build.
- BE: `npm.cmd run test` (26 unit test), `npm.cmd run test:e2e` (10 kiểm tra HTTP), `npm.cmd run build`, `npm.cmd run lint`. Lint hiện có hai cảnh báo tham số chưa dùng ở scaffold `members.service.ts` có từ trước.
- SQL: từ `server`, chạy `npm.cmd ci` rồi `npm.cmd run test:db`, `npm.cmd run test:db:memorials`, `npm.cmd run test:db:upgrade`. PGlite là devDependency đã khóa phiên bản; không phụ thuộc thư mục tạm. Kiểm tra cài mới, chữ ký S2-03 và nâng cấp từ migration đã triển khai. Bao gồm quyền đọc/ghi, Admin cuối cùng, giả mạo metadata, Storage, gán quyền lặp không đổi role/lock, caller 19/23 trường và giữ cấu hình S2-03. Có kiểm tra kế hoạch truy vấn cho thấy điều kiện owner có thể dùng index và helper cố định thành initPlan; chưa benchmark tải production.
- Trình duyệt Edge với API giả lập: đã kiểm tra tab theo quyền, mặc định Member khi thêm, tạo tài khoản, đổi vai trò, khóa/mở khóa, bảo vệ Admin duy nhất, ẩn nút ghi ở Member, đăng xuất và bố cục quản trị ở 1440px/390px.
- Supabase thật sau khi áp dụng migration: Member đã được tạo và gán vào gia phả Admin được chỉ định, đọc được 12 thành viên/4 hồ sơ, bị từ chối xem danh sách quản trị/tự ghi quyền/ẩn hồ sơ; phiên bị thu hồi sau đăng xuất. Backend thật cũng đã xác nhận đăng nhập, đọc 12 thành viên, chặn ghi/quản trị, chặn khách và thu hồi phiên.
- Trình duyệt nối backend và Supabase thật: đăng nhập Member, mở danh sách thành viên hiện có, không hiện điều khiển ghi/quản trị, đăng xuất thành công.
- Kiểm tra review trên Edge: thử lại mật khẩu, StrictMode không dùng mã mời hai lần, hủy lời mời không phục hồi tài khoản cũ, sửa localStorage không hiện tab Admin, tab ẩn không polling, trang chủ không tải lại gia phả mỗi chu kỳ, trang Gia đình gia hạn ảnh và cập nhật role đang đăng nhập.
- Supabase thật sau migration 003: Member vẫn đọc được 12 thành viên, không ghi được hồ sơ; sau logout, database từ chối token và Supabase từ chối refresh token.

Chưa kiểm tra gửi/nhận email mời thật hoặc URL ảnh thờ thật vì bốn hồ sơ hiện tại không dùng ảnh trong bucket `portraits`. Storage policies được kiểm tra trong PostgreSQL; lỗi batch, ảnh mất và lỗi mạng có unit test. URL ảnh đã cấp có thể tiếp tục xem đến khi hết hạn 5 phút sau khi quyền bị thu hồi. Tài khoản tạo dở từ phiên bản cũ, chưa có marker của backend, không tự được nhận lại để tránh gán/xóa nhầm user có sẵn; Admin xử lý riêng bằng SQL đã hướng dẫn.
