> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Lộ trình UI/UX chụp ngày 2026-12-09 (trước `bc48e58`/`f4a85ad`). Các mục còn tồn được chuyển sang `S3-09` trong [docs/sprints/sprint-3-plan.md](../../sprints/sprint-3-plan.md).

# Lộ trình cải thiện UI/UX (5 giai đoạn)

Lộ trình chia thành 5 giai đoạn theo thứ tự ưu tiên từ sửa lỗi chặn sử dụng, hoàn thiện luồng nghiệp vụ, chuẩn hóa hệ thống thiết kế, nâng chuẩn tiếp cận/responsive và tinh chỉnh chi tiết. Mã vấn đề trong mỗi giai đoạn tham chiếu từ [ALL-ISSUES.md](ALL-ISSUES.md) (bản thay thế `UI-UX-ISSUES.md` đã xóa).

## Phase 1: Critical Fixes

Mục tiêu: Khôi phục khả năng sử dụng cơ bản trên mọi kích thước màn hình, hoàn thiện phần CSS bị thiếu để hiển thị đúng các màn hình lõi và sửa chuỗi kiểm tra tự động.

Các vấn đề cần giải quyết:
- UX-01: Bỏ khung cố định 1672px co giãn bằng `transform: scale()` trên `AuthPage`, `HomePage`, `CalendarPage`, `PreparationPage` và `FamilyPage`.
- UX-02: Bổ sung đầy đủ CSS cho `DigitalTabletPanel` và các lớp chỉnh sửa/huy hiệu mới trong `family.css`.
- UX-03: Khôi phục nút "Đăng nhập" và "Bắt đầu ngay" trên màn hình Landing `<= 900px`.
- UX-08: Cô lập `scroll-snap-type` và `main { padding-top: 92px }` vào class `.landing-page`.
- UX-31: Sửa lệnh `verify:calendar` và `verify:preparation` trong `client/package.json` (thêm `--experimental-strip-types`) để `npm run verify` chạy thông trên Node v22.14.0.

Kết quả kỳ vọng: Người dùng di động có thể đăng nhập từ Landing và sử dụng các màn hình chính không bị thu nhỏ chữ còn 4px; tab Bài vị số hiển thị đúng bố cục 2 cột và nút tải ảnh; `npm run verify` chạy thành công toàn bộ.

Tiêu chí xác nhận hoàn thành:
- Kiểm tra trên viewport `375x812` và `1440x900` thấy nút đăng nhập trên Landing hoạt động và không màn hình nào dùng `transform: scale()`.
- Mở tab Bài vị số và modal sửa thành viên trong `FamilyPage` không còn lộ `<input type="file">` thô hay vỡ cột.
- Chạy `npm run verify` tại `client/` trả về mã thoát 0.

## Phase 2: UX Improvements

Mục tiêu: Sửa các lỗi logic nghiệp vụ, loại bỏ các nút không hoạt động và bổ sung đầy đủ trạng thái phản hồi để người dùng hoàn thành công việc mà không gặp ngõ cụt.

Các vấn đề cần giải quyết:
- UX-04: Gắn hành vi thật cho CTA Landing, nút "Vừa khung"; ẩn hoặc gắn trạng thái sắp ra mắt cho các mục chưa làm ("Ký ức", chuông, menu tài khoản chưa có trang, "Nhà họ Đoàn").
- UX-05: Thay lời chào `"Chào Phong"` bằng tên người dùng từ phiên đăng nhập.
- UX-09: Sửa định danh tầng cây gia phả, tách state bộ lọc giữa tab Cây và Thành viên, thêm thông báo lọc rỗng và đóng dropdown bằng `Escape`.
- UX-12: Bổ sung `try/catch` và thông báo thành công/lỗi khi lưu hoặc ẩn thành viên.
- UX-13, UX-14: Hỗ trợ nhiều ngày giỗ trên cùng một ngày lịch và sửa ô nhập năm cho phép gõ tự do trước khi xác nhận.
- UX-15, UX-16, UX-29: Bỏ `.slice(0, 5)` ở hạn công việc, chặn chuỗi toàn dấu cách, cho phép bỏ chọn/sửa/xóa công việc và khách mời, thêm nút tắt và tự ẩn cho `prep-toast`, hiển thị rõ cảnh báo nếu dữ liệu chỉ lưu tạm trong phiên.
- UX-17: Phân tách nút chính/phụ, thêm `:disabled`, ghi chú 8 ký tự và nút xem mật khẩu trên `ActivateAccountPage`.
- UX-21: Đồng bộ trạng thái `view` và `preparationId` với URL (`history.pushState` / hash hoặc router) để hỗ trợ Back/Forward và F5.
- UX-24, UX-25, UX-26, UX-27, UX-30: Dọn prop/CSS thừa ở `AuthPage`, thêm `autoComplete` và hướng dẫn quên mật khẩu; thêm thông báo rỗng và kiểu `:disabled` ở `HomePage`; sửa hiển thị ngày trống trên `CalendarPage` và bổ sung trạng thái loading; thay `window.confirm` ở `AccountsPage` bằng hộp thoại xác nhận trong trang, thêm nút Hủy vào form mời và định dạng `.accounts-notice`.

Kết quả kỳ vọng: Mọi nút bấm hiển thị trên giao diện đều có tác dụng rõ ràng, dữ liệu lịch và công việc không bị mất hoặc ghi đè sai, người dùng nhận được phản hồi đầy đủ sau mỗi thao tác.

Tiêu chí xác nhận hoàn thành:
- Không còn nút giả im lặng khi bấm ở các màn hình chính.
- Thêm được 2 ngày giỗ cùng ngày và thấy đủ cả 2 trên `CalendarPage`; gõ tay được năm bất kỳ từ 1801 đến 2198.
- Thêm, sửa, xóa và bỏ chọn công việc/khách mời trong `PreparationPage` hoạt động trọn vẹn với ngày hạn đầy đủ 10 ký tự.
- Nhấn Back/Forward hoặc tải lại trang giữ đúng màn hình đang mở.

## Phase 3: Visual & Design System Improvements

Mục tiêu: Chuẩn hóa nền tảng thiết kế để các màn hình dùng chung một bộ biến màu sắc, kiểu chữ và thành phần cơ bản, đồng thời giảm dung lượng tài nguyên hình ảnh.

Các vấn đề cần giải quyết:
- UX-18: Bổ sung `@font-face` cho `Lora` 600 (hoặc chuẩn hóa về 500) và loại bỏ các khai báo `Georgia`, `Arial` rời rạc.
- UX-19: Mở rộng `base.css` với đầy đủ token màu sắc, khoảng cách, bo góc và đổ bóng; thay thế các mã màu hex viết cứng rải rác; xóa các lớp header trùng lặp trong `preparation.css`.
- UX-33: Truyền thông tin `user` từ `App.tsx` xuống `AppHeader` qua props thay vì đọc trực tiếp `localStorage`.
- UX-34: Nén và chuyển đổi các file ảnh PNG nền lớn (2.3 MB đến 3.2 MB) sang WebP dung lượng thấp.

Kết quả kỳ vọng: Toàn bộ stylesheet sử dụng chung hệ thống token từ `base.css`, phông chữ hiển thị đúng độ đậm thiết kế và tốc độ tải tài nguyên được cải thiện.

Tiêu chí xác nhận hoàn thành:
- Tìm kiếm trong `client/src/styles/` không còn màu hex tự phát ngoài file token gốc (trừ các ngoại lệ có chủ đích).
- Kiểm tra computed font-weight trên các tiêu đề dùng `Lora` 600 khớp với file font đã nạp.
- Tổng dung lượng thư mục `dist/assets/` giảm đáng kể so với mức nền ban đầu.

## Phase 4: Accessibility & Responsive Improvements

Mục tiêu: Đưa ứng dụng đạt chuẩn WCAG 2.2 AA và hoàn thiện bố cục responsive trên laptop, tablet, di động cùng chế độ in ấn.

Các vấn đề cần giải quyết:
- UX-06, UX-07: Sửa cắt footer Landing trên laptop màn hình thấp và cột Liên hệ ở `1301px` đến `1774px`; xây dựng menu di động cho `AppHeader` và cô lập kiểu header Admin.
- UX-10, UX-11: Sửa lỗi lồng `<label>` ở `FamilyPage`; thêm `role="dialog"`, `aria-modal`, `aria-labelledby`, `Escape` và focus trap cho mọi modal; thêm `aria-label` cho ô tìm kiếm và ARIA cho tab/accordion.
- UX-20: Tăng độ tương phản các màu chữ phụ, placeholder, ngày ngoài tháng và lớp phủ ảnh hero lên tối thiểu 4.5:1.
- UX-22: Đưa banner `calendarStatus` ra stylesheet, ẩn khi in và mở rộng `print.css` cho từng trang thay vì chỉ hỗ trợ `.family-scroll`.
- UX-23, UX-28: Bỏ khóa cuộn cưỡng bức khi bật `prefers-reduced-motion`, chuyển phân trang Landing thành `<button>`, giữ duy nhất một `<h1>` trên Landing, sửa `alt` ảnh slide và ảnh chân dung thành viên.

Kết quả kỳ vọng: Người dùng bàn phím và trình đọc màn hình có thể điều hướng trọn vẹn từ Landing vào các trang quản lý; giao diện không bị cắt nội dung ở các độ phân giải laptop, tablet và điện thoại.

Tiêu chí xác nhận hoàn thành:
- Kiểm tra độ tương phản màu (contrast checker) cho chữ nhỏ và chữ phụ đạt tối thiểu 4.5:1.
- Có thể mở, di chuyển focus bằng Tab và đóng bằng `Escape` trên tất cả modal và menu di động.
- Bảng tài khoản, lịch giỗ, danh sách công việc và cây gia phả hiển thị gọn gàng không tràn ngang ở 375px và 768px.

## Phase 5: Polish & Micro-interactions

Mục tiêu: Tinh chỉnh các chi tiết tương tác nhỏ để trải nghiệm mượt mà và nhất quán hơn.

Các vấn đề cần giải quyết:
- UX-32: Bỏ khoảng đệm đáy 210px thừa trên footer Landing ở màn hình di động; bổ sung trạng thái `:hover`, `:active` và `:focus-visible` đồng bộ cho tất cả nút bấm và trường nhập.
- Tinh chỉnh lại thời gian hiệu ứng mở cuộn cây gia phả (chỉ chạy lần đầu hoặc rút ngắn dưới 500ms, tắt hẳn khi bật `prefers-reduced-motion: reduce`).
- Bổ sung kiểm thử E2E bằng Playwright cho các luồng đăng nhập, gia phả, lịch giỗ và chuẩn bị lễ để ngăn tái phát lỗi giao diện.

Kết quả kỳ vọng: Mọi thao tác rê chuột, nhấn nút, chuyển trang và mở cuộn cây gia phả có phản hồi thị giác rõ ràng, không gây chờ đợi kéo dài.

Tiêu chí xác nhận hoàn thành:
- Toàn bộ nút bấm và ô nhập liệu có trạng thái `:hover`, `:active` và `:focus-visible` rõ nét.
- Chuyển tab trong `FamilyPage` không lặp lại hiệu ứng chờ 3.75 giây.
- Có bộ test Playwright chạy được cho cả trang công khai và luồng sau đăng nhập.
