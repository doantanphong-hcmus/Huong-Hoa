# S2-02 — Đăng nhập và phân quyền gia đình

## Hành vi đã cài đặt

- Mỗi tài khoản có một quyền Admin/Member trong một gia phả. Member dùng chung dữ liệu của Admin qua `family_owner_id`; không sao chép hay tạo lại thành viên gia phả.
- Admin có tab **Quản trị tài khoản**: thêm tài khoản, đổi vai trò, khóa/mở khóa. Có thể đặt mật khẩu khởi tạo hoặc để trống để gửi lời mời email.
- Member chỉ xem hồ sơ đang hiển thị. Các nút thêm/sửa/ẩn, xem hồ sơ đã ẩn và tab quản trị không hiện cho Member. API, SQL RPC và RLS đều kiểm tra quyền độc lập với giao diện.
- Vai trò lấy từ database, không tin `user_metadata` hay dữ liệu FE. Tài khoản mới đăng ký trực tiếp qua Supabase không tự có quyền gia đình; endpoint đăng ký công khai của ứng dụng bị chặn.
- Gia đình phải còn ít nhất một Admin không bị khóa. Kiểm tra này áp dụng cả khi Admin tự khóa/hạ quyền và khi gửi yêu cầu trực tiếp; thao tác đổi quyền được tuần tự hóa theo gia đình trong database.
- Khóa/hạ quyền có hiệu lực ở yêu cầu dữ liệu tiếp theo, không đợi JWT hết hạn. FE kiểm tra lại khi quay về cửa sổ và mỗi 30 giây. Đăng xuất thu hồi phiên hiện tại ở lớp dữ liệu ứng dụng, kể cả khi giữ lại token cũ; các phiên đăng nhập khác vẫn hoạt động.
- Ảnh thờ trong bucket `portraits` chuyển sang private, được cấp URL xem trong 5 phút cho người có quyền. Upload trả bản xem trước; database lưu đường dẫn ổn định. Ảnh ở website bên ngoài vẫn theo quyền của website đó.
- Việc tải gia phả không tự chạy seed nữa. S2-02 không sửa tìm kiếm, bộ lọc hoặc quan hệ trên cây gia phả.

## Áp dụng cho database hiện có

1. Cấu hình backend theo [supabase.md](supabase.md), bao gồm `SUPABASE_SECRET_KEY` hoặc `SUPABASE_SERVICE_ROLE_KEY`. Khóa này không đưa xuống FE.
2. Chạy **một lần**, theo thứ tự, `supabase/migrations/202612080001_s2_02_family_permissions.sql` và `202612080002_s2_02_portrait_scope.sql` bằng SQL Editor. Migration giữ dữ liệu hiện có, cấp Admin cho từng chủ gia phả đã có dữ liệu, thay policy truy cập và bảo vệ các hàm ghi đang triển khai. Hỗ trợ chữ ký lưu hồ sơ trước và sau S2-03; không cần chạy lại S2-03. Migration thứ hai bảo đảm việc chép URL ảnh của gia đình khác vào hồ sơ không cấp quyền đọc ảnh đó.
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

Nhánh S2-02 xuất phát từ Develop, không tự mang phần giao diện/thuật toán S2-03 của nhánh khác vào. Khi hợp nhất S2-03, giữ thứ tự migration và giữ kiểm tra quyền S2-02 trong các hàm SQL.

## Kiểm tra trên giao diện

Mở Admin ở cửa sổ thường và Member ở cửa sổ ẩn danh để giữ hai phiên độc lập. Dùng tài khoản Member đã cấp cùng gia phả; không cần tạo hồ sơ gia phả mới.

| Thao tác | Kết quả mong đợi |
| --- | --- |
| Đăng nhập Admin | Có tab Quản trị tài khoản và các nút thêm/sửa/ẩn trong Gia đình. |
| Mở Quản trị tài khoản | Thấy email, họ tên, vai trò và trạng thái của các tài khoản cùng gia phả. |
| Đăng nhập Member, mở Gia đình → Thành viên/Bài vị số | Xem cùng hồ sơ đang hiển thị của Admin; không có nút thêm/sửa/ẩn hay tab quản trị. Hồ sơ Admin đã ẩn không được trả về cho Member. |
| Admin thêm tài khoản với mật khẩu khởi tạo ít nhất 8 ký tự | Tài khoản xuất hiện trong danh sách, mặc định Member và đăng nhập được ngay để xem cùng gia phả. Email trùng/không hợp lệ báo lỗi. |
| Admin bỏ trống mật khẩu khi thêm | Gửi lời mời email. Người nhận mở liên kết, nhập và xác nhận mật khẩu, rồi vào gia đình với quyền đã cấp. |
| Admin đổi Member thành Admin | Tài khoản đó có quyền ghi ngay trên server; FE hiện tab/nút quản lý sau khi quay lại cửa sổ hoặc trong 30 giây. |
| Admin đổi tài khoản đó về Member | Các yêu cầu ghi mới bị chặn; FE bỏ quyền quản lý sau lần kiểm tra tiếp theo. |
| Admin khóa Member đang đăng nhập | Yêu cầu kế tiếp bị từ chối. FE về đăng nhập khi kiểm tra phiên; đăng nhập lại vẫn báo đã khóa. |
| Admin mở khóa Member | Member đăng nhập lại được và vẫn xem cùng gia phả. |
| Chỉ còn một Admin đang hoạt động | Không thể khóa/hạ quyền Admin đó. Giao diện khóa thao tác kèm lý do; gọi API trực tiếp cũng bị chặn. |
| Đăng xuất rồi tải lại | Không còn truy cập giao diện dữ liệu; token của phiên vừa đăng xuất cũng bị từ chối ở database. |
| Member cố gửi yêu cầu ghi hoặc sửa role trong localStorage | API/RPC/RLS vẫn chặn; dữ liệu gốc và vai trò trong database không thay đổi. |

Lời mời email cần cấu hình gửi thư Supabase và cho phép URL `APP_URL` trong Auth → URL Configuration. Có thể nghiệm thu luồng tài khoản bằng mật khẩu khởi tạo mà không phụ thuộc hộp thư.

## Bằng chứng kiểm tra

- FE: `npm.cmd run check` — typecheck, lint, ba kiểm tra dữ liệu và build.
- BE: `npm.cmd run test`, `npm.cmd run test:e2e`, `npm.cmd run build`, `npm.cmd run lint`. Lint hiện có hai cảnh báo tham số chưa dùng ở scaffold `members.service.ts` có từ trước.
- SQL: từ gốc repo, cài công cụ kiểm tra tạm `npm.cmd install --prefix .tmp/db --no-save @electric-sql/pglite`, rồi `node server/test/permissions-db.mjs`. Kiểm tra thực thi PostgreSQL cho quyền đọc/ghi, gia đình khác, hồ sơ ẩn, thay đổi vai trò, khóa/mở khóa, Admin cuối cùng, giả mạo metadata, thu hồi phiên và Storage policies. Có thể truyền đường dẫn migration S2-03 làm đối số thứ hai để kiểm tra tương thích.
- Trình duyệt Edge với API giả lập: đã kiểm tra tab theo quyền, mặc định Member khi thêm, tạo tài khoản, đổi vai trò, khóa/mở khóa, bảo vệ Admin duy nhất, ẩn nút ghi ở Member, đăng xuất và bố cục quản trị ở 1440px/390px.
- Supabase thật sau khi áp dụng migration: Member đã được tạo và gán vào gia phả Admin được chỉ định, đọc được 12 thành viên/4 hồ sơ, bị từ chối xem danh sách quản trị/tự ghi quyền/ẩn hồ sơ; phiên bị thu hồi sau đăng xuất. Backend thật cũng đã xác nhận đăng nhập, đọc 12 thành viên, chặn ghi/quản trị, chặn khách và thu hồi phiên.
- Trình duyệt nối backend và Supabase thật: đăng nhập Member, mở danh sách thành viên hiện có, không hiện điều khiển ghi/quản trị, đăng xuất thành công.

Chưa kiểm tra gửi/nhận email mời thật hoặc URL ảnh thờ thật vì bốn hồ sơ hiện tại không dùng ảnh trong bucket `portraits`. Storage policies được kiểm tra trong PostgreSQL, luồng upload/xem trước/lưu đường dẫn có unit test. URL ảnh đã cấp có thể tiếp tục xem đến khi hết hạn 5 phút sau khi quyền bị thu hồi. Nếu Auth đã tạo tài khoản nhưng bước gán quyền thất bại, tài khoản đó chưa có quyền vào gia đình; cần gán lại sau khi sửa lỗi database.
