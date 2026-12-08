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
3. Với database mới, chạy migration trong `supabase/migrations` theo thứ tự tên file. Khi ghép S2-03, `202612070001` phải chạy trước các migration S2-02. Database đã cài S2-02 001/002 chỉ cần bổ sung `202612080003_s2_02_review_hardening.sql`; không chạy lại setup/seed hoặc migration cũ vì có thể thay thế các hàm kiểm tra quyền mới.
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
