> **[ACADEMIC COURSE REPORT - NOT CODE SSOT]**
> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Báo cáo học phần Nhập môn Công nghệ Phần mềm (NMCNPM). Nội dung có nhiều sai khác so với codebase thực tế; không dùng làm đặc tả kỹ thuật. Xem SSOT tại [docs/README.md](../../README.md).

# BÁO CÁO PHÂN TÍCH YÊU CẦU PHẦN MỀM (ANALYSIS REPORT)

Môn học: Nhập môn Công nghệ Phần mềm (Lớp 24_3)  
Đề tài: Hệ thống Web hỗ trợ quản lý ngày giỗ và lưu giữ thông tin thờ cúng gia đình (Hương Hỏa)  
Đơn vị: Bộ môn Công nghệ Phần mềm, Khoa Công nghệ Thông tin, Trường Đại học Khoa học Tự nhiên, ĐHQG-HCM  
Giảng viên hướng dẫn: ThS. Ngô Ngọc Đăng Khoa  
Nhóm thực hiện: Nhóm 12  

---

## MỤC LỤC

- [Các nội dung chính](#các-nội-dung-chính)
- [1. Bảng đánh giá thành viên](#1-bảng-đánh-giá-thành-viên)
- [2. Mô tả bài toán](#2-mô-tả-bài-toán)
  - [2.1. Bối cảnh và phát biểu bài toán nghiệp vụ](#21-bối-cảnh-và-phát-biểu-bài-toán-nghiệp-vụ)
  - [2.2. Phạm vi hệ thống và các phân hệ nghiệp vụ](#22-phạm-vi-hệ-thống-và-các-phân-hệ-nghiệp-vụ)
  - [2.3. Môi trường hoạt động](#23-môi-trường-hoạt-động)
  - [2.4. Các ràng buộc về thiết kế và triển khai](#24-các-ràng-buộc-về-thiết-kế-và-triển-khai)
- [3. Tổng quan yêu cầu](#3-tổng-quan-yêu-cầu)
  - [3.1. Danh sách các Stakeholder và Sơ đồ ngữ cảnh (Context Diagram)](#31-danh-sách-các-stakeholder-và-sơ-đồ-ngữ-cảnh-context-diagram)
  - [3.2. Danh sách yêu cầu](#32-danh-sách-yêu-cầu)
    - [3.2.1. Đặc tả yêu cầu chức năng](#321-đặc-tả-yêu-cầu-chức-năng)
    - [3.2.2. Đặc tả yêu cầu phi chức năng](#322-đặc-tả-yêu-cầu-phi-chức-năng)
- [4. Đặc tả yêu cầu](#4-đặc-tả-yêu-cầu)
  - [4.1. Sơ đồ Use Case tổng quát](#41-sơ-đồ-use-case-tổng-quát)
  - [4.2. Đặc tả chi tiết các Use Case](#42-đặc-tả-chi-tiết-các-use-case)
- [5. Bản mẫu (Prototype)](#5-bản-mẫu-prototype)

---

## CÁC NỘI DUNG CHÍNH

Tài liệu Phân tích yêu cầu này ghi lại kết quả khảo sát và đặc tả cho dự án phần mềm Hương Hỏa của Nhóm 12, bao gồm:
- Phát biểu bài toán quản lý ngày giỗ và thông tin thờ cúng tại các gia đình miền Tây Nam Bộ, xác định môi trường chạy ứng dụng cùng các ràng buộc về thiết kế, triển khai.
- Xác định các bên liên quan (Stakeholders), vẽ sơ đồ ngữ cảnh (Context Diagram) và lập bảng yêu cầu chức năng, phi chức năng theo cấu trúc 3 cột: `User Story`, `Requirement`, `Details`.
- Xây dựng sơ đồ Use Case tổng quát gồm 4 tác nhân và 12 Use Case phản ánh 6 phân hệ chức năng.
- Đặc tả từng Use Case từ `U001` đến `U012` theo biểu mẫu của Bộ môn Công nghệ Phần mềm.
- Trình bày bản mẫu giao diện (Prototype) của ứng dụng trên trình duyệt máy tính, điện thoại và mẫu trang in lịch giỗ khổ giấy A4 dán cạnh bàn thờ.

---

## 1. BẢNG ĐÁNH GIÁ THÀNH VIÊN

Bốn thành viên trong Nhóm 12 cùng tham gia khảo sát nghiệp vụ, phân tích yêu cầu, vẽ sơ đồ Use Case, chuẩn hóa cơ sở dữ liệu và dựng bản mẫu giao diện.

| MSSV | Họ Tên | Vai trò Scrum và phần việc phụ trách | % đóng góp (tối đa 100%) |
| :---: | :--- | :--- | :---: |
| 24120408 | Đoàn Tấn Phong | Scrum Master, Developer: phân tích lược đồ dữ liệu 3NF/BCNF, rà soát ER (`S0-12`, `S1-01`), thiết kế kiến trúc và cấu hình Docker | 100% |
| 24120485 | Phạm Minh Trường | Product Owner, Developer: phát biểu bài toán, viết 10 User Stories, lập 11 quy định nghiệp vụ (`QD-01` đến `QD-11`) và thiết kế API Contract | 100% |
| 24120489 | Nguyễn Hữu Tường Vân | Developer: vẽ sơ đồ Use Case (`Use_Case_Tong_Quat.svg`), thiết kế bộ màu nhận diện và dựng Prototype màn hình bài vị, lịch giỗ | 100% |
| 24120490 | Lê Thành Vinh | Developer: viết kịch bản chính và phụ cho 12 Use Case (`U001` đến `U012`), đặc tả yêu cầu phi chức năng và dựng Prototype form nhập liệu, điều phối | 100% |

---

## 2. MÔ TẢ BÀI TOÁN

### 2.1. Bối cảnh và phát biểu bài toán nghiệp vụ

Theo tập quán tại các gia đình ở miền Tây Nam Bộ, hộ gia đình trực tiếp trông coi nhà thờ tổ giữ trách nhiệm chăm sóc bàn thờ gia tiên và đứng ra lo các ngày giỗ trong họ. Qua ba đến bốn thế hệ (từ đời Cụ Tổ, Ông Bà đến Cha Mẹ, Cô Chú), số người đã khuất được thờ cúng tăng lên. Cách ghi nhớ và tổ chức đám giỗ thủ công hiện nay gặp bốn khó khăn thực tế:

1. Khó theo dõi ngày âm lịch trên lịch dương hàng năm: Ngày giỗ tính theo ngày mất âm lịch, trong khi con cháu đi học, đi làm theo lịch dương. Mỗi năm ngày âm lịch rơi vào một ngày dương lịch khác nhau. Khi gặp tháng thiếu (người mất ngày 30 âm lịch nhưng năm đó tháng âm chỉ có 29 ngày) hoặc năm nhuận có hai tháng âm lịch trùng tên, người phụ trách phải tự tra lịch giấy và rất dễ nhầm ngày hoặc báo tin muộn cho bà con ở xa.
2. Công việc chuẩn bị dồn lên một vài người lớn tuổi: Một đám giỗ miền Tây thường kéo dài hai ngày, gồm chiều hôm trước cúng Tiên thường (cúng rước tổ tiên, làm gà vịt, gói bánh) và trưa hôm sau cúng Chính giỗ (cúng chính kỵ và đãi họ hàng). Các việc như lau lư đồng, đi chợ, nấu mâm cúng, mượn bàn ghế và hỏi xem ai về dự đều do một hoặc hai người trong nhà tự nhớ và tự nhắc.
3. Thông tin người đã khuất và kinh nghiệm nấu cỗ nằm rải rác: Họ tên khai sinh, tên gọi thứ bậc trong nhà (như Bác Hai, Thím Ba, Cố Sáu), ngày mất, món ăn người đó thích lúc sinh thời, vị trí ngôi mộ ngoài nghĩa trang cũng như ghi chép từ đám giỗ năm trước (nấu mấy mâm, món nào dư hay thiếu, chi hết bao nhiêu tiền) thường chỉ được ghi vào sổ tay hoặc truyền miệng nên dễ thất lạc.
4. Thế hệ con cháu thiếu thông tin về cội nguồn: Khi người lớn tuổi trong họ yếu đi hoặc qua đời, con cháu đời thứ ba, thứ tư về ăn giỗ nhưng nhiều khi không rõ người đang được cúng là ai, có quan hệ vai vế thế nào với mình và lúc sống có kỷ niệm gì với gia đình.

Bài toán đặt ra cho Nhóm 12 là xây dựng ứng dụng Web Hương Hỏa để gia đình lưu tập trung hồ sơ người được thờ cúng, tự động đổi ngày giỗ âm lịch sang dương lịch theo từng năm, hiển thị quan hệ gia đình trong phạm vi 3 thế hệ, chia sẻ danh sách việc chuẩn bị đám giỗ và in bảng lịch giỗ khổ giấy A4 chữ to để dán cạnh bàn thờ cho người lớn tuổi.

### 2.2. Phạm vi hệ thống và các phân hệ nghiệp vụ

Nhóm 12 giới hạn phạm vi phần mềm trong 6 phân hệ nghiệp vụ (`M01` đến `M06`) gắn với 11 quy định kiểm tra dữ liệu (`QD-01` đến `QD-11`):

- Phân hệ M01 (Hồ sơ thờ cúng và ký ức gia đình): Lưu lý lịch người quá cố, ảnh thờ, tiểu sử, các món ăn yêu thích lúc sinh thời và tọa độ GPS mộ phần. Hệ thống kiểm tra ngày mất không vượt quá ngày hiện tại và phải sau ngày sinh (`QD-01`), đồng thời dùng cơ chế ẩn hồ sơ thay vì xóa cứng khỏi cơ sở dữ liệu (`QD-10`).
- Phân hệ M02 (Động cơ lịch Âm - Dương và phong tục cúng kiến): Dùng thuật toán lịch pháp Hồ Ngọc Đức để đổi ngày giỗ âm lịch sang dương lịch theo năm đang xem; tự động lùi ngày 30 về ngày 29 khi gặp tháng âm lịch thiếu (`QD-03`); xử lý năm nhuận theo 3 tùy chọn Tháng chính, Tháng nhuận hoặc Cả hai tháng (`QD-04`); tự động tính ngày cúng Tiên thường trước ngày Chính giỗ 1 ngày (`QD-05`) và gắn nhãn phân loại đám giỗ theo số năm đã mất gồm Tiểu tường (1 năm), Đại tường (2 năm), Cát kỵ (từ năm thứ 3) (`QD-06`).
- Phân hệ M03 (Định vị quan hệ và thứ bậc 3 thế hệ): Hiển thị sơ đồ quan hệ trong phạm vi 3 thế hệ xung quanh một người (Cha/Mẹ, Đương sự/Vợ chồng/Anh chị em theo thứ bậc Nam Bộ Hai, Ba, Tư... Út, và Con cái). Hệ thống chặn quan hệ vòng tròn tổ tiên và yêu cầu tuổi cha mẹ lớn hơn con tối thiểu 12 năm (`QD-02`).
- Phân hệ M04 (Không gian điều phối tổ chức đám giỗ): Tạo sự kiện đám giỗ hàng năm cho một người (Chính kỵ) hoặc gộp nhiều người có ngày mất gần nhau vào chung một đám giỗ (Hiệp kỵ, `QD-07`). Người phụ trách tạo checklist công việc theo 4 giai đoạn (Trước giỗ, Chiều Tiên thường, Sáng Chính kỵ, Sau giỗ) với hạn chót không trễ hơn ngày Chính giỗ (`QD-08`), lập dự trù số mâm cúng bàn thờ (tối thiểu 1 mâm), số mâm tiệc đãi khách dựa trên số người xác nhận Chắc chắn về (`QD-09`), ghi lại nhật ký rút kinh nghiệm sau đám giỗ và quản lý sổ thu chi phụ giỗ.
- Phân hệ M05 (Đồng bộ lịch điện thoại và nhắc việc): Hiển thị bảng đếm ngược các ngày giỗ trong 30 đến 60 ngày tới trên trang chủ, xuất tập tin lịch `.ics` để con cháu thêm vào Google Calendar hoặc Apple Calendar trên điện thoại và gửi thông báo nhắc hẹn qua Email.
- Phân hệ M06 (Phân quyền và chế độ in bàn thờ A4): Phân quyền cho 3 nhóm người dùng gồm Quản trị viên nhà thờ (`Admin`), Thành viên dòng họ (`Member`) và Khách mời qua đường dẫn RSVP (`Guest`, `QD-11`), đồng thời cung cấp chế độ in bảng lịch giỗ cả năm ra khổ giấy A4 với cỡ chữ từ 14pt trở lên.

Các hạng mục nằm ngoài phạm vi dự án: không làm ứng dụng di động riêng trên App Store hay Google Play, không mở rộng thành phả đồ cả dòng họ hàng chục đời và không tích hợp dịch vụ đặt nấu cỗ thuê hay thanh toán trực tuyến.

### 2.3. Môi trường hoạt động

- Phía người dùng (Client): Chạy trên các trình duyệt Web hỗ trợ HTML5, CSS3 và ES6+ (Google Chrome, Firefox, Safari, Edge) trên máy tính và điện thoại. Giao diện hỗ trợ xuất trang in trực tiếp qua quy tắc `@media print` khổ A4 (`210mm x 297mm`).
- Phía máy chủ (Server): Đóng gói bằng Docker và Docker Compose để chạy đồng nhất trên Linux, Windows và macOS. Máy chủ ứng dụng chạy Node.js LTS (v20+), kết nối cơ sở dữ liệu quan hệ PostgreSQL 16 (trong Sprint 1 hỗ trợ thêm In-Memory Mock Store đọc dữ liệu từ tập tin `ancestors.mock.json`).

### 2.4. Các ràng buộc về thiết kế và triển khai

| Hạng mục ràng buộc | Quy định kỹ thuật áp dụng trong dự án |
| :--- | :--- |
| Kiến trúc phần mềm | Kiến trúc Client - Server 3 tầng. Phía Backend tách thành 3 lớp `Controller`, `Service` và `Repository` để tách riêng phần kiểm tra đầu vào, xử lý quy tắc lịch âm/phả hệ và truy vấn dữ liệu. |
| Ngôn ngữ và Framework | Frontend dùng TypeScript, React, Vite và Tailwind CSS. Backend dùng TypeScript và NestJS cung cấp REST API (`/api/v1`). Tầng ORM dùng TypeORM/Prisma kết nối PostgreSQL. |
| Chuẩn cơ sở dữ liệu | Lược đồ cơ sở dữ liệu đạt chuẩn 3NF/BCNF gồm 12 bảng, thiết lập khóa ngoại, ràng buộc duy nhất cho sự kiện giỗ theo năm và cờ xóa mềm (`trang_thai_ho_so = 'DaAn'` hoặc `deleted_at`). |
| Chuẩn giao tiếp API | Dữ liệu trả về từ API bọc trong cấu trúc JSON thống nhất (`{ success, statusCode, message, data, meta, timestamp }`), xác thực bằng JWT (JSON Web Token) và kiểm tra quyền bằng `RolesGuard`. |
| Quy trình phát triển | Nhóm làm việc theo Scrum trong 10 tuần (5 Sprints, mỗi Sprint 2 tuần). Mã nguồn lưu trên GitHub, tách nhánh theo từng task (`feat/sX-XX-ten-task`) và yêu cầu thành viên khác review Pull Request trước khi gộp code. |
| Ngôn ngữ hiển thị | Toàn bộ nhãn giao diện, thông báo lỗi và bản in lịch giỗ dùng tiếng Việt, giữ đúng từ vựng thờ cúng Nam Bộ. |

---

## 3. TỔNG QUAN YÊU CẦU

### 3.1. Danh sách các Stakeholder và Sơ đồ ngữ cảnh (Context Diagram)

#### Sơ đồ ngữ cảnh hệ thống (System Context Diagram)

```mermaid
flowchart LR
    subgraph Users["Các tác nhân con người (Human Stakeholders)"]
        Admin["1. Người quản lý nhà thờ / Trưởng họ (Admin)"]
        Member["2. Thành viên gia đình / Con cháu (Member)"]
        Elder["3. Người cao niên trong dòng họ (Bản in A4)"]
        Guest["4. Khách mời / Bà con ở xa (Link mời RSVP)"]
    end

    System(("HỆ THỐNG WEB HƯƠNG HỎA"))

    subgraph External["Hệ thống và Bên liên quan khác"]
        Lunar["5. Động cơ Lịch Âm - Dương (Hồ Ngọc Đức)"]
        Noti["6. Dịch vụ Email & Lịch .ics"]
        Team["7. Đội ngũ Nhóm 12 & GVHD ThS. Ngô Ngọc Đăng Khoa"]
    end

    Admin -->|"Quản lý hồ sơ, lập kế hoạch giỗ, thu chi, in lịch A4"| System
    Member -->|"Tra cứu bài vị, xem phả hệ 3 đời, nhận việc, RSVP"| System
    System -->|"Xuất bản in Lịch giỗ A4 chữ lớn dán cạnh bàn thờ"| Elder
    Guest -->|"Xem thiệp báo ngày giỗ & Xác nhận tham dự (RSVP)"| System
    System -->|"Quy đổi Âm - Dương, xử lý tháng thiếu 30 & năm nhuận"| Lunar
    System -->|"Gửi nhắc hẹn trước giỗ & đồng bộ lịch điện thoại"| Noti
    Team -.->|"Phân tích, phát triển, kiểm thử & nghiệm thu"| System
```

#### Bảng giải thích vai trò của từng Stakeholder

| STT | Stakeholder | Phân loại | Vai trò và tương tác với phần mềm |
| :---: | :--- | :--- | :--- |
| 1 | Hộ quản lý nhà thờ tổ / Gia đình (Client) | Chủ sở hữu / Thụ hưởng | Gia đình trực tiếp giữ việc thờ cúng tổ tiên qua nhiều thế hệ, cần nơi lưu trữ lâu dài ngày giỗ và thông tin người đã khuất để truyền lại cho con cháu. |
| 2 | Người quản lý nhà thờ / Trưởng họ (`Admin`) | Người dùng chính (Primary Actor) | Người đứng ra lo việc thờ phụng và điều phối các đám giỗ trong năm. Có quyền tạo, sửa, ẩn hồ sơ người quá cố, chọn quy tắc năm nhuận, tạo sự kiện đám giỗ, lập dự trù mâm cỗ, giao việc chuẩn bị, ghi thu chi và quản lý tài khoản thành viên. |
| 3 | Thành viên gia đình / Con cháu (`Member`) | Người dùng chính (Primary Actor) | Con cháu trong họ có tài khoản đăng nhập. Dùng ứng dụng để xem lịch giỗ sắp tới, tra cứu bài vị và cây phả hệ 3 thế hệ để biết cách xưng hô, nhận việc chuẩn bị, đánh dấu hoàn thành việc, báo về dự giỗ và xem sổ thu chi. |
| 4 | Người cao niên trong gia đình (Elders) | Người thụ hưởng gián tiếp | Ông bà, cô chú lớn tuổi cung cấp thông tin gốc về ngày mất, tiểu sử, món ăn tổ tiên yêu thích và theo dõi ngày giỗ qua tờ lịch giấy A4 chữ to dán cạnh bàn thờ. |
| 5 | Khách mời / Bà con họ hàng ở xa (`Guest`) | Người dùng bên ngoài (External Actor) | Bà con ở xa không có tài khoản trên hệ thống. Khi nhận đường dẫn mời riêng (`/rsvp/:token`) qua Zalo hoặc tin nhắn, khách bấm vào xem ngày giờ cúng Tiên thường, Chính giỗ, báo số người về dự và gửi lời nhắn tưởng niệm. |
| 6 | Giảng viên hướng dẫn và phản biện | Stakeholder học thuật | ThS. Ngô Ngọc Đăng Khoa: hướng dẫn phương pháp phân tích thiết kế, phản biện phạm vi nghiệp vụ và đánh giá kết quả thực hiện của nhóm qua các Sprint. |
| 7 | Đội ngũ phát triển dự án (Nhóm 12) | Đội phát triển (Scrum Team) | Gồm Product Owner (Phạm Minh Trường), Scrum Master (Đoàn Tấn Phong) và hai Developers (Nguyễn Hữu Tường Vân, Lê Thành Vinh) trực tiếp phân tích, thiết kế, lập trình và kiểm thử ứng dụng. |
| 8 | Hệ thống và dịch vụ liên quan | Hệ thống ngoài (Secondary Actors) | Gồm bộ chuyển đổi lịch Âm - Dương theo thuật toán Hồ Ngọc Đức (múi giờ GMT+7), bộ xuất tập tin iCalendar (`.ics`) cho lịch điện thoại và dịch vụ gửi thông báo nhắc hẹn qua Email. |

---

### 3.2. Danh sách yêu cầu

Mục 3.2 trình bày toàn bộ yêu cầu chức năng (Mục 3.2.1) và yêu cầu phi chức năng (Mục 3.2.2) theo bảng 3 cột: `User Story`, `Requirement`, `Details`.

#### 3.2.1. Đặc tả yêu cầu chức năng (Functional Requirements)

| User Story | Requirement | Details |
| :--- | :--- | :--- |
| US01 (Must): Là Người quản lý nhà thờ (`Admin`), tôi muốn lưu hồ sơ người được thờ cúng gồm họ tên, tên thường gọi, ngày mất âm/dương, ảnh thờ, nơi an táng và món ăn yêu thích lúc sinh thời để thông tin gia đình không bị thất lạc. | FR-01 (Phân hệ M01): Quản lý hồ sơ cá nhân người quá cố (Thêm mới, Xem bài vị số, Cập nhật và Ẩn hồ sơ).<br/><br/>FR-02 (Phân hệ M01): Lưu danh sách món ăn yêu thích lúc sinh thời và tọa độ mộ phần. | - Trường bắt buộc: Họ tên khai sinh (2 đến 100 chữ cái, không chứa số hoặc ký tự đặc biệt), giới tính (`Nam`/`Nữ`), ngày mất dương lịch, ngày mất âm lịch (1 đến 30), tháng mất âm lịch (1 đến 12), bậc thế hệ (từ 1 trở lên).<br/>- Trường tùy chọn: Tên thường gọi/tôn xưng (như Cụ Cố Thượng, Bác Hai, Thím Ba), ngày sinh, tiểu sử, ảnh chân dung thờ, danh sách món ăn yêu thích kèm ghi chú cách nấu, tên nghĩa trang, số lô/hàng mộ và tọa độ GPS (Kinh độ, Vĩ độ) mở Google Maps.<br/>- Ràng buộc kiểm tra: Tuân thủ `QD-01` (Ngày mất không vượt quá ngày hiện tại và phải sau ngày sinh nếu có ngày sinh) và `QD-10` (Không xóa cứng hồ sơ đã có liên kết phả hệ hoặc lịch sử đám giỗ; chỉ chuyển trạng thái sang `DaAn`). |
| US02 (Must): Là Người quản lý nhà thờ (`Admin`), tôi muốn hệ thống tự động đổi ngày giỗ âm lịch sang ngày dương lịch tương ứng cho từng năm (kể cả năm nhuận và tháng thiếu) để không phải tự tra lịch giấy. | FR-03 (Phân hệ M02): Quy đổi ngày giỗ Âm lịch sang Dương lịch theo năm đang xem và xử lý tháng thiếu, năm nhuận.<br/><br/>FR-04 (Phân hệ M02): Tự động tính ngày cúng Tiên thường và phân loại đám giỗ theo số năm đã mất. | - Xử lý tháng thiếu (`QD-03`): Nếu ngày giỗ gốc là ngày 30 âm lịch nhưng trong năm đang xét tháng âm đó chỉ có 29 ngày, hệ thống tự động lùi ngày giỗ về ngày 29 âm lịch và hiển thị ghi chú "Tháng thiếu: cúng lùi ngày 29", không báo lỗi ngày không tồn tại.<br/>- Xử lý năm nhuận (`QD-04`): Nếu người mất vào tháng thường thì năm nhuận vẫn cúng vào tháng chính. Nếu người mất vào tháng nhuận, hệ thống tính ngày theo cấu hình gia đình đã chọn: `ThangChinh` (cúng tháng chính), `ThangNhuan` (cúng tháng nhuận) hoặc `CaHaiThang` (cúng cả hai tháng).<br/>- Ngày Tiên thường và phân loại giỗ (`QD-05`, `QD-06`): Tự động tính ngày cúng Tiên thường bằng `Ngày Chính giỗ - 1 ngày`; đối chiếu năm hiện tại với năm mất để gắn nhãn: Tiểu tường / Giỗ đầu (tròn 1 năm), Đại tường / Giỗ hết (tròn 2 năm), Cát kỵ / Giỗ thường (từ năm thứ 3 trở đi). |
| US03 (Must): Là Thành viên gia đình (`Member`), tôi muốn xem danh sách các ngày giỗ trong năm và các đám giỗ sắp diễn ra trong 30 đến 60 ngày tới trên trang chủ để chủ động sắp xếp thời gian về quê. | FR-05 (Phân hệ M02): Bảng tổng hợp lịch giỗ cả năm và khung đếm ngược (Countdown) ngày giỗ sắp tới. | - Hiển thị danh sách toàn bộ ngày giỗ trong năm dương lịch đang chọn, sắp xếp tăng dần theo số ngày còn lại tính từ ngày hiện tại.<br/>- Đưa các đám giỗ diễn ra trong vòng 30 đến 60 ngày tới lên đầu trang Tổng quan (Dashboard) kèm số ngày đếm ngược, hiển thị song song ngày Âm lịch gốc và ngày Dương lịch tương ứng (gồm giờ cúng Tiên thường chiều hôm trước và giờ cúng Chính kỵ trưa hôm sau).<br/>- Cung cấp bộ lọc theo tháng âm lịch, tháng dương lịch, bậc thế hệ hoặc chọn năm khảo sát (2025, 2026, 2027...). |
| US04 (Must): Là Con cháu đời sau (`Member`), tôi muốn xem quan hệ gia đình của người được giỗ (cha mẹ, vợ chồng, anh chị em thứ mấy, con cái) và tìm kiếm hồ sơ để biết cách xưng hô đúng vai vế. | FR-06 (Phân hệ M03): Quản lý liên kết phả hệ, hiển thị sơ đồ quan hệ 3 thế hệ và tìm kiếm, lọc hồ sơ người quá cố. | - Giới hạn phạm vi 3 thế hệ (`BR05`): Khi chọn một người quá cố, màn hình hiển thị 3 tầng xung quanh người đó: Bậc trên (Cha, Mẹ), Bậc ngang (Vợ/Chồng, Anh/Chị/Em ruột kèm thứ bậc Nam Bộ: Hai, Ba, Tư... Út theo `BR06`) và Bậc dưới (Con cái).<br/>- Toàn vẹn phả hệ (`QD-02`): Mỗi hồ sơ chỉ liên kết tối đa 1 cha và 1 mẹ; không cho phép chọn chính mình làm cha/mẹ; kiểm tra đồ thị có hướng (DAG) để chặn quan hệ vòng tròn tổ tiên; nếu có năm sinh thì tuổi cha/mẹ phải lớn hơn tuổi con tối thiểu 12 tuổi; bậc thế hệ của con tự động bằng `Thế hệ cha/mẹ + 1`.<br/>- Tìm kiếm theo họ tên khai sinh, tên thường gọi hoặc lọc theo đời thứ. |
| US05 (Must): Là Người lớn tuổi trong gia đình, tôi muốn in bảng lịch giỗ cả năm ra giấy A4 với cỡ chữ to, rõ ràng để dán cạnh bàn thờ xem hàng ngày mà không cần mở điện thoại. | FR-07 (Phân hệ M06): Xuất giao diện và in bảng tổng hợp lịch giỗ cả năm theo khổ giấy A4 (`Print-Ready View`). | - Cung cấp nút "In Lịch Giỗ A4" định dạng trang theo quy định `BR07`: khổ giấy A4 dọc (`210mm x 297mm`), tự động ẩn thanh điều hướng, nút bấm và ô tìm kiếm khi gọi lệnh in (`@media print`).<br/>- Cỡ chữ nội dung từ 14pt trở lên, chữ đen/xanh đậm trên nền giấy sáng, gồm các cột: STT, Họ tên và Tôn xưng, Ngày giỗ Âm lịch, Ngày Dương lịch năm nay (Tiên thường và Chính giỗ), Phân loại giỗ, Ghi chú chuẩn bị. |
| US06 (Must): Là Người quản lý nhà thờ (`Admin`), tôi muốn phân quyền để chỉ người phụ trách mới được sửa thông tin thờ cúng gốc, còn con cháu chỉ xem, nhận việc và báo tham dự. | FR-08 (Phân hệ M06): Xác thực người dùng bằng JWT, phân quyền theo vai trò (RBAC) và quản lý danh bạ thành viên. | - Phân cấp 3 vai trò (`QD-11`):<br/>  1. `Admin` (Người quản lý nhà thờ / Trưởng họ): Có quyền thêm, sửa, ẩn hồ sơ thờ cúng, lập phả hệ, tạo sự kiện giỗ, giao việc, dự trù mâm cỗ, ghi thu chi và cấp hoặc khóa tài khoản thành viên.<br/>  2. `Member` (Thành viên dòng họ / Con cháu): Xem hồ sơ, lịch giỗ, phả hệ, nhật ký và thu chi; nhận việc chuẩn bị, đánh dấu hoàn thành việc được giao và gửi phản hồi RSVP.<br/>  3. `Guest` (Khách mời ở xa): Truy cập không cần mật khẩu qua đường dẫn chứa mã `token` định danh duy nhất để xem thông tin buổi giỗ và gửi xác nhận RSVP. |
| US07 (Should): Là Người lo việc giỗ (`Admin`), tôi muốn tạo sự kiện đám giỗ hàng năm (giỗ đơn hoặc giỗ ghép) kèm danh sách công việc chia theo giai đoạn để phân công con cháu chuẩn bị không sót việc. | FR-09 (Phân hệ M04): Khởi tạo và quản lý trạng thái Sự kiện đám giỗ hàng năm (Chính kỵ và Hiệp kỵ).<br/><br/>FR-10 (Phân hệ M04): Quản lý Checklist công việc chuẩn bị và áp dụng bộ mẫu công việc truyền thống. | - Sự kiện đơn và Giỗ ghép (`QD-07`): Cho phép gắn 1 người quá cố (`ChinhKy`) hoặc gộp nhiều người quá cố có ngày mất gần nhau vào chung một sự kiện đám giỗ (`HiepKy`). Mỗi người quá cố chỉ có tối đa 1 sự kiện giỗ chính trong cùng một năm (trừ khi cấu hình cúng cả 2 tháng nhuận).<br/>- Vòng đời trạng thái sự kiện: `Lên kế hoạch` -> `Đang chuẩn bị` -> `Đã hoàn tất` (hoặc `Tạm hoãn`/`Đã hủy`), chuyển vào lưu trữ lịch sử (`Archived`) sau khi kết thúc năm.<br/>- Checklist và mẫu việc (`QD-08`): Tạo nhanh đầu việc từ bộ mẫu truyền thống (Lau bàn thờ và đánh bóng lư đồng, Đi chợ mua hoa quả, Nấu mâm cúng Tiên thường...) hoặc sao chép từ năm trước. Chia việc theo 4 giai đoạn (`Trước giỗ`, `Tiên thường`, `Chính kỵ`, `Sau giỗ`), giao cho thành viên phụ trách và kiểm tra điều kiện `Hạn chót <= Ngày Chính giỗ`. |
| US08 (Should): Là Người lo việc giỗ (`Admin`), tôi muốn ghi nhận danh sách người dự kiến về ăn giỗ và lập thực đơn để tính số lượng mâm cúng bàn thờ và mâm tiệc đãi họ hàng. | FR-11 (Phân hệ M04): Lập bảng dự trù số lượng mâm cỗ, chi phí dự kiến và danh sách món ăn theo loại mâm.<br/><br/>FR-12 (Phân hệ M04): Quản lý danh sách khách mời, tạo đường dẫn mời riêng và thống kê phản hồi tham dự (RSVP). | - Dự trù mâm cỗ và thực đơn (`QD-09`): Nhập số lượng mâm cúng bàn thờ (bắt buộc `>= 1`), số mâm tiệc đãi khách (`>= 0`) và chi phí dự tính (`>= 0`). Danh sách món ăn phân loại theo mục đích: `Mâm cúng bàn thờ`, `Mâm tiệc khách` hoặc `Cả hai` (hiển thị gợi ý từ danh sách món ăn yêu thích lúc sinh thời của người được giỗ).<br/>- Điểm danh RSVP và tính tổng đầu người (`QD-09`): Ghi nhận 4 trạng thái phản hồi (`Chắc chắn về`, `Có thể về`, `Bận không về`, `Chưa phản hồi`), số người đi cùng (`>= 0`) và lời nhắn tưởng niệm của con cháu ở xa. Hệ thống chỉ cộng những khách có trạng thái `Chắc chắn về` (cùng số người đi kèm của họ) vào tổng số khách thực tế để gợi ý số mâm tiệc (mặc định 10 người/mâm). |
| US09 (Should): Là Người lo việc giỗ (`Admin`), tôi muốn lưu lại ghi chú rút kinh nghiệm sau khi đám giỗ kết thúc và ghi chép các khoản thu chi, đóng góp phụ giỗ để năm sau tham khảo và công khai trong họ. | FR-13 (Phân hệ M04): Ghi nhận Nhật ký kinh nghiệm sau đám giỗ và quản lý Sổ thu chi, đóng góp phụ giỗ. | - Nhật ký kinh nghiệm: Chỉ cho phép tạo hoặc sửa khi sự kiện ở trạng thái `Đang chuẩn bị` hoặc `Đã hoàn tất`. Lưu đánh giá thừa/thiếu mâm cỗ, món ăn được khen, kinh nghiệm rút ra và lời dặn cho năm sau. Khi sự kiện chuyển sang lưu trữ năm cũ (`KhoaChinhSua = TRUE`), hệ thống khóa chỉnh sửa để giữ nguyên dữ liệu lịch sử (`QD-10`).<br/>- Sổ thu chi giỗ họ: Ghi nhận các khoản `Chi phí mua sắm` (thực phẩm, hoa quả, bàn ghế...) và `Đóng góp phụ giỗ` (tiền mặt hoặc chuyển khoản), bắt buộc `Số tiền > 0`, hỗ trợ đính kèm ảnh chụp hóa đơn và tự động cộng tổng thu, tổng chi, số dư quỹ giỗ để thành viên trong họ cùng xem. |
| US10 (Should): Là Thành viên gia đình bận rộn (`Member`), tôi muốn xuất lịch giỗ sang Google Calendar / Apple Calendar (`.ics`) và nhận thông báo nhắc trước ngày giỗ để chủ động sắp xếp công việc. | FR-14 (Phân hệ M05): Xuất tập tin lịch chuẩn `.ics` (iCalendar) và gửi thông báo nhắc hẹn trước ngày Tiên thường / Chính giỗ. | - Xuất tập tin `.ics` cho từng sự kiện giỗ hoặc toàn bộ lịch giỗ trong năm, cài sẵn 2 mốc báo thức trên điện thoại: nhắc trước 3 ngày và nhắc trước 1 ngày (sáng ngày cúng Tiên thường).<br/>- Gửi thông báo nhắc lịch giỗ và nhắc hạn chót công việc chuẩn bị qua Email, kiểm tra bộ khóa `(Người nhận, Sự kiện/Công việc, Ngày nhắc)` để không gửi trùng thông báo. |

---

#### 3.2.2. Đặc tả yêu cầu phi chức năng (Non-Functional Requirements)

| User Story | Requirement | Details |
| :--- | :--- | :--- |
| US05 và US03: Là người dùng thuộc nhiều độ tuổi trong gia đình, tôi muốn giao diện phần mềm rõ chữ, dễ nhìn và dễ thao tác mà không cần kiến thức kỹ thuật. | NFR-01: Tính khả dụng và giao diện cho người lớn tuổi (Usability & Accessibility) | - Toàn bộ nhãn giao diện và thông báo dùng tiếng Việt với thuật ngữ thờ cúng Nam Bộ quen thuộc (Tiên thường, Chính kỵ, Hiệp kỵ, Tiểu tường, Đại tường, Cát kỵ).<br/>- Bảng màu ấm, độ tương phản đạt chuẩn WCAG AA (Xanh rừng đậm `#173F34`, Đỏ đất nung `#934E3C`, Vàng đồng `#C69D62`, Nền giấy `#FFFDF8`).<br/>- Cỡ chữ cơ sở trên Web từ `13.5px` đến `15px`, vùng bấm nút tối thiểu `44x44px`; bản in A4 dán bàn thờ có cỡ chữ từ `14pt` trở lên.<br/>- Người dùng tra cứu lịch giỗ và mở xem bài vị trong tối đa 3 lần bấm chuột hoặc chạm màn hình. |
| US02 và US03: Là thành viên gia đình, tôi muốn việc đổi lịch âm sang dương và mở sơ đồ phả hệ phản hồi nhanh trên cả máy tính lẫn điện thoại. | NFR-02: Hiệu năng và thời gian phản hồi (Performance) | - Hàm quy đổi ngày Âm - Dương và tính danh sách ngày giỗ cả năm cho quy mô dòng họ từ 10 đến 200 hồ sơ chạy xong trong dưới `100ms`.<br/>- Thời gian phản hồi của các REST API tra cứu danh sách, chi tiết bài vị và cây phả hệ 3 thế hệ dưới `500ms` ở điều kiện mạng bình thường.<br/>- Thời gian hiển thị nội dung đầu tiên của trang (First Contentful Paint) dưới `2.0 giây`. |
| US01, US02 và US09: Là người quản lý nhà thờ, tôi muốn ngày giỗ âm dương được tính đúng và lịch sử tổ chức qua các năm không bị xóa mất. | NFR-03: Độ tin cậy và toàn vẹn dữ liệu (Reliability & Data Integrity) | - Quy đổi lịch Âm - Dương theo đúng múi giờ Việt Nam (`UTC+07:00`), xử lý đúng tháng thiếu 29 ngày và năm nhuận.<br/>- Kiểm tra dữ liệu đầu vào ở cả hai phía (Frontend Form Validation và Backend DTO Validation) cho 11 quy định nghiệp vụ (`QD-01` đến `QD-11`).<br/>- Không dùng lệnh `DELETE` vật lý với hồ sơ người quá cố và sự kiện đám giỗ các năm trước; toàn bộ bản ghi lịch sử được giữ lại qua cơ chế xóa mềm (`DaAn`) và khóa sổ lưu trữ (`Archived`). |
| US06 và US08: Là trưởng họ, tôi muốn thông tin thờ cúng, vị trí mộ phần và sổ thu chi của gia đình chỉ hiển thị cho thành viên được phép. | NFR-04: Bảo mật và phân quyền (Security) | - Mật khẩu tài khoản người dùng được băm một chiều bằng `bcrypt` trước khi lưu vào cơ sở dữ liệu.<br/>- Xác thực phiên đăng nhập bằng `JWT (Bearer Token)` và kiểm tra vai trò người dùng qua `RolesGuard` tại mỗi API Endpoint.<br/>- Đường dẫn mời khách RSVP dùng chuỗi mã ngẫu nhiên, trong cơ sở dữ liệu chỉ lưu mã băm `SHA-256 (token_hash)` và chỉ cấp quyền xem thông tin sự kiện cùng quyền gửi phản hồi RSVP.<br/>- Truy vấn cơ sở dữ liệu qua tham số hóa của ORM để phòng chống SQL Injection và lọc ký tự đầu vào để chống XSS. |
| US03, US05 và US10: Là thành viên gia đình, tôi muốn mở hệ thống trên điện thoại khi đi xa, trên máy tính ở nhà và in ra giấy A4 trên mọi máy in. | NFR-05: Tính tương thích và khả chuyển (Compatibility & Portability) | - Giao diện Responsive tự co giãn bố cục trên màn hình điện thoại (`360px - 480px`), máy tính bảng (`768px - 1024px`) và máy tính để bàn (`>= 1280px`).<br/>- Tập tin xuất lịch tuân thủ chuẩn RFC 5545 (iCalendar `.ics`), mở được trên Google Calendar, Apple Calendar và Microsoft Outlook.<br/>- Bố cục in `@media print` khớp khổ giấy A4 dọc, không bị tràn lề hoặc cắt ngang dòng chữ. |
| Nhóm phát triển 12: Là thành viên nhóm phát triển, tôi muốn mã nguồn chia mô-đun rõ ràng và đóng gói sẵn để chạy thử nghiệm đồng nhất trên máy của cả nhóm. | NFR-06: Khả năng bảo trì và đóng gói triển khai (Maintainability & Deployability) | - Mã nguồn viết bằng TypeScript tuân thủ `coding-convention.md`, chia thành 6 mô-đun tương ứng với 6 phân hệ nghiệp vụ.<br/>- Toàn bộ hệ thống (Frontend, Backend, Database/Mock Store) đóng gói bằng `Docker Compose`, khởi chạy bằng câu lệnh `docker compose up` trên Linux, Windows và macOS. |

---

## 4. ĐẶC TẢ YÊU CẦU

### 4.1. Sơ đồ Use Case tổng quát

Sơ đồ Use Case tổng quát của hệ thống Hương Hỏa xác định ranh giới hệ thống (System Boundary), quan hệ kế thừa quyền hạn (`<<generalize>>`) giữa 3 tác nhân con người bên trái (Người quản lý nhà thờ / Trưởng họ kế thừa quyền của Thành viên dòng họ / Con cháu, và Thành viên kế thừa quyền phản hồi tham dự của Khách mời / Bà con ở xa), tác nhân hệ thống ngoài bên phải (Dịch vụ Thông báo / Email) cùng 12 Use Case (`UC-G01` đến `UC-G12`, tương ứng mã biểu mẫu `U001` đến `U012`):

![Sơ đồ Use Case Tổng quát Hệ thống Quản lý Ngày giỗ & Thờ cúng](./Use_Case_Tong_Quat.svg)

#### Bảng tổng hợp ánh xạ 12 Use Case của hệ thống

| Mã Use Case | Mã theo biểu mẫu | Tên Use Case | Tác nhân chính | Phân hệ |
| :---: | :---: | :--- | :--- | :---: |
| UC-G01 | U001 | Quản lý hồ sơ người quá cố và Phả hệ dòng tộc | Người quản lý nhà thờ (`Admin`) | M01, M03 |
| UC-G02 | U002 | Tra cứu hồ sơ người quá cố và Cây phả hệ thân tộc | Thành viên dòng họ, `Admin` | M01, M03 |
| UC-G03 | U003 | Cấu hình quy tắc lịch giỗ và Phong tục cúng kiến | Người quản lý nhà thờ (`Admin`) | M02 |
| UC-G04 | U004 | Tra cứu lịch giỗ sắp tới và Nhắc hẹn cúng giỗ | Thành viên dòng họ, `Admin`, Dịch vụ Thông báo | M02, M05, M06 |
| UC-G05 | U005 | Lên kế hoạch và Điều phối đám giỗ hàng năm | Người quản lý nhà thờ (`Admin`) | M04 |
| UC-G06 | U006 | Tiếp nhận công việc chuẩn bị và Cập nhật tiến độ | Thành viên dòng họ, `Admin`, Dịch vụ Thông báo | M04, M05 |
| UC-G07 | U007 | Lập dự trù mâm cỗ, thực đơn và Quản lý khách mời | Người quản lý nhà thờ (`Admin`) | M04 |
| UC-G08 | U008 | Đăng ký và Xác nhận tham dự đám giỗ (RSVP) | Khách mời ở xa, Thành viên dòng họ, `Admin` | M04 |
| UC-G09 | U009 | Ghi nhận nhật ký kinh nghiệm và Thu chi giỗ họ | Người quản lý nhà thờ (`Admin`) | M04 |
| UC-G10 | U010 | Xem nhật ký kinh nghiệm và Báo cáo thu chi | Thành viên dòng họ, `Admin` | M04 |
| UC-G11 | U011 | Quản trị tài khoản thành viên và Phân quyền bảo mật | Người quản lý nhà thờ (`Admin`) | M06 |
| UC-G12 | U012 | Đăng nhập và Xác thực bảo vệ dữ liệu dòng họ | Thành viên dòng họ, Người quản lý nhà thờ | M06 |

---

### 4.2. Đặc tả chi tiết các Use Case

#### 4.2.1. Đặc tả Use Case 1 (U001 / UC-G01)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U001 (Mã sơ đồ: UC-G01) |
| Tên Use Case | Quản lý hồ sơ người quá cố và Phả hệ dòng tộc |
| Tóm tắt | Cho phép Người quản lý nhà thờ (`Admin`) thêm mới, sửa thông tin bài vị, món ăn yêu thích, vị trí mộ phần, thiết lập liên kết cha/mẹ, vợ/chồng trong cây phả hệ hoặc ẩn (xóa mềm) hồ sơ người quá cố. |
| Tác nhân | Người quản lý nhà thờ / Trưởng họ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập hệ thống với vai trò `Admin` (`QD-11`) và đang ở không gian quản lý của gia đình mình. |
| Kết quả | Hồ sơ người quá cố, danh sách món ăn yêu thích và mối quan hệ phả hệ được lưu vào cơ sở dữ liệu; bậc thế hệ (`the_he`) được tính tự động từ bậc của cha/mẹ. |
| Kịch bản chính | 1. `Admin` chọn mục Sổ thờ & Phả hệ trên thanh điều hướng và bấm nút Thêm hồ sơ thờ cúng (hoặc chọn Chỉnh sửa trên một bài vị đã có).<br/>2. Hệ thống hiển thị biểu mẫu `AncestorFormModal` gồm các nhóm trường: Lý lịch và Bài vị, Ngày mất Âm - Dương, Liên kết phả hệ (Cha, Mẹ, Vợ/Chồng, Thứ bậc Nam Bộ), Món ăn yêu thích lúc sinh thời và Vị trí mộ phần.<br/>3. `Admin` nhập thông tin bắt buộc (Họ tên khai sinh, Giới tính, Ngày mất dương lịch, Ngày/Tháng mất âm lịch) và thông tin bổ sung (Tên thường gọi, Tiểu sử, Ảnh thờ, Món ăn yêu thích, Tọa độ GPS mộ phần).<br/>4. `Admin` chọn hồ sơ Cha/Mẹ (nếu đã có trong danh sách) để liên kết phả hệ.<br/>5. `Admin` bấm nút Lưu hồ sơ.<br/>6. Hệ thống kiểm tra quy tắc `QD-01` (họ tên hợp lệ, ngày mất `<=` ngày hiện tại và `>=` ngày sinh) và `QD-02` (không tự tham chiếu, không tạo vòng lặp tổ tiên, tuổi cha/mẹ lớn hơn con `>= 12` tuổi, gán `the_he = the_he_cha_me + 1`).<br/>7. Hệ thống lưu bản ghi vào bảng `NGUOI_QUA_CO`, `SO_THICH_AM_THUC` và `RELATIONS`, sau đó hiển thị thông báo đã lưu và cập nhật trang bài vị. |
| Kịch bản phụ | - 6a. Vi phạm quy tắc ngày mất (`QD-01`): Ngày mất nhập vào lớn hơn ngày hiện tại hoặc nhỏ hơn ngày sinh. Hệ thống chặn lưu, đánh dấu trường ngày mất và hiển thị câu báo lỗi cụ thể; quay lại Bước 3.<br/>- 6b. Vi phạm toàn vẹn phả hệ (`QD-02`): `Admin` chọn Cha/Mẹ tạo thành vòng lặp tổ tiên hoặc khoảng cách năm sinh cha mẹ và con nhỏ hơn 12 năm. Hệ thống từ chối liên kết, báo lỗi phả hệ và yêu cầu chọn lại ở Bước 4.<br/>- 3a. `Admin` chọn Ẩn hồ sơ (Xóa mềm theo `QD-10`): Khi `Admin` muốn ngừng hiển thị một hồ sơ, hệ thống hiển thị hộp thoại xác nhận. Sau khi `Admin` xác nhận, hệ thống đổi `trang_thai_ho_so = 'DaAn'` (không xóa bản ghi khỏi CSDL) để giữ lại lịch sử đám giỗ các năm cũ. |
| Ràng buộc phi chức năng | Thời gian kiểm tra đồ thị phả hệ và lưu dữ liệu dưới `500ms`; biểu mẫu tự động tính và điền gợi ý ngày/tháng Âm lịch khi `Admin` chọn ngày mất Dương lịch. |

---

#### 4.2.2. Đặc tả Use Case 2 (U002 / UC-G02)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U002 (Mã sơ đồ: UC-G02) |
| Tên Use Case | Tra cứu hồ sơ người quá cố và Cây phả hệ thân tộc |
| Tóm tắt | Cho phép Thành viên dòng họ và `Admin` tìm kiếm, lọc danh sách người được thờ cúng, xem trang Bài vị số, mở bản đồ vị trí mộ phần và xem sơ đồ quan hệ gia đình trong phạm vi 3 thế hệ. |
| Tác nhân | Thành viên dòng họ / Con cháu (`Member`), Người quản lý nhà thờ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập hệ thống; trong cơ sở dữ liệu gia đình đã có ít nhất một hồ sơ người quá cố ở trạng thái `DangThoCung`. |
| Kết quả | Người dùng xem được thông tin chi tiết của người đã khuất, biết vai vế thứ bậc, món ăn lúc sinh thời và đường đi đến mộ phần. |
| Kịch bản chính | 1. Thành viên mở mục Hồ sơ thờ cúng hoặc Cây phả hệ 3 thế hệ.<br/>2. Hệ thống tải và hiển thị danh sách các thẻ bài vị người quá cố (gồm ảnh chân dung thờ, họ tên, tôn xưng, đời thứ, ngày giỗ âm lịch và nhãn phân loại giỗ).<br/>3. Thành viên nhập từ khóa vào ô tìm kiếm (theo họ tên hoặc tôn xưng như Bác Hai, Cố Thượng) hoặc lọc theo Thế hệ (Đời 1, Đời 2, Đời 3).<br/>4. Hệ thống lọc danh sách theo điều kiện và hiển thị kết quả.<br/>5. Thành viên bấm chọn một hồ sơ để mở trang Bài vị số (`AncestorDetailPage`).<br/>6. Hệ thống hiển thị trang chi tiết gồm: Bài vị, Tiểu sử và Ký ức, Danh sách món ăn yêu thích lúc sinh thời, Thông tin nghĩa trang kèm nút Mở bản đồ chỉ đường (GPS) và Khung định vị quan hệ 3 thế hệ (Bậc trên: Cha/Mẹ; Bậc ngang: Vợ/Chồng và Anh/Chị/Em thứ mấy; Bậc dưới: Con cái). |
| Kịch bản phụ | - 4a. Không tìm thấy hồ sơ khớp từ khóa: Hệ thống hiển thị thông báo không tìm thấy hồ sơ phù hợp và nút Xóa bộ lọc để quay lại danh sách đầy đủ.<br/>- 6a. Chuyển góc nhìn phả hệ: Khi người dùng bấm vào thẻ của một người thân trong khung 3 thế hệ (ví dụ bấm vào người Cha hoặc người Con), hệ thống đổi trung tâm sơ đồ 3 thế hệ sang người vừa chọn. |
| Ràng buộc phi chức năng | Phạm vi hiển thị cây phả hệ giới hạn ở 3 thế hệ xung quanh đương sự (`BR05`) để không tràn màn hình điện thoại; chỉ hiển thị các hồ sơ có `trang_thai_ho_so = 'DangThoCung'`. |

---

#### 4.2.3. Đặc tả Use Case 3 (U003 / UC-G03)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U003 (Mã sơ đồ: UC-G03) |
| Tên Use Case | Cấu hình quy tắc lịch giỗ và Phong tục cúng kiến |
| Tóm tắt | Cho phép `Admin` chọn quy tắc cúng giỗ khi gặp năm nhuận âm lịch, đặt giờ cúng Tiên thường / Chính giỗ mặc định và kiểm tra kết quả quy đổi ngày giỗ Âm - Dương của các hồ sơ thờ cúng qua từng năm. |
| Tác nhân | Người quản lý nhà thờ / Trưởng họ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập với quyền `Admin`; hồ sơ người quá cố đã có ngày và tháng mất Âm lịch. |
| Kết quả | Quy tắc xử lý năm nhuận (`quy_tac_nam_nhuan`) và giờ cúng Tiên thường/Chính giỗ được lưu vào cấu hình, dùng để tính ngày giỗ Dương lịch cho các năm tiếp theo. |
| Kịch bản chính | 1. `Admin` mở mục Lịch giỗ Âm - Dương và chọn Cấu hình quy tắc lịch & Phong tục.<br/>2. Hệ thống hiển thị bảng cấu hình quy tắc lịch pháp cho các hồ sơ trong dòng họ.<br/>3. Với người mất vào tháng nhuận âm lịch (`QD-04`), `Admin` chọn 1 trong 3 quy tắc gia đình áp dụng: `ThangChinh` (cúng vào tháng chính), `ThangNhuan` (cúng đúng tháng nhuận khi năm có nhuận) hoặc `CaHaiThang` (cúng nhỏ tháng đầu, làm đám chính tháng sau).<br/>4. `Admin` nhập khung giờ mặc định cho lễ cúng Tiên thường (chiều hôm trước, mặc định `16:00`) và Chính giỗ (trưa ngày chính kỵ, mặc định `10:30`).<br/>5. `Admin` bấm Lưu cấu hình & Tính lại lịch năm.<br/>6. Hệ thống chạy hàm quy đổi lịch Hồ Ngọc Đức để tính lại toàn bộ ngày Chính giỗ Dương lịch, tự động lùi ngày 30 về 29 nếu gặp tháng thiếu (`QD-03`), gán ngày Tiên thường bằng `Ngày Chính giỗ - 1` (`QD-05`) và gắn nhãn loại giỗ Tiểu tường / Đại tường / Cát kỵ (`QD-06`). |
| Kịch bản phụ | - 6a. Năm khảo sát không có tháng nhuận trùng với tháng mất: Nếu hồ sơ đặt `ThangNhuan` nhưng năm dương lịch đang xét không nhuận tháng đó, hệ thống tính ngày giỗ theo tháng âm lịch chính và kèm ghi chú giải thích. |
| Ràng buộc phi chức năng | Phép tính đổi lịch chạy tại tầng `Service` phía Backend, thời gian tính lại toàn bộ lịch năm dưới `100ms`. |

---

#### 4.2.4. Đặc tả Use Case 4 (U004 / UC-G04)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U004 (Mã sơ đồ: UC-G04) |
| Tên Use Case | Tra cứu lịch giỗ sắp tới và Nhắc hẹn cúng giỗ |
| Tóm tắt | Hiển thị bảng lịch giỗ cả năm, đếm ngược các ngày giỗ trong 30 đến 60 ngày tới, xuất tập tin `.ics` vào lịch điện thoại, gửi thông báo nhắc hẹn và xuất Bản in Lịch giỗ A4 chữ to dán cạnh bàn thờ. |
| Tác nhân | Thành viên dòng họ (`Member`), Người quản lý nhà thờ (`Admin`), Dịch vụ Thông báo / Email (`Secondary Actor`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập vào hệ thống; dữ liệu ngày giỗ âm lịch của người quá cố đã được nhập. |
| Kết quả | Người dùng xem được ngày âm/dương của các đám giỗ sắp tới, tải được tập tin `.ics` về điện thoại, nhận thông báo nhắc trước giỗ hoặc in được tờ lịch A4 dán tại nhà thờ. |
| Kịch bản chính | 1. Người dùng mở Trang chủ (Dashboard) hoặc mục Lịch giỗ Âm - Dương.<br/>2. Hệ thống hiển thị khung Đếm ngược (Countdown) các đám giỗ trong 30 đến 60 ngày tới và bảng tổng hợp lịch giỗ của năm đang chọn (mặc định năm `2026`).<br/>3. Người dùng có thể đổi năm khảo sát (ví dụ xem lịch năm `2027`, `2028`) để tra ngày dương lịch tương ứng.<br/>4. Khi người dùng bấm nút Đồng bộ Lịch (`.ics`), hệ thống tạo tập tin chuẩn iCalendar chứa lịch Tiên thường và Chính giỗ kèm báo thức nhắc trước 3 ngày và 1 ngày.<br/>5. Khi người dùng bấm nút In Lịch Giỗ A4 Dán Bàn Thờ, hệ thống chuyển sang chế độ trang in A4 chữ lớn (`>= 14pt`) và mở hộp thoại in/xuất PDF của trình duyệt.<br/>6. Hàng ngày, hệ thống kiểm tra các đám giỗ cách ngày hiện tại 7 ngày, 3 ngày và 1 ngày (ngày Tiên thường) để gửi email nhắc hẹn qua Dịch vụ Thông báo. |
| Kịch bản phụ | - 6a. Chống gửi thông báo trùng: Trước khi gửi nhắc hẹn, hệ thống kiểm tra bảng `NOTIFICATIONS` theo bộ khóa `(user_id, event_id, remind_on)`. Nếu đã có bản ghi gửi trong ngày đó thì bỏ qua.<br/>- 6b. Lỗi kết nối dịch vụ Email: Hệ thống ghi lỗi vào log máy chủ và vẫn hiển thị thông báo nhắc việc trên trang chủ khi người dùng đăng nhập. |
| Ràng buộc phi chức năng | Bản in A4 tuân thủ quy định `BR07` (`@media print` vừa khổ A4, ẩn thanh điều hướng web, cỡ chữ từ `14pt` trở lên). |

---

#### 4.2.5. Đặc tả Use Case 5 (U005 / UC-G05)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U005 (Mã sơ đồ: UC-G05) |
| Tên Use Case | Lên kế hoạch và Điều phối đám giỗ hàng năm |
| Tóm tắt | Cho phép `Admin` tạo Sự kiện đám giỗ cho năm hiện tại (cúng đơn 1 người hoặc cúng gộp Hiệp kỵ nhiều người), đặt thời gian/địa điểm, tạo danh sách công việc chuẩn bị (Checklist) từ mẫu có sẵn và giao việc cho các thành viên trong họ. |
| Tác nhân | Người quản lý nhà thờ / Trưởng họ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập với quyền `Admin`; hồ sơ của người quá cố cần tổ chức giỗ đã có trong hệ thống. |
| Kết quả | Sự kiện đám giỗ năm nay được lưu cùng danh sách đầu việc chuẩn bị có hạn chót và người phụ trách. |
| Kịch bản chính | 1. `Admin` chọn mục Điều phối Đám giỗ và bấm Tạo kế hoạch đám giỗ mới.<br/>2. `Admin` chọn người quá cố chính (`ChinhKy`) cho buổi giỗ; nếu gia đình làm giỗ gộp (`QD-07`), `Admin` chọn thêm các vị tiền nhân cúng chung (`HiepKy`) và nhập ghi chú Hiệp kỵ.<br/>3. Hệ thống tự động điền Ngày Chính giỗ (Dương lịch), Ngày Tiên thường (`= Chính giỗ - 1`), giờ cúng mặc định, địa điểm (mặc định Nhà thờ tổ) và nhãn loại giỗ (Tiểu tường / Đại tường / Cát kỵ).<br/>4. `Admin` chuyển sang thẻ Checklist Công việc và bấm Áp dụng mẫu việc truyền thống (hoặc Sao chép việc từ năm ngoái).<br/>5. Hệ thống tạo danh sách đầu việc theo 4 giai đoạn (Trước giỗ, Chiều Tiên thường, Sáng Chính kỵ, Sau giỗ) và tính hạn chót (`han_chot`) dựa trên số ngày trước giỗ.<br/>6. `Admin` sửa chi tiết đầu việc, chọn thành viên gia đình phụ trách (`assignee`) và bấm Lưu kế hoạch.<br/>7. Hệ thống kiểm tra ràng buộc `QD-07` (đơn nhất sự kiện năm) và `QD-08` (`han_chot <= ngay_chinh_gio_duong`), lưu vào các bảng `SU_KIEN_DAM_GIO`, `SU_KIEN_NGUOI_QUA_CO`, `CONG_VIEC_CHUAN_BI` và đổi trạng thái sự kiện sang `Đang chuẩn bị`. |
| Kịch bản phụ | - 7a. Trùng sự kiện đám giỗ trong cùng năm (`QD-07`): Người quá cố đã có một sự kiện đám giỗ chính trong năm đó. Hệ thống hiển thị cảnh báo và mở sự kiện đã tạo thay vì tạo bản ghi trùng.<br/>- 7b. Hạn chót công việc trễ hơn ngày Chính giỗ (`QD-08`): `Admin` nhập hạn chót của một việc chuẩn bị sau ngày diễn ra đám giỗ. Hệ thống báo lỗi và yêu cầu chọn lại ngày hạn chót `<=` ngày Chính giỗ. |
| Ràng buộc phi chức năng | Chức năng nạp bộ công việc mẫu giúp `Admin` tạo danh sách 10 đến 15 đầu việc chuẩn bị mà không phải gõ lại từng mục hàng năm. |

---

#### 4.2.6. Đặc tả Use Case 6 (U006 / UC-G06)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U006 (Mã sơ đồ: UC-G06) |
| Tên Use Case | Tiếp nhận công việc chuẩn bị và Cập nhật tiến độ |
| Tóm tắt | Cho phép Thành viên dòng họ xem danh sách công việc chuẩn bị của đám giỗ, nhận các đầu việc còn trống người phụ trách và đánh dấu hoàn thành hoặc ghi chú tiến độ. |
| Tác nhân | Thành viên dòng họ / Con cháu (`Member`), Người quản lý nhà thờ (`Admin`), Dịch vụ Thông báo (`Secondary Actor`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập hệ thống; sự kiện đám giỗ đang ở trạng thái `Lên kế hoạch` hoặc `Đang chuẩn bị`. |
| Kết quả | Trạng thái công việc (`Chưa làm`, `Đang làm`, `Đã hoàn thành`), người nhận việc và ghi chú tiến độ được cập nhật để cả gia đình theo dõi. |
| Kịch bản chính | 1. Thành viên mở không gian của sự kiện đám giỗ sắp tới và chọn thẻ Checklist Công việc.<br/>2. Hệ thống hiển thị danh sách công việc chia theo 4 giai đoạn (Trước giỗ, Chiều Tiên thường, Sáng Chính kỵ, Sau giỗ) cùng thanh phần trăm tiến độ chung.<br/>3. Với công việc chung chưa có người nhận (`assignee = NULL`), thành viên bấm nút Tôi nhận việc này; hệ thống gán mã thành viên đó vào đầu việc.<br/>4. Khi làm xong việc được giao (ví dụ: Đã đặt 4 con vịt xiêm và hoa huệ trắng), thành viên tích chọn Hoàn thành (`DaHoanThanh`) và nhập ghi chú tiến độ.<br/>5. Hệ thống lưu thời điểm hoàn thành (`ngay_hoan_thanh`) và tính lại tỷ lệ phần trăm hoàn thành của đám giỗ. |
| Kịch bản phụ | - 4a. Thành viên báo bận không kịp thực hiện: Thành viên nhập lý do vào ô ghi chú và bấm Xin đổi người phụ trách; hệ thống gửi thông báo cho `Admin` để giao cho thành viên khác.<br/>- 1a. Sự kiện đám giỗ đã đóng (`Đã hoàn tất` hoặc `Archived`): Hệ thống khóa các ô đánh dấu công việc ở chế độ chỉ đọc (`QD-10`). |
| Ràng buộc phi chức năng | Các ô tích hoàn thành công việc trên giao diện di động có kích thước vùng chạm tối thiểu `44x44px` để dễ bấm khi đi chợ hoặc làm việc tại nhà thờ. |

---

#### 4.2.7. Đặc tả Use Case 7 (U007 / UC-G07)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U007 (Mã sơ đồ: UC-G07) |
| Tên Use Case | Lập dự trù mâm cỗ, thực đơn và Quản lý khách mời |
| Tóm tắt | Cho phép `Admin` dự trù số lượng mâm cúng bàn thờ, số mâm tiệc đãi khách, chi phí đi chợ dự kiến, lên thực đơn món ăn (kèm gợi ý món yêu thích của người quá cố) và tạo danh sách khách mời kèm đường dẫn RSVP. |
| Tác nhân | Người quản lý nhà thờ / Trưởng họ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập với quyền `Admin`; sự kiện đám giỗ đã được tạo trong hệ thống. |
| Kết quả | Bảng dự trù mâm cỗ (`DU_TRU_MAM_CO`), chi tiết thực đơn (`CHI_TIET_THUC_DON`) và danh sách khách mời kèm đường dẫn mời riêng (`KHACH_MOI_THAM_DU`) được lưu vào cơ sở dữ liệu. |
| Kịch bản chính | 1. Trong không gian điều phối sự kiện đám giỗ, `Admin` chọn thẻ Mâm cỗ & Thực đơn.<br/>2. Hệ thống hiển thị khung gợi ý Món ăn yêu thích lúc sinh thời lấy từ hồ sơ người quá cố được cúng trong sự kiện.<br/>3. `Admin` nhập số lượng Mâm cúng bàn thờ (`>= 1`), số Mâm tiệc đãi khách (`>= 0`, đối chiếu với tổng số người đã xác nhận Chắc chắn về) và Chi phí dự tính (`>= 0`).<br/>4. `Admin` thêm các món ăn vào thực đơn, chọn mục đích phục vụ (`Mâm cúng bàn thờ`, `Mâm tiệc khách` hoặc `Cả hai`) và nhập định lượng nguyên liệu cần mua.<br/>5. `Admin` chuyển sang thẻ Khách mời & Điểm danh (RSVP), chọn các thành viên trong họ hoặc thêm tên khách mời ở xa vào danh sách mời.<br/>6. Hệ thống sinh mã đường dẫn mời riêng (`ma_link_moi`) cho từng khách và lưu dữ liệu sau khi kiểm tra quy định `QD-09`. |
| Kịch bản phụ | - 3a. Vi phạm số lượng mâm cúng hoặc chi phí (`QD-09`): `Admin` nhập số mâm cúng `< 1`, số mâm tiệc `< 0` hoặc chi phí âm. Hệ thống chặn lưu và hiển thị thông báo yêu cầu số mâm cúng tối thiểu là 1 và chi phí không âm.<br/>- 4a. Thêm nhanh món ăn từ sở thích người quá cố: `Admin` bấm nút Đưa vào mâm cúng bên cạnh món yêu thích của cụ; hệ thống thêm món đó vào danh sách `Mâm cúng bàn thờ`. |
| Ràng buộc phi chức năng | Hệ thống tự động tính số mâm tiệc gợi ý theo công thức `ceil(Tổng người Chắc chắn về / 10)` mỗi khi có khách cập nhật phản hồi RSVP. |

---

#### 4.2.8. Đặc tả Use Case 8 (U008 / UC-G08)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U008 (Mã sơ đồ: UC-G08) |
| Tên Use Case | Đăng ký và Xác nhận tham dự đám giỗ (RSVP) |
| Tóm tắt | Cho phép Khách mời (bà con ở xa truy cập qua đường dẫn mời không cần đăng nhập) và Thành viên dòng họ phản hồi việc về dự đám giỗ, nhập số người thân đi cùng và gửi lời nhắn tưởng niệm. |
| Tác nhân | Khách mời / Bà con ở xa (`Guest`), Thành viên dòng họ (`Member`), Người quản lý nhà thờ (`Admin`) |
| Điều kiện tiên quyết | Sự kiện đám giỗ đang mở nhận phản hồi (`Lên kế hoạch` hoặc `Đang chuẩn bị`); Khách mời có đường dẫn `/rsvp/:token` hợp lệ hoặc Thành viên đã đăng nhập hệ thống. |
| Kết quả | Trạng thái tham dự (`trang_thai_rsvp`), số người đi cùng (`so_nguoi_di_cung`) và lời nhắn tưởng niệm được lưu lại; tổng số khách dự kiến của đám giỗ được tính lại theo `QD-09`. |
| Kịch bản chính | 1. Khách mời bấm vào đường dẫn thiệp báo ngày giỗ nhận qua Zalo/tin nhắn (hoặc Thành viên bấm nút Báo về dự giỗ trên ứng dụng).<br/>2. Hệ thống kiểm tra mã `token` (hoặc phiên đăng nhập) và hiển thị trang Thiệp báo lễ giỗ gồm: Tên người được tưởng nhớ, Ngày giờ cúng Tiên thường và Chính giỗ, Địa điểm tổ chức và Lời nhắn của gia đình.<br/>3. Tác nhân chọn 1 trong 3 trạng thái phản hồi: Chắc chắn về (`ChacChanVe`), Có thể về (`CoTheVe`) hoặc Bận không về được (`BanKhongVe`).<br/>4. Nếu chọn `ChacChanVe`, tác nhân nhập thêm Số người đi cùng (vợ/chồng, con nhỏ đi kèm, mặc định `0`).<br/>5. Tác nhân nhập Lời nhắn tưởng niệm (tùy chọn, dành cho con cháu ở xa gửi lời thắp hương) và bấm Gửi xác nhận.<br/>6. Hệ thống kiểm tra `so_nguoi_di_cung >= 0`, lưu thời điểm xác nhận và cộng số người của phản hồi `ChacChanVe` vào tổng số khách chính thức cho nhà bếp (`QD-09`). |
| Kịch bản phụ | - 2a. Mã đường dẫn mời (`token`) không tồn tại hoặc sự kiện đã kết thúc: Hệ thống hiển thị thông báo sự kiện đã kết thúc hoặc đường dẫn không hợp lệ, đề nghị liên hệ người phụ trách nhà thờ.<br/>- 6a. Khách chọn `Có thể về` hoặc `Bận không về được` (`QD-09`): Hệ thống lưu trạng thái phản hồi và lời nhắn tưởng niệm nhưng không cộng số người này vào tổng số khách tính mâm cỗ. |
| Ràng buộc phi chức năng | Trang RSVP mở qua đường dẫn mời không yêu cầu tạo tài khoản hay mật khẩu (`QD-11`), thời gian tải trang trên điện thoại dưới `1.5 giây`. |

---

#### 4.2.9. Đặc tả Use Case 9 (U009 / UC-G09)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U009 (Mã sơ đồ: UC-G09) |
| Tên Use Case | Ghi nhận nhật ký kinh nghiệm và Thu chi giỗ họ |
| Tóm tắt | Cho phép `Admin` ghi lại bài học kinh nghiệm sau mỗi mùa giỗ (đánh giá thừa/thiếu mâm cỗ, món ăn được khen, lời dặn cho năm sau) và nhập các khoản chi mua sắm cũng như tiền con cháu đóng góp phụ giỗ. |
| Tác nhân | Người quản lý nhà thờ / Trưởng họ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập với quyền `Admin`; sự kiện đám giỗ đang ở trạng thái `Đang chuẩn bị` hoặc `Đã hoàn tất`. |
| Kết quả | Bản ghi nhật ký kinh nghiệm (`NHAT_KY_KINH_NGHIEM`) và các phiếu thu/chi (`KHOAN_THU_CHI`) được lưu vào cơ sở dữ liệu, tự động cộng tổng thu, tổng chi và số dư quỹ giỗ. |
| Kịch bản chính | 1. `Admin` mở sự kiện đám giỗ và chọn thẻ Sổ tay Kinh nghiệm & Thu chi.<br/>2. Ghi nhận thu chi: `Admin` bấm Thêm khoản Thu / Chi, chọn loại giao dịch (`Chi phí mua sắm` hoặc `Đóng góp phụ giỗ`), chọn danh mục (Thực phẩm, Hoa quả, Bàn ghế, Tiền phụ giỗ), nhập tên khoản tiền, số tiền thực tế (`> 0`), người thực hiện, hình thức (`Tiền mặt` hoặc `Chuyển khoản`) và đính kèm ảnh chụp hóa đơn (nếu có).<br/>3. Hệ thống kiểm tra `so_tien > 0`, lưu vào bảng `KHOAN_THU_CHI` và tính lại Tổng thu, Tổng chi, Số dư quỹ giỗ.<br/>4. Ghi nhận nhật ký kinh nghiệm: Sau khi lễ giỗ hoàn tất, `Admin` nhập đánh giá số mâm cỗ (vừa đủ hay thừa/thiếu), các món ăn được khen, kinh nghiệm đi chợ/nấu nướng và lời dặn cho năm sau.<br/>5. `Admin` bấm Lưu nhật ký (và có thể chọn Khóa sổ lưu trữ năm khi kết thúc mùa giỗ).<br/>6. Hệ thống lưu bản ghi vào bảng `NHAT_KY_KINH_NGHIEM` và giữ nguyên dữ liệu lịch sử theo quy định `QD-10`. |
| Kịch bản phụ | - 3a. Nhập số tiền `<= 0`: Hệ thống chặn lưu và hiển thị thông báo yêu cầu số tiền giao dịch thu/chi phải lớn hơn 0 VNĐ.<br/>- 5a. Sự kiện đã khóa lưu trữ năm cũ (`khoa_chinh_sua = TRUE` theo `QD-10`): Hệ thống chặn mọi thao tác sửa hoặc xóa nhật ký và phiếu thu chi của năm cũ. |
| Ràng buộc phi chức năng | Các cột số tiền dùng kiểu số nguyên/thập phân chính xác (`NUMERIC(14,0)`), không làm tròn sai số liệu thu chi. |

---

#### 4.2.10. Đặc tả Use Case 10 (U010 / UC-G10)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U010 (Mã sơ đồ: UC-G10) |
| Tên Use Case | Xem nhật ký kinh nghiệm và Báo cáo thu chi |
| Tóm tắt | Cho phép Thành viên dòng họ và `Admin` xem lại sổ tay kinh nghiệm tổ chức của các mùa giỗ trước cùng bảng tổng hợp thu chi, danh sách đóng góp phụ giỗ và ảnh chụp hóa đơn. |
| Tác nhân | Thành viên dòng họ / Con cháu (`Member`), Người quản lý nhà thờ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập hệ thống và thuộc gia đình/dòng họ đó. |
| Kết quả | Thành viên xem được báo cáo thu chi công khai của đám giỗ và các ghi chú rút kinh nghiệm từ những năm trước. |
| Kịch bản chính | 1. Thành viên mở mục Sổ tay Ký ức & Kinh nghiệm hoặc chọn thẻ Thu chi & Nhật ký trong một sự kiện đám giỗ.<br/>2. Hệ thống hiển thị danh sách nhật ký các mùa giỗ theo từng năm và bảng tổng hợp tài chính của sự kiện đang chọn (Tổng tiền phụ giỗ thu vào, Tổng chi phí mua sắm, Số dư quỹ giỗ).<br/>3. Thành viên xem chi tiết từng khoản thu/chi và bấm vào liên kết chứng từ để xem ảnh chụp hóa đơn đi chợ hoặc biên lai chuyển khoản.<br/>4. Thành viên đọc mục Dặn dò cho năm sau của mùa giỗ năm ngoái để chuẩn bị cho đám giỗ năm nay. |
| Kịch bản phụ | - 2a. Sự kiện chưa có phát sinh thu chi hoặc nhật ký: Hệ thống hiển thị dòng thông báo chưa có ghi chép thu chi hoặc nhật ký cho mùa giỗ này. |
| Ràng buộc phi chức năng | Dữ liệu tài chính và nhật ký chỉ hiển thị cho thành viên đã đăng nhập thuộc đúng gia đình (`family_id`), không hiển thị công khai ra ngoài (`QD-11`). |

---

#### 4.2.11. Đặc tả Use Case 11 (U011 / UC-G11)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U011 (Mã sơ đồ: UC-G11) |
| Tên Use Case | Quản trị tài khoản thành viên và Phân quyền bảo mật |
| Tóm tắt | Cho phép `Admin` quản lý danh bạ tài khoản con cháu trong dòng họ, thêm thành viên mới, cấp hoặc đổi vai trò (`Admin` / `ThanhVien`) và tạm khóa tài khoản khi cần. |
| Tác nhân | Người quản lý nhà thờ / Trưởng họ (`Admin`) |
| Điều kiện tiên quyết | Tác nhân đã đăng nhập hệ thống với vai trò `Admin` (`QD-11`). |
| Kết quả | Danh sách tài khoản thành viên dòng họ và quyền truy cập trong bảng `THANH_VIEN` (`users` / `members`) được cập nhật. |
| Kịch bản chính | 1. `Admin` mở mục Thành viên & Phân quyền trên thanh điều hướng.<br/>2. Hệ thống hiển thị danh sách thành viên trong gia đình gồm: Họ tên, Tên đăng nhập, Số điện thoại, Email, Vai trò hiện tại (`Admin` hoặc `ThanhVien`) và Trạng thái (`KichHoat` / `Khoa`).<br/>3. Để thêm con cháu vào hệ thống, `Admin` bấm Thêm thành viên, nhập Họ tên, Số điện thoại (10 chữ số, duy nhất), Tên đăng nhập, Mật khẩu khởi tạo và chọn Vai trò.<br/>4. Để đổi quyền hạn (ví dụ giao thêm quyền quản lý nhà thờ cho người kế cận), `Admin` chọn thành viên và đổi vai trò sang `Admin` (hoặc `ThanhVien`).<br/>5. `Admin` bấm Lưu thay đổi.<br/>6. Hệ thống kiểm tra tính duy nhất của số điện thoại và tên đăng nhập, băm mật khẩu khởi tạo bằng `bcrypt` và lưu vào cơ sở dữ liệu. |
| Kịch bản phụ | - 6a. Trùng số điện thoại hoặc tên đăng nhập: Hệ thống báo lỗi số điện thoại hoặc tên đăng nhập đã tồn tại trong danh bạ gia đình và yêu cầu nhập lại.<br/>- 4a. Ràng buộc an toàn quản trị: Hệ thống chặn thao tác tự hạ quyền hoặc tự khóa tài khoản nếu người đó đang là `Admin` duy nhất của gia đình. |
| Ràng buộc phi chức năng | Thay đổi về phân quyền được kiểm tra ngay ở lần gọi API kế tiếp thông qua `RolesGuard`. |

---

#### 4.2.12. Đặc tả Use Case 12 (U012 / UC-G12)

| Hạng mục | Nội dung đặc tả |
| :--- | :--- |
| Use case ID | U012 (Mã sơ đồ: UC-G12) |
| Tên Use Case | Đăng nhập và Xác thực bảo vệ dữ liệu dòng họ |
| Tóm tắt | Xác thực danh tính người dùng qua tên đăng nhập/số điện thoại và mật khẩu, cấp mã phiên làm việc JWT và mở không gian gia đình theo đúng phân quyền. |
| Tác nhân | Thành viên dòng họ (`Member`), Người quản lý nhà thờ (`Admin`) |
| Điều kiện tiên quyết | Người dùng đã có tài khoản ở trạng thái `KichHoat` trong hệ thống. |
| Kết quả | Người dùng đăng nhập thành công, nhận được `accessToken (JWT)` và vào giao diện hệ thống với các chức năng tương ứng vai trò của mình. |
| Kịch bản chính | 1. Người dùng mở ứng dụng Web Hương Hỏa, hệ thống hiển thị màn hình Đăng nhập không gian gia đình.<br/>2. Người dùng nhập Tên đăng nhập (hoặc Số điện thoại) và Mật khẩu, sau đó bấm nút Đăng nhập.<br/>3. Hệ thống kiểm tra định dạng đầu vào, tìm tài khoản trong bảng `THANH_VIEN` và đối chiếu chuỗi băm mật khẩu (`mat_khau_hash`).<br/>4. Khi mật khẩu khớp và trạng thái tài khoản là `KichHoat`, hệ thống tạo JWT Token chứa `(user_id, family_id, role)` và gửi về trình duyệt.<br/>5. Hệ thống chuyển người dùng vào màn hình Tổng quan gia đình (Dashboard) và hiển thị các nút thao tác theo đúng vai trò (`Admin` có nút thêm/sửa/ẩn; `Member` ở chế độ tra cứu, nhận việc và RSVP). |
| Kịch bản phụ | - 3a. Sai tên đăng nhập hoặc mật khẩu: Hệ thống trả về câu báo lỗi chung "Tên đăng nhập hoặc mật khẩu không chính xác" và cho phép nhập lại.<br/>- 4a. Tài khoản đang bị khóa (`trang_thai = 'Khoa'`): Hệ thống từ chối cấp phiên và báo tài khoản đang tạm khóa, đề nghị liên hệ Người quản lý nhà thờ.<br/>- 5a. Đăng xuất: Khi người dùng bấm Đăng xuất, hệ thống xóa JWT Token khỏi trình duyệt và quay về màn hình đăng nhập. |
| Ràng buộc phi chức năng | Trường mật khẩu ẩn ký tự khi gõ (có nút bật/tắt hiển thị) và thời gian xác thực dưới `300ms`. |

---

## 5. BẢN MẪU (PROTOTYPE)

Nhóm 12 đã xây dựng bản mẫu giao diện tương tác đầy đủ trong tập tin [`prototype.html`](./prototype.html) đồng bộ với lược đồ dữ liệu 12 bảng (`S0-12.md`, `S1-01.html`) và 12 kịch bản kiểm chứng Use Case (`U001` đến `U012` / `G01` đến `G12`). Bố cục giao diện gồm thanh điều hướng bên trái (Sidebar) màu đất nung ấm áp, thanh tiêu đề trên cùng hiển thị song hành ngày Dương lịch và ngày Âm lịch, ngăn kéo kiểm chứng nhanh 12 Use Case và 10 thẻ điều hướng nghiệp vụ gom thành 6 cụm màn hình chính:

### 5.1. Màn hình 1: Tổng quan Gia đình và Đếm ngược Ngày giỗ (Tab `Tổng quan` - Dashboard)

![Màn hình 1 - Tổng quan gia đình (Tab Tổng quan)](./assets/prototype/01_dashboard.png)

### 5.2. Màn hình 2: Sổ thờ Bài vị, Hồ sơ Người thân và Cây Phả hệ (Tab `Gia phả & Người thân` - Phân hệ M01, M03)

![Màn hình 2 - Cây Gia Phả Tương Tác & Hồ sơ Người thân (Tab Gia phả & Người thân)](./assets/prototype/02_people.png)

### 5.3. Màn hình 3: Lịch giỗ Âm - Dương, Quy tắc Năm nhuận / Tháng thiếu và Kỵ nhật (Tab `Lịch giỗ & Âm lịch` - Phân hệ M02, M05, M06)

![Màn hình 3 - Lịch giỗ Âm - Dương & Kỵ nhật (Tab Lịch giỗ & Âm lịch)](./assets/prototype/03_calendar.png)

### 5.4. Màn hình 4: Quản lý Sự kiện Lễ giỗ (Đơn / Giỗ gộp) và Checklist 4 Kỳ Phong tục (Tab `Lễ giỗ & Sự kiện` và `Việc chuẩn bị 4 kỳ` - Phân hệ M04)

![Màn hình 4a - Danh sách các kỳ giỗ theo năm & Giỗ gộp (Tab Lễ giỗ & Sự kiện)](./assets/prototype/04_events.png)

![Màn hình 4b - Kế hoạch chuẩn bị 4 kỳ phong tục (Tab Việc chuẩn bị 4 kỳ)](./assets/prototype/05_tasks.png)

### 5.5. Màn hình 5: Dự trù Mâm cỗ, Thực đơn và Thiệp mời RSVP Điện tử (Tab `Mâm cỗ & Thực đơn` và `Khách mời & RSVP` - Phân hệ M04)

![Màn hình 5a - Kế hoạch Mâm cỗ & Thực đơn truyền thống (Tab Mâm cỗ & Thực đơn)](./assets/prototype/06_dishes.png)

![Màn hình 5b - Danh sách Khách mời & Thiệp mời RSVP (Tab Khách mời & RSVP)](./assets/prototype/07_guests.png)

### 5.6. Màn hình 6: Sổ Thu - Chi Họ tộc, Nhật ký Dặn dò Năm sau và Quản lý Thành viên (Tab `Sổ Thu - Chi họ`, `Nhật ký & Ký ức`, `Gia đình & Thành viên` - Phân hệ M04, M06)

![Màn hình 6a - Sổ Thu - Chi họ tộc minh bạch (Tab Sổ Thu - Chi họ)](./assets/prototype/08_finance.png)

![Màn hình 6b - Nhật ký & Ký ức gia đình (Tab Nhật ký & Ký ức)](./assets/prototype/09_memories.png)

![Màn hình 6c - Quản lý Gia đình & Phân quyền Thành viên (Tab Gia đình & Thành viên)](./assets/prototype/10_family.png)
