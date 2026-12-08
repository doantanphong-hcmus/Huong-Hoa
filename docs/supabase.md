# Kết nối Supabase

Frontend gọi NestJS; backend kết nối Supabase cho đăng nhập và dữ liệu gia phả.

1. Tạo `server/.env` từ `server/.env.example`, điền `SUPABASE_URL` và `SUPABASE_PUBLISHABLE_KEY` của project.
2. Có thể dùng `.env` ở thư mục gốc thay thế. Backend ưu tiên `server/.env`, sau đó đọc `.env` ở gốc cho các biến còn thiếu. Biến môi trường của tiến trình có ưu tiên cao nhất.
3. Để tương thích cấu hình đã chia sẻ trong team, backend cũng nhận `VITE_SUPABASE_URL` và `VITE_SUPABASE_PUBLISHABLE_KEY`. Frontend hiện không cần hai biến này vì gọi qua backend.
4. Khởi động lại backend sau khi sửa `.env`:

   ```powershell
   npm.cmd --prefix server run start:dev
   ```

5. Chạy frontend trong terminal khác:

   ```powershell
   npm.cmd --prefix client run dev
   ```

Khi chạy Vite dev, `/api` tự proxy sang backend ở cổng 3000. Chỉ đặt `VITE_API_URL` trong `client/.env` nếu cần gọi một địa chỉ backend khác. Không đặt service role key hoặc secret trong biến frontend `VITE_*` vì chúng có thể xuất hiện trong bản build.

Các tệp `.env` đã được bỏ qua trong Git; không commit khóa cấu hình.

## Cập nhật dữ liệu cho S2-03

Sau ba migration có sẵn, chạy toàn bộ `supabase/migrations/202612070001_s2_03_memorial_calendar.sql` trong SQL Editor của đúng project Supabase. Tệp bổ sung cấu hình lịch giỗ vào hồ sơ và cập nhật hàm lưu; không cần reset database hoặc tạo lại gia phả.

Nếu S2-03 đã được cài, chỉ bổ sung `supabase/migrations/202612080004_s2_03_review_validation.sql` để áp dụng các sửa lỗi review, không chạy lại seed. Khi ghép S2-02, giữ thứ tự: schema S2-03 `202612070001` → các migration S2-02 `202612080001`/`002`/`003` → bản hiệu chỉnh S2-03 `202612080004`. Hàm lưu ở bản hiệu chỉnh dùng kiểm tra quyền và owner gia đình của S2-02 khi helper đó có sẵn; khi chưa cài S2-02, nó giữ mô hình owner hiện tại.

Ứng dụng vẫn đọc được hồ sơ cũ nếu chưa cập nhật, nhưng lưu cấu hình S2-03 cần migration này. Lịch và công việc mẫu trong `client/src/data/calendar.ts` từng là dữ liệu frontend, không phải các bảng lịch đã lưu trên Supabase; lịch hiện được tính từ ngày giỗ trong hồ sơ thật.

Để nghiệm thu bằng gia phả đã có, chạy `supabase/seeds/s2_03_complete_existing.sql` một lần rồi F5. Tệp chỉ bổ sung trường còn trống trên người quá cố hiện tại; không tạo thành viên hay tài khoản khác. Nếu có nhiều gia phả, điền email tài khoản hiện tại vào `target_email` trong tệp để chọn đúng dữ liệu.

Các ca nghiệm thu phần review, kiểm thử npm/CI và nội dung mô tả PR nằm trong [s2-03-review-checks.md](s2-03-review-checks.md) và [s2-03-pr-description.md](s2-03-pr-description.md).
