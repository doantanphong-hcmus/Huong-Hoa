> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Bản chụp đánh giá Design System ngày 2026-12-09. Chuẩn hóa tokens được xử lý tại `S3-09`.

# Đánh giá hệ thống thiết kế (Design System Review)

## 1. Những gì đang hoạt động tốt

Bảng màu chủ đạo trong `client/src/styles/base.css` (`--green: #344b24`, `--cream: #fbf5e7`, `--gold: #a8894e`) tạo được bản sắc thị giác rõ ràng, phù hợp với chủ đề gia phả và văn hóa truyền thống. Sự kết hợp giữa phông chữ có chân `Lora` cho tiêu đề và phông chữ không chân `Be Vietnam Pro` cho nội dung/biểu mẫu giúp phân tách tốt vai trò thông tin và hiển thị đầy đủ dấu tiếng Việt nhờ nguồn font self-hosted.

Kiến trúc CSS thuần không phụ thuộc framework ngoài giúp gói CSS biên dịch rất nhẹ (`54.41 kB`, gzip `12.12 kB`), dễ kiểm soát thứ tự nạp qua `client/src/styles/index.css`.

## 2. Những điểm thiếu nhất quán

### Mã màu viết cứng phân mảnh theo từng trang

File `base.css` mới chỉ định nghĩa 3 biến CSS. Các stylesheet còn lại không dùng biến này mà tự viết mã hex riêng cho cùng một vai trò, tạo ra nhiều sắc độ lệch nhẹ:
- Màu nền trang: `#fbf5e7` (`base.css`), `#f7f0df` (`home.css`, `accounts.css`), `#f8f4e9` (`auth.css`), `#f7f1e5` (`family.css`), `#efe4c9` / `#f7efdc` / `#f5ecd8` (`calendar.css`), `#fbf8f1` (`preparation.css`).
- Màu xanh chủ đạo: `#344b24` (`--green`), `#324823` (`home.css`), `#3d5529` (`home.css`, `accounts.css`), `#3b512a` (`family.css`, `calendar.css`), `#3b5427` (`family.css`), `#344527` (`auth.css`, `preparation.css`).
- Màu vàng viền: `#a8894e`, `#bca979`, `#a8905b`, `#b89c62`, `#aca083`, `#c8b994`, `#d1c1a2`, `#c7ae7f`, `#c9a66d`.
- Màu đỏ báo lỗi: `#8c2d19` (`home.css`, `auth.css`), `#9d2920` (`accounts.css`), `#8e231b` (`family.css`), `#a53a27` (`family.css`).

### Thiếu file font cho `Lora` 600 trong khi tắt `font-synthesis`

Trong `base.css:53`, `:root` đặt `font-synthesis: none` để cấm trình duyệt tự giả lập nét đậm, nhưng `@font-face` cho `Lora` chỉ nạp 3 biến thể (`400 italic`, `500`, `500 italic`). Khi các file `home.css`, `family.css`, `calendar.css` và `preparation.css` gọi `font-weight: 600` cho `Lora`, trình duyệt không có file 600 để dùng và bị hạ về nét 500. Ngoài ra, một số chỗ vẫn khai báo lẫn `Georgia, serif` và `Arial, sans-serif` (`auth.css:39`, `family.css:56`, `calendar.css:14`, `preparation.css:38`).

### Trùng lặp CSS thanh điều hướng

File `preparation.css:4-15` vẫn giữ các lớp `.prep-header`, `.prep-nav` và `.prep-profile` dù `PreparationPage.tsx:120` đã chuyển sang dùng component dùng chung `<AppHeader />` với các lớp `.home-header` và `.home-nav`.

### Thiếu class cho Digital Tablet và trình chỉnh sửa trong `family.css`

Hơn 18 lớp của `DigitalTabletPanel.tsx` (`.family-tablet__layout`, `.family-tablet-card*`, v.v.) và hơn 10 lớp mới trong `FamilyPage.tsx` (`.family-editor__full`, `.family-editor__portrait-row`, `.family-editor__upload-btn`, `.family-editor__map-row`, `.family-editor__mini-btn`, `.family-badge-hidden`, `.is-portrait`) chưa có quy tắc CSS trong `family.css`, ngoại trừ một dòng `.family-tablet-card__map-preview iframe` ở `family.css:98`.

### Rò rỉ CSS toàn cục giữa các màn hình

Các quy tắc `html { scroll-snap-type: y mandatory; scroll-padding-top: 92px; }` (`base.css:60`) và `main { padding-top: 92px; }` (`landing.css:35`) áp dụng lên thẻ gốc nên ảnh hưởng sang `AccountsPage`, `ActivateAccountPage` và trạng thái chờ `checkingSession`. Tương tự, `accounts.css` được import trực tiếp trong `App.tsx:4` và chứa `.home-header--admin`, làm thay đổi lưới header của `HomePage` khi người dùng là Admin. Banner `calendarStatus` trong `App.tsx:154-160` dùng inline style với mã màu cứng tách rời hoàn toàn khỏi hệ thống stylesheet.

## 3. Các component cần chuẩn hóa

### Button

Hiện mỗi trang tự tạo kiểu nút riêng (`.button`, `.home-plan`, `.accounts-activation button`, `.family-editor__mini-btn`, nút modal ở `PreparationPage`) với kích thước, viền và trạng thái khác nhau. Trang `ActivateAccountPage` dùng chung một kiểu xanh đặc cho cả nút gửi chính lẫn nút quay lại. Cần tách rõ 3 biến thể: Primary (nền xanh chữ kem), Secondary (nền kem viền vàng/xanh) và Ghost/Danger, kèm quy tắc `:hover`, `:active`, `:disabled` và `:focus-visible` thống nhất.

### Input và Form

Ô nhập liệu hiện thiếu độ đồng bộ về viền focus (với `auth.css` dùng viền 1px mờ thay vì vòng 2px `#b58b45` như `base.css:64`), màu placeholder có độ tương phản thấp và thiếu kiểu dáng thống nhất cho thông báo lỗi nội tuyến, ghi chú hướng dẫn dưới ô nhập và nút ẩn/hiện mật khẩu.

### Modal và Dialog

Hai modal lớn ở `FamilyPage` và `PreparationPage` đang tự dựng riêng phần nền tối, khung hộp thoại và nút đóng. Cần gom thành một component `Modal` dùng chung hỗ trợ sẵn `position: fixed`, `role="dialog"`, `aria-modal="true"`, `aria-labelledby`, đóng bằng `Escape`, giữ focus bên trong và tùy chọn cảnh báo khi có thay đổi chưa lưu.

### Header và Navigation

Cần thống nhất một component `AppHeader` duy nhất hoạt động trên mọi độ rộng màn hình (có menu rút gọn cho tablet/di động), không bị ghi đè bởi `accounts.css` và tách biệt hoàn toàn với header của trang Landing công khai.

### Card, Badge và Toast

Các thẻ thông tin (thành viên, công việc, hộ gia đình, bài vị số), huy hiệu trạng thái (ẩn/hiện, vai trò, đã khóa) và thông báo nổi (`prep-toast`, `accounts-notice`, `calendarStatus`) cần dùng chung bộ khung viền, khoảng đệm và cơ chế tự đóng hoặc nút đóng có ARIA `role="status"` / `role="alert"`.

## 4. Đề xuất xây dựng Design System

### Mở rộng CSS Variables và Semantic Tokens trong `base.css`

Thay vì dùng mã màu thô, tổ chức `:root` thành hai tầng token:

Tầng 1 (Primitive tokens) lưu các giá trị gốc cho màu xanh, kem, vàng đồng, nâu chữ, đỏ lỗi, thang kích thước chữ (`--text-xs` đến `--text-2xl`), thang khoảng cách (`--space-1` đến `--space-8`), bo góc (`--radius-sm`, `--radius-md`, `--radius-lg`) và lớp phủ z-index.

Tầng 2 (Semantic tokens) ánh xạ theo mục đích sử dụng:
- Nền: `--bg-page`, `--bg-surface`, `--bg-surface-elevated`, `--bg-overlay`.
- Chữ: `--text-primary`, `--text-secondary`, `--text-muted` (đảm bảo tương phản >= 4.5:1 trên `--bg-page` và `--bg-surface`), `--text-on-accent`.
- Viền và nhấn: `--border-subtle`, `--border-strong`, `--accent-primary`, `--accent-hover`, `--focus-ring`.
- Trạng thái: `--status-danger`, `--status-warning`, `--status-success` kèm nền nhạt tương ứng.

### Quy chuẩn Typography và Component Primitives

Bổ sung file `lora-600.ttf` vào `@font-face` (hoặc quy ước dùng tối đa weight 500 cho `Lora` và 600 cho `Be Vietnam Pro`) để khớp với `font-synthesis: none`. Xây dựng thư mục `client/src/components/ui/` chứa các primitive nhẹ (`Button`, `Field`, `Modal`, `Toast`, `Badge`) sử dụng trực tiếp semantic tokens từ `base.css`, giúp các trang nghiệp vụ chỉ tập trung vào bố cục và dữ liệu thay vì lặp lại CSS nền tảng.
