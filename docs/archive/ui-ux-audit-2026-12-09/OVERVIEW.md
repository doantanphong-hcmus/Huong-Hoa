> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Bản chụp kiểm toán UI/UX ngày 2026-12-09 (trước các commit `bc48e58` và `f4a85ad`). Phần lớn lỗi P0/P1 đã được xử lý trên `main`; các mục còn tồn được chuyển sang `S3-09` trong [docs/sprints/sprint-3-plan.md](../../sprints/sprint-3-plan.md).

# Tổng quan kiểm toán UI/UX ứng dụng Hương Hòa

## 1. Đánh giá tổng thể và mức độ hoàn thiện

Ứng dụng web Hương Hòa được xây dựng trên React 19.3.1, TypeScript 5.9.3 và Vite 8.3.8, không sử dụng thư viện UI, CSS framework hay thư viện định tuyến bên ngoài. Về mặt tạo hình trên màn hình desktop kích thước lớn (quanh 1672px), giao diện thể hiện được chủ đề gia phả và văn hóa truyền thống thông qua bảng màu trầm ấm và bộ chữ có chân kết hợp không chân hỗ trợ tiếng Việt.

Tuy nhiên, xét trên tiêu chuẩn sản phẩm sẵn sàng cho người dùng thực tế, mức độ hoàn thiện UI/UX hiện ở mức trung bình thấp. Năm màn hình sau đăng nhập và màn hình xác thực đều dựng trên khung cố định 1672px co giãn bằng `transform: scale()`, khiến giao diện di động thu nhỏ đến mức không đọc được và không chạm được. Nhiều thành phần mới như tab Bài vị số (Digital Tablet) thiếu CSS hoàn toàn, một số nút điều hướng trên giao diện chưa gắn chức năng, và nhiều luồng thao tác dữ liệu (chuẩn bị lễ, lọc cây gia phả, nhập năm âm lịch) còn lỗi logic hoặc chưa lưu xuống máy chủ.

## 2. Phạm vi kiểm toán và giới hạn kiểm thử thực tế

Quá trình kiểm toán kết hợp hai nguồn kiểm tra:

1. Kiểm thử trực tiếp trên trình duyệt thực tế (`http://localhost:5173/`) ở các kích thước màn hình desktop (`1700x900`, `1440x900`, `1200x900`), laptop (`1366x768`) và di động (`375x812`) cho toàn bộ trang Landing, màn hình đăng nhập (`AuthPage`) và 5 màn hình sau đăng nhập bằng tài khoản Admin (`HomePage`, `FamilyPage` gồm cả 3 tab Phả đồ / Thành viên / Bài vị số và modal Chỉnh sửa hồ sơ, `CalendarPage`, `PreparationPage`, `AccountsPage`), không chỉnh sửa hay xóa dữ liệu. Trong quá trình này, trình duyệt ghi nhận 0 lỗi console và 0 yêu cầu mạng thất bại. Các đường dẫn trực tiếp như `/login`, `/home`, `/family`, `/calendar`, `/preparation`, `/accounts` đều trả về `200 OK` và rơi về trang Landing do ứng dụng chưa dùng URL routing.
2. Màn hình kích hoạt tài khoản (`ActivateAccountPage`, cần mã mời hợp lệ trên URL) được kiểm toán thông qua phân tích mã nguồn TSX/CSS cùng kết quả chạy các lệnh kiểm tra tĩnh và build (`npx tsc --noEmit`, `npm run typecheck`, `npm run lint`, `npm run build`, `verify:family`, `verify:api`). Bộ kiểm thử E2E bằng Playwright chưa tồn tại trong dự án.

## 3. Những điểm mạnh

Nền tảng mã nguồn frontend gọn nhẹ và sạch về mặt kiểm tra tĩnh. Các lệnh `npx tsc --noEmit`, `npm run typecheck`, `npm run lint` (0 cảnh báo) và `npm run build` (hoàn thành trong 338ms với 62 module, gói JS chính 305.06 kB, gzip 90.21 kB) đều thông qua.

Định hướng thẩm mỹ phù hợp với ngữ cảnh văn hóa gia đình Việt. Phông chữ `Lora` và `Be Vietnam Pro` được tự lưu trữ (self-hosted), đảm bảo hiển thị dấu tiếng Việt ổn định trên nhiều hệ điều hành.

Lớp gọi API (`client/src/lib/api.ts`) xử lý gộp các yêu cầu làm mới token đồng thời qua `refreshInFlight` khi gặp lỗi `401`, phát sự kiện `huong-hoa-session-ended` khi phiên hết hạn hoặc bị thu hồi quyền, và thông báo lỗi mạng rõ ràng.

## 4. Những vấn đề nghiêm trọng nhất (P0 và P1)

Khung giao diện cố định 1672px co giãn bằng `transform: scale()` trên `AuthPage`, `HomePage`, `CalendarPage`, `PreparationPage` và `FamilyPage` là lỗi P0 ảnh hưởng rộng nhất. Trên màn hình điện thoại 375px (`scale` khoảng `0.224`), chữ 18px thu còn khoảng 4px và nút bấm thu nhỏ dưới 10px, còn trên desktop danh sách dài bị cắt do `overflow: hidden`.

Tab Bài vị số (`DigitalTabletPanel.tsx`) và các phần mở rộng mới của `FamilyPage` thiếu hơn 28 lớp CSS trong `family.css`, khiến nội dung hiển thị thô, thiếu bố cục 2 cột và lộ thẻ `<input type="file">` mặc định của trình duyệt.

Trên trang Landing ở độ rộng màn hình từ 900px trở xuống, quy tắc `.button { display: none; }` trong `responsive.css` ẩn toàn bộ nút "Đăng nhập" và "Bắt đầu ngay" mà không đưa vào menu di động `.nav--open`, làm người dùng di động mất hoàn toàn lối vào ứng dụng.

Ở mức P1, ứng dụng tồn tại nhiều điều khiển không phản hồi khi bấm ("Ký ức", chuông thông báo, "Hồ sơ tài khoản", "Cài đặt gia đình" ở `AppHeader`; các liên kết nav, tìm kiếm, CTA và footer ở `LandingPage`; nút "Vừa khung" ở `FamilyPage`; bộ chọn "Nhà họ Đoàn" ở `HomePage`), lời chào gán cứng `"Chào Phong"` ở `HomePage`, lỗi mất nút và cắt cột footer trên màn hình laptop phổ biến (`1366x768`, `1440x800`), lỗi ghi đè ngày giỗ trùng nhau ở `CalendarPage`, ô nhập năm không cho gõ tay, cắt ngắn hạn công việc còn 5 ký tự và không cho sửa/xóa/bỏ chọn công việc ở `PreparationPage`.

Ngoài ra, các quy tắc CSS toàn cục như `scroll-snap-type: y mandatory` trên `html`, `main { padding-top: 92px }` và `.home-header--admin` đang rò rỉ sang các màn hình không liên quan. Bộ script `npm run verify` hiện lỗi trên Node v22.14.0 tại `verify:calendar` và `verify:preparation` do import trực tiếp file `.ts` mà thiếu cờ `--experimental-strip-types`.

## 5. Đánh giá theo từng tiêu chí

### Visual Design

Bảng màu kem giấy, xanh rêu và vàng đồng tạo cảm giác trang nghiêm, gần gũi với chủ đề gia tộc. Tuy vậy, màu chữ phụ trên nền sáng (`#77766d`, `#746c5e`, `#777369`, `#745541`, `#77776f`) chỉ đạt độ tương phản khoảng 4.0:1 đến 4.3:1, thấp hơn mức tối thiểu 4.5:1. Một số ảnh nền và họa tiết PNG trong `dist/assets/` có dung lượng từ 2.3 MB đến 3.2 MB, làm tăng thời gian tải trang đầu.

### Layout và Responsive

Trang Landing có các breakpoint responsive cơ bản nhưng bị cắt chiều cao footer trên laptop màn hình thấp hơn 887px và cắt cột Liên hệ ở độ rộng `1301px` đến `1774px`. Toàn bộ năm màn hình sau đăng nhập và đăng nhập không có bố cục responsive thực sự mà co giãn tỷ lệ từ khung `1672px`, gây mất khả năng sử dụng trên tablet và di động.

### Design System

File `base.css` mới khai báo 3 biến CSS (`--green`, `--cream`, `--gold`), trong khi các stylesheet khác tự viết mã màu hex riêng cho cùng vai trò nền, viền và cảnh báo lỗi. Font `Lora` thiếu file `@font-face` cho độ đậm 600 dù thuộc tính `font-synthesis: none` đang bật trên `:root`, làm mọi tiêu đề dùng `font-weight: 600` bị hạ xuống 500. Một số lớp header bị khai báo trùng trong `preparation.css`.

### Usability và User Flows

Nhiều thao tác người dùng gặp ngõ cụt hoặc thiếu cơ chế sửa sai. Ở `PreparationPage`, công việc đã đánh dấu hoàn thành biến thành `<div>` tĩnh không thể bỏ chọn, các công việc và hộ khách mời chưa có thao tác sửa hoặc xóa, và dữ liệu thay đổi trên `HomePage` lẫn `PreparationPage` chỉ lưu trong state bộ nhớ tạm của React nên sẽ mất khi tải lại trang. Việc điều hướng chỉ dựa vào state `view` mà không cập nhật URL khiến nút Back/Forward của trình duyệt không hoạt động trong ứng dụng.

### Interaction Design và States

Nhiều danh sách thiếu trạng thái rỗng (`HomePage`, `PreparationPage`, kết quả lọc cây gia phả ngoài 3 thế hệ). `CalendarPage` hiển thị thông báo không có ngày giỗ ngay cả khi dữ liệu API vẫn đang tải. Các nút bị vô hiệu hóa ở `HomePage` (`.home-plan`) và `ActivateAccountPage` thiếu kiểu dáng `:disabled` phân biệt với nút bấm được. `AccountsPage` vẫn dùng hộp thoại `window.confirm` mặc định của trình duyệt khi đổi vai trò hoặc khóa tài khoản.

### Feedback và Micro-interactions

Thông báo `prep-toast` ở `PreparationPage` không có nút đóng và không tự ẩn theo thời gian. Cây gia phả chạy hiệu ứng mở cuộn dài 3.75 giây mỗi lần chuyển qua lại giữa các tab, và ở chế độ `prefers-reduced-motion: reduce` vẫn kéo dài 1.2 giây. Trang Landing chặn cuộn chuột mặc định và khóa thao tác cuộn trong 1120ms bất kể tùy chọn giảm chuyển động của hệ thống.

### Accessibility (WCAG 2.2 AA)

Mức độ đáp ứng WCAG 2.2 AA còn nhiều lỗ hổng lớn ở các tiêu chí cốt lõi: mất khả năng Reflow (1.4.10) và kích thước vùng chạm tối thiểu (2.5.8) trên màn hình nhỏ; ô tìm kiếm thiếu `aria-label`; thẻ `<label>` lồng nhau không hợp lệ trong modal chỉnh sửa thành viên; các modal thiếu `role="dialog"`, `aria-modal="true"`, phím `Escape` và focus trap; tab và accordion thiếu thuộc tính ARIA tương ứng; trang Landing có 4 thẻ `<h1>` và lặp `alt` ảnh giữa các slide; ảnh chân dung thành viên dùng `alt=""`.

## 6. Nhận định chuyên môn

Ứng dụng hiện phù hợp để trình diễn nội bộ trên màn hình desktop độ phân giải rộng, chưa đạt mức ổn định để phát hành cho người dùng cuối sử dụng hàng ngày trên đa thiết bị. Nhóm phát triển cần tập trung xử lý dứt điểm các lỗi P0 (loại bỏ cơ chế co giãn khung 1672px, hoàn thiện CSS cho Bài vị số và khôi phục nút đăng nhập trên di động) trước khi mở rộng thêm các tính năng mới như "Ký ức" hay cài đặt gia đình.
