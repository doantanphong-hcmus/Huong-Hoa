# Kết nối Supabase

Ứng dụng gọi NestJS backend; backend xác thực Supabase và truy vấn dữ liệu bằng JWT của người đăng nhập. FE không nhận khóa quản trị.

1. Tạo `server/.env` từ `server/.env.example`, hoặc cấu hình `.env` ở gốc. Backend ưu tiên biến môi trường của tiến trình, sau đó `server/.env`, rồi `.env` gốc:

   ```dotenv
   SUPABASE_URL=https://YOUR_PROJECT.supabase.co
   SUPABASE_PUBLISHABLE_KEY=YOUR_PUBLISHABLE_KEY
   SUPABASE_SECRET_KEY=YOUR_BACKEND_SECRET_KEY
   CLIENT_ORIGIN=http://localhost:5173
   APP_URL=http://localhost:5173
   ```

   Backend cũng nhận tên cũ `SUPABASE_SERVICE_ROLE_KEY` thay cho secret key; URL và publishable key có thể dùng các tên `VITE_SUPABASE_*` sẵn có ở `.env` gốc. Secret key chỉ dùng ở backend để tạo tài khoản/gửi lời mời. Không đặt tên bắt đầu bằng `VITE_` cho khóa này.

2. FE dùng proxy `/api` tới `localhost:3000` khi chạy Vite. Nếu cần backend khác, đặt `VITE_API_URL` trong `client/.env` theo `client/.env.example`.
3. Với database mới, chạy migration trong `supabase/migrations` theo thứ tự tên file. Khi ghép S2-03, `202612070001` phải chạy trước các migration S2-02. Database chưa cài S2-02 003 thì bổ sung `202612080003_s2_02_review_hardening.sql`; không chạy lại setup/seed hoặc migration cũ vì có thể thay thế các hàm kiểm tra quyền mới.
4. Chạy hai terminal:

   ```powershell
   cd server
   npm.cmd install
   npm.cmd run start:dev
   ```

   ```powershell
   cd client
   npm.cmd install
   npm.cmd run dev
   ```

Dừng và chạy lại backend sau khi đổi `.env`; chạy lại Vite nếu đổi cấu hình FE. `.env` được Git bỏ qua và không được commit.

Thiết lập quyền, tài khoản Member cùng gia phả và các bước kiểm tra nằm trong [nghiệm thu S2-02](s2-02-acceptance.md). Không chạy lại seed gia phả để tạo tài khoản đăng nhập.

## Cập nhật dữ liệu cho S2-03

Sau ba migration có sẵn, chạy toàn bộ `supabase/migrations/202612070001_s2_03_memorial_calendar.sql` trong SQL Editor của đúng project Supabase. Tệp bổ sung cấu hình lịch giỗ vào hồ sơ và cập nhật hàm lưu; không cần reset database hoặc tạo lại gia phả.

Nếu S2-03 đã được cài, chỉ bổ sung `supabase/migrations/202612080004_s2_03_review_validation.sql` để áp dụng các sửa lỗi review, không chạy lại seed. Khi ghép S2-02, giữ thứ tự: schema S2-03 `202612070001` → các migration S2-02 `202612080001`/`002`/`003` → bản hiệu chỉnh S2-03 `202612080004`. Hàm lưu ở bản hiệu chỉnh dùng kiểm tra quyền và owner gia đình của S2-02 khi helper đó có sẵn; khi chưa cài S2-02, nó giữ mô hình owner hiện tại.

Ứng dụng vẫn đọc được hồ sơ cũ nếu chưa cập nhật, nhưng lưu cấu hình S2-03 cần migration này. Lịch và công việc mẫu trong `client/src/data/calendar.ts` từng là dữ liệu frontend, không phải các bảng lịch đã lưu trên Supabase; lịch hiện được tính từ ngày giỗ trong hồ sơ thật.

Để nghiệm thu bằng gia phả đã có, chạy `supabase/seeds/s2_03_complete_existing.sql` một lần rồi F5. Tệp chỉ bổ sung trường còn trống trên người quá cố hiện tại; không tạo thành viên hay tài khoản khác. Nếu có nhiều gia phả, điền email tài khoản hiện tại vào `target_email` trong tệp để chọn đúng dữ liệu.

Các ca nghiệm thu phần review, kiểm thử npm/CI và nội dung mô tả PR nằm trong [s2-03-review-checks.md](s2-03-review-checks.md) và [s2-03-pr-description.md](s2-03-pr-description.md).
