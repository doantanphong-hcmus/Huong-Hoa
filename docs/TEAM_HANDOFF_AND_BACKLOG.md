# Hương Hỏa v2 — Đặc tả Bàn giao, Backlog & Hướng dẫn Chạy Nhóm

> Tài liệu tóm tắt toàn bộ thay đổi đã triển khai (Phase 1 → Phase 3), danh sách **Backlog các tính năng còn lại** để phân công cho nhóm, dữ liệu mẫu 4 đời đã seed sẵn, và hướng dẫn chạy/cập nhật DB local mới nhất.

---

## 1. Những thay đổi & Tính năng đã hoàn thành (Phase 1 → 3)

### Kiến trúc & Cơ sở dữ liệu v2 (Local Preview độc lập với Supabase)
- Toàn bộ schema v2 nằm tại `supabase/migrations_v2/` (9 file migration chuẩn hóa + ràng buộc `QD-01` → `QD-08`, RLS, triggers, RPCs, khóa chống trùng thông báo `v2-08`, sổ thu chi `v2-09`) và dữ liệu mẫu tại `supabase/seeds_v2/` (3 file seed).
- Chạy độc lập bằng **PGlite local** (`server/.local-db/huong-hoa-v2`) — **chưa chạm vào Supabase cloud** để nhóm kiểm duyệt ổn định trước khi migrate lên cloud.
- Frontend đã tích hợp **Tailwind CSS v4** kết hợp hệ thống stylesheet gốc của Hương Hỏa (`#f7f0df`, `#344527`, `#c9a66d`, `Lora` + `Be Vietnam Pro`).

### Phase 1 — Xác thực, Tài khoản & Không gian Gia phả
- **Đăng ký / Đăng nhập / Quên mật khẩu qua OTP Email:**
  - Chặn brute-force (sai 5 lần khóa tạm 60s), trả lỗi tiếng Việt rõ ràng và tự focus vào ô lỗi.
  - Hỗ trợ gửi mail qua **Gmail SMTP (`nodemailer` + App Password)** (ưu tiên) hoặc Resend, tự động fallback in mã OTP ra terminal server nếu chưa cấu hình SMTP.
  - Hỗ trợ **đổi mật khẩu** ngay trong modal hồ sơ (yêu cầu nhập mật khẩu hiện tại) và **chỉnh sửa thông tin cá nhân + upload avatar + chuẩn hóa SĐT Việt Nam 10 số**.
- **Đa gia phả & Mời thành viên:**
  - 1 tài khoản có thể tham gia nhiều gia phả (`family_memberships`), chọn gia phả tại `/families`.
  - Mời bằng **Mã mời (`HH-XXXXXX`)** hoặc **Link mời qua Email (`/invite?code=...`)**.
  - Chỉnh sửa thông tin gia phả & upload ảnh đại diện gia phả.

### Phase 2 — Gói cước & Thanh toán (Payment-First)
- Tạo gia phả mới đi qua luồng chọn gói & thanh toán Sandbox (`/checkout`), hỗ trợ chia sẻ link thanh toán hộ (`/pay/:token`).
- Quản lý gói cước (`FREE`, `FAMILY_PRO`, `CLAN_PRO`, `CLAN_LIFETIME`), nâng cấp tính bù trừ (proration), mua thêm add-on tài khoản/lưu trữ, lịch sử đơn hàng.

### Phase 3 — Điều phối Lễ giỗ 2 tầng, Mâm cỗ, RSVP & Ký ức
- **Trang Chuẩn bị lễ 2 tầng** (URL rõ ràng `/dashboard/:slug/preparation/:eventId`, giữ nguyên trang khi F5/reload):
  - **Tầng 1 (Sổ lễ giỗ theo năm):** Tab `Đang lo`, `Gợi ý năm YYYY` (tự tính từ lịch âm gia phả), `Đã hoàn tất`. Hỗ trợ tạo **Giỗ riêng**, **Giỗ ghép (Hiệp kỵ)**, **Lễ chung dòng họ**, và **Sao chép từ dịp giỗ trước**. Chặn trùng giỗ cùng năm âm lịch (`QD-07`).
  - **Tầng 2 (Chi tiết 1 dịp giỗ — 4 tab):**
    1. **Việc cần lo:** 3 trạng thái (`Chưa làm`, `Đang làm`, `Đã xong`), kiểm tra hạn làm `≤ ngày Chính giỗ` (`QD-08`), **nhiều người cùng phụ trách 1 việc** (`memorial_task_assignees`), nút **Phụ một tay** / **Rút** cho mọi thành viên.
    2. **Mời bà con (RSVP):** 4 trạng thái (`Có về`, `Chưa chắc`, `Không về`, `Chưa trả lời`), nút **Báo hộ nhà mình**, **Link mời Zalo công khai (`/rsvp/:token`)** không cần đăng nhập kèm **Lời nhắn thắp hương từ xa** (≤ 500 ký tự).
    3. **Mâm cỗ:** Tách **Mâm cúng bàn thờ** & **Mâm tiệc đãi khách**, tự gợi ý số mâm theo số khách xác nhận ($\lceil \text{khách} / 10 \rceil$), nút **Lấy món cụ thích** từ hồ sơ gia phả, cho phép **Thêm / Sửa / Xóa** và chống trùng món trong cùng mâm.
    4. **Ký ức dịp giỗ:** Xem và đăng nhật ký + ảnh/video gắn trực tiếp với `event_id` (lưới 2 cột, responsive 1 cột).
- **Trang Ký ức chung (`/memories`):** Chỉ hiển thị ký ức gia đình chung (`event_id IS NULL`) dạng lưới 2 cột (responsive 1 cột), hỗ trợ upload ảnh/video và lượt *Trân trọng*.
- **Trang Gia đình (`/family`):** Tự động tính `Đời thứ` từ Cha/Mẹ (`đời cha/mẹ + 1`) hoặc Vợ/Chồng để tránh nhập lệch.
- **Trang Lịch giỗ (`/calendar`):** Lịch tháng trực quan + chi tiết ngày chọn + xuất lịch `.ics` (RFC 5545) + bản in A4 (đã bỏ bảng tra cứu cả năm thừa ở dưới).

---

## 2. Backlog các tính năng CHƯA LÀM (Phân công cho nhóm)

> **Lưu ý:** Toàn bộ các bảng DB cho Phase 4 & 5 **đã được tạo sẵn** trong `supabase/migrations_v2/202612200006_v2_finance_journals_memories_audit.sql` và `202612200004_...sql` — nhóm chỉ cần viết API (NestJS) + giao diện (React) mà không cần sửa schema!

### Phase 4 — Tài chính, Văn khấn, Kinh nghiệm & Nhắc lịch (Ưu tiên cao)

| Mã | Tính năng | Mô tả nghiệp vụ cần làm | Bảng DB đã có sẵn | Ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **P4-01** | **Sổ Thu Chi & Hùn Giỗ** *(Đã hoàn thành — `S4-01`, PR #19)* | Tab *Thu chi* trong chi tiết dịp giỗ: ghi nhận tiền con cháu đóng góp (hùn giỗ)/hiện vật, khoản chi, tự tính tổng thu / tổng chi / dư thiếu bằng `BigInt`, hủy mềm kèm `audit_logs`, khóa lạc quan `version`, ảnh chứng từ riêng, phân quyền `treasurer` / `admin` / `owner`. | `memorial_finances`, `finance_receipts` (`202612240001_s4_01_finance_ledger.sql`) | Xong |
| **P4-02** | **Kho Văn khấn tự điền thông tin** | Xem & in bài văn khấn theo loại lễ (`Tiểu tường`, `Đại tường`, `Cát kỵ`, `Hiệp kỵ`, `Tiên thường`, `Thanh minh`), tự động thay thế `{{family_name}}`, `{{ancestors_list}}`, `{{lunar_date_text}}`, cho phép gia đình lưu bài khấn riêng. | `ritual_prayer_templates` *(đã seed 2 mẫu chuẩn)* | Cao |
| **P4-03** | **Đúc kết kinh nghiệm sau giỗ** | Ghi chép rút kinh nghiệm sau khi hoàn tất dịp giỗ (mâm cỗ thừa/thiếu, món ngon, lưu ý năm sau) để năm tới mở ra xem lại. | `memorial_journals` | Trung bình |
| **P4-04** | **Nhắc lịch giỗ tự động qua Email** *(Đã hoàn thành — `S4-05`, PR #17)* | Scheduler quét & gửi email nhắc trước 7 ngày / 3 ngày / 1 ngày cho các thành viên gia phả dùng `V2MailService` (Gmail SMTP / Resend / console fallback), chống gửi trùng bằng `dedup_key` & hiển thị trên chuông `AppHeader`. | `notifications` (`202612230001_v2_notification_dedup.sql`) | Xong |

### Phase 5 — Kiểm toán, Tiện ích & Triển khai Production

| Mã | Tính năng | Mô tả nghiệp vụ cần làm | Bảng DB đã có sẵn | Ưu tiên |
| :--- | :--- | :--- | :--- | :--- |
| **P5-01** | **Nhật ký kiểm toán (Audit Logs)** | Ghi và hiển thị lịch sử thay đổi quan trọng (sửa gia phả, đổi vai trò, xóa sự kiện, thu chi) cho gói `CLAN_PRO`. | `audit_logs` | Trung bình |
| **P5-02** | **Open Graph preview cho Link Zalo** | Trả về HTML có thẻ `<meta property="og:title/description/image">` cho route `/rsvp/:token` khi deploy domain thật để dán vào Zalo hiện thiệp có hình. | `memorial_invite_links` | Trung bình |
| **P5-03** | **Xuất PDF Sổ Giỗ / Bảng phân công** | Nút in/xuất PDF gọn cho 1 dịp giỗ (gồm thực đơn, danh sách việc & danh sách hộ về dự). | — | Thấp |
| **P5-04** | **Deploy DB v2 lên Supabase Cloud** | Khi cả nhóm chốt xong tính năng, chạy bộ `supabase/migrations_v2/` lên Supabase project chính thức và chuyển storage ảnh sang Supabase Storage bucket. | `supabase/migrations_v2/*` | Khi release |

---

## 3. Dữ liệu mẫu đã Seed sẵn (Gia đình 4 đời)

File seed: `supabase/seeds_v2/01_catalog_and_templates.sql` và `supabase/seeds_v2/02_demo_5gen_family.sql`.

### 3.1. Tài khoản demo (Mật khẩu chung: `HuongHoa@2026`)

| Email | Họ tên | Vai trò trong gia phả | Đời |
| :--- | :--- | :--- | :--- |
| `truongho@huonghoa.local` | Đoàn Tấn Phong | **Trưởng tộc (`owner`)** — toàn quyền | Đời 4 |
| `phoban@huonghoa.local` | Đoàn Tấn Hùng | **Phó ban (`admin`)** — quản trị gia phả & lễ giỗ | Đời 3 |
| `thuquy@huonghoa.local` | Đoàn Thị Thanh | **Thủ quỹ (`treasurer`)** — dùng cho P4-01 | Đời 3 |
| `bientap@huonghoa.local` | Đoàn Ngọc Lan | **Biên tập (`editor`)** — sửa gia phả & sự kiện | Đời 4 |
| `conchau@huonghoa.local` | Đoàn Minh Trí | **Thành viên (`member`)** — xem, tự nhận việc, đăng ký ức | Đời 4 |

### 3.2. Gia phả & Dữ liệu mẫu trong `Chi 2 Họ Đoàn · Bến Tre` (Gói `FAMILY_PRO`)
- **Cây gia phả 4 đời — 14 thành viên:**
  - **Đời 1 (2 cụ đã mất):** Ông Cố Đoàn Văn An (giỗ 30/6 ÂL), Bà Cố Nguyễn Thị Sen (giỗ 26/9 ÂL).
  - **Đời 2 (4 người — 3 đã mất, 1 còn sống):** Ông Nội Đoàn Văn Hải (giỗ 10/11 ÂL), Bà Nội Lê Thị Mai, Ông Chú Đoàn Văn Bình (giỗ 15/3 ÂL), Bà Thím Trần Thị Hoa (giỗ 8/7 ÂL).
  - **Đời 3 (4 người):** Bác Hai Đoàn Tấn Hùng, Bác Gái Phạm Thị Hương, Cô Ba Đoàn Thị Thanh, Chú Tư Đoàn Quốc Dũng.
  - **Đời 4 (4 người):** Đoàn Tấn Phong, Đoàn Minh Trí, Đoàn Ngọc Lan, Đoàn Quốc Bảo.
- **9 món cụ thích** (`member_favorite_foods`) gắn đủ cho cả 5 cụ đã mất.
- **2 dịp giỗ thực tế năm 2026** (vẫn còn **3 cụ gợi ý** ở tab *Gợi ý năm 2026* để nhóm test tạo mới & Giỗ ghép):
  1. **Giỗ Ông Chú Đoàn Văn Bình** (`completed` — 01/05/2026): 4 món cỗ, 2 việc đã xong (nhiều người làm), 3 hộ xác nhận (19 khách), 1 ký ức dịp giỗ.
  2. **Giỗ Bà Thím Trần Thị Hoa** (`preparing` — 20/08/2026): 4 món cỗ, 4 việc (đủ 3 trạng thái + 1 việc chưa giao để test *Phụ một tay*), 5 hộ RSVP (18 khách có về, 1 chưa chắc, 1 không về kèm lời nhắn thắp hương từ xa), 1 ký ức dịp giỗ.
- **2 bài Ký ức chung** + lượt *Trân trọng*.
- **Mã mời gia phả mẫu:** `HH-DOAN26` (dùng để test luồng *Nhập mã mời*).

---

## 4. Hướng dẫn cài đặt, lấy DB mới nhất & chạy chương trình

### Bước 1: Yêu cầu môi trường
- **Node.js ≥ 20 (khuyến nghị Node 24):**
  ```bash
  nvm use 24
  ```
- Pull code mới nhất trên nhánh `main` (v2 đã hợp nhất qua `S4-00` / PR #18):
  ```bash
  git fetch origin
  git checkout main
  git pull origin main
  ```

### Bước 2: Cài đặt thư viện
```bash
cd server && npm install
cd ../client && npm install
```

### Bước 3: Cấu hình `server/.env`
Tạo hoặc cập nhật file `server/.env` (không commit file này):
```env
APP_URL=http://localhost:5173

# Tùy chọn: Gửi OTP & Link mời thật qua Gmail SMTP (không bắt buộc — nếu bỏ trống sẽ in OTP ra terminal)
# Tạo App Password 16 ký tự tại: https://myaccount.google.com/apppasswords
SMTP_USER=email_cua_ban@gmail.com
SMTP_PASS=xxxx_xxxx_xxxx_xxxx
```

### Bước 4: Lấy DB mới nhất & nạp lại toàn bộ Seed dữ liệu
Mỗi khi pull code có thay đổi ở `supabase/migrations_v2/` hoặc `supabase/seeds_v2/`, chạy lệnh sau để **xóa Local DB cũ và tự động khởi tạo lại DB mới nhất**:
```bash
cd server
npm run db:v2:reset
```
*(Khi chạy `npm run start:dev`, server sẽ tự động chạy lại toàn bộ `migrations_v2` + `seeds_v2` vào `server/.local-db/huong-hoa-v2` trong ~1 giây).*

### Bước 5: Chạy Server & Client
Mở 2 terminal:
```bash
# Terminal 1 — Backend (http://localhost:3000)
cd server
npm run start:dev

# Terminal 2 — Frontend (http://localhost:5173)
cd client
npm run dev
```
Mở trình duyệt tại `http://localhost:5173` và đăng nhập bằng `truongho@huonghoa.local` / `HuongHoa@2026`.

### Bước 6: Xem dữ liệu DB bằng DataGrip / DBeaver (Tùy chọn)
Nếu muốn xem trực quan các bảng SQL bằng DataGrip trên Docker Postgres local:
```bash
docker compose -f docker-compose.local-db.yml up -d
```
Sau đó kết nối DataGrip tới `localhost:5432`, user `postgres`, pass `postgres`, db `huong_hoa_v2` (Docker tự nạp sẵn toàn bộ `migrations_v2` và `seeds_v2`).

### Bước 7: Các lệnh kiểm thử (Bắt buộc pass trước khi tạo PR)
```bash
# Kiểm thử toàn bộ Backend (lint + build + unit + E2E + kiểm tra migrations & seeds v2)
cd server
npm run lint && npm run build && npm test && npm run test:e2e && npm run test:migrations:v2

# Kiểm thử toàn bộ Frontend (typecheck + eslint + verify scripts + production build)
cd client
npm run check
```
