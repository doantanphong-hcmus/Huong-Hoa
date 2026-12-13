> **[ACADEMIC COURSE REPORT - NOT CODE SSOT]**
> **[ARCHIVED - DO NOT USE AS CURRENT SPEC]**
> Báo cáo thiết kế học phần Nhập môn Công nghệ Phần mềm (NMCNPM). Tham chiếu các module/framework giả định không tồn tại trong code thật; không dùng làm đặc tả kỹ thuật. Xem SSOT tại [docs/README.md](../../README.md).

# TÀI LIỆU THIẾT KẾ (DESIGN REPORT)

Môn học: Nhập môn Công nghệ Phần mềm (Lớp 24_3)  
Đề tài: Hệ thống Web hỗ trợ quản lý ngày giỗ và lưu giữ thông tin thờ cúng gia đình (Hương Hỏa)  
Đơn vị: Bộ môn Công nghệ Phần mềm, Khoa Công nghệ Thông tin, Trường Đại học Khoa học Tự nhiên, ĐHQG-HCM  
Giảng viên hướng dẫn: ThS. Ngô Ngọc Đăng Khoa  
Nhóm thực hiện: Nhóm 12  

## MỤC LỤC

- [Các nội dung chính](#các-nội-dung-chính)
- [1. Bảng đánh giá thành viên](#1-bảng-đánh-giá-thành-viên)
- [2. Mô hình quan niệm](#2-mô-hình-quan-niệm)
  - [2.1. Sơ đồ mô hình quan niệm (EER)](#21-sơ-đồ-mô-hình-quan-niệm-eer)
  - [2.2. Giải thích các thực thể ngữ nghĩa và bất biến nghiệp vụ](#22-giải-thích-các-thực-thể-ngữ-nghĩa-và-bất-biến-nghiệp-vụ)
- [3. Thiết kế kiến trúc](#3-thiết-kế-kiến-trúc)
  - [3.1. Cây phân rã hệ thống theo chiều dọc](#31-cây-phân-rã-hệ-thống-theo-chiều-dọc)
  - [3.2. Kiến trúc tổng thể 3 tầng và mô hình triển khai](#32-kiến-trúc-tổng-thể-3-tầng-và-mô-hình-triển-khai)
  - [3.3. Các điểm đặc biệt trong kiến trúc và mẫu thiết kế](#33-các-điểm-đặc-biệt-trong-kiến-trúc-và-mẫu-thiết-kế)
  - [3.4. Hợp đồng giao tiếp REST API](#34-hợp-đồng-giao-tiếp-rest-api)
- [4. Thiết kế dữ liệu](#4-thiết-kế-dữ-liệu)
  - [4.1. Sơ đồ dữ liệu vật lý và chuẩn hóa](#41-sơ-đồ-dữ-liệu-vật-lý-và-chuẩn-hóa)
  - [4.2. Đặc tả dữ liệu chi tiết 13 bảng](#42-đặc-tả-dữ-liệu-chi-tiết-13-bảng)
  - [4.3. Đặc tả cấu trúc tập tin trao đổi dữ liệu](#43-đặc-tả-cấu-trúc-tập-tin-trao-đổi-dữ-liệu)
- [5. Thiết kế giao diện người dùng](#5-thiết-kế-giao-diện-người-dùng)
  - [5.1. Hệ thống thiết kế và quy chuẩn trợ năng](#51-hệ-thống-thiết-kế-và-quy-chuẩn-trợ-năng)
  - [5.2. Sơ đồ luồng điều hướng màn hình](#52-sơ-đồ-luồng-điều-hướng-màn-hình)
  - [5.3. Đặc tả bố cục các màn hình chính và chế độ in A4](#53-đặc-tả-bố-cục-các-màn-hình-chính-và-chế-độ-in-a4)

## CÁC NỘI DUNG CHÍNH

Tài liệu thiết kế của Nhóm 12 cụ thể hóa phương án kỹ thuật cho 6 phân hệ (`M01` đến `M06`) và 11 quy định nghiệp vụ (`QD-01` đến `QD-11`) của hệ thống Hương Hỏa qua bốn phần chính:

- Mô hình quan niệm (EER) mô tả 12 thực thể ngữ nghĩa mức nghiệp vụ, phân cấp kế thừa vai trò người dùng, liên kết đệ quy phả hệ và các ràng buộc toàn vẹn.
- Thiết kế kiến trúc gồm cây phân rã hệ thống theo chiều dọc, mô hình Client-Server 3 tầng với React/Vite, NestJS và PostgreSQL 16 đóng gói bằng Docker Compose, bảy quyết định kiến trúc cùng mẫu thiết kế áp dụng và hợp đồng REST API `/api/v1`.
- Thiết kế dữ liệu chuẩn 3NF/BCNF gồm sơ đồ dữ liệu 13 bảng, chỉ mục, ràng buộc Trigger/Check, bảng đặc tả từng cột dữ liệu và cấu trúc tập tin xuất lịch `.ics`, JSON.
- Thiết kế giao diện người dùng gồm hệ thống màu sắc, kiểu chữ, quy chuẩn trợ năng cho người lớn tuổi, sơ đồ luồng điều hướng màn hình và đặc tả bố cục bản in khổ A4.

## 1. Bảng đánh giá thành viên

Bốn thành viên trong Nhóm 12 phân công hoàn thiện mô hình quan niệm, kiến trúc phần mềm, lược đồ cơ sở dữ liệu và thiết kế giao diện như bảng dưới đây.

| MSSV | Họ Tên | Vai trò và phần việc phụ trách | % đóng góp (tối đa 100%) | Chữ ký |
| :---: | :--- | :--- | :---: | :---: |
| 24120408 | Đoàn Tấn Phong | Scrum Master, Developer: chuẩn hóa lược đồ dữ liệu 3NF/BCNF, thiết kế kiến trúc NestJS/PostgreSQL/Docker và dựng giao diện mẫu React/Vite (`Landing`, `Auth`, `Home`, `Calendar`, `Preparation`, `Family`) | 100% | |
| 24120485 | Phạm Minh Trường | Product Owner, Developer: rà soát mô hình quan niệm khớp 11 quy định nghiệp vụ (`QD-01` đến `QD-11`), thiết kế hợp đồng REST API (`/api/v1`), mô hình phân quyền RBAC và bộ dữ liệu mẫu 3 thế hệ | 100% | |
| 24120489 | Nguyễn Hữu Tường Vân | Developer: thiết kế hệ thống nhận diện màu sắc, kiểu chữ, luồng điều hướng bài vị số, lịch giỗ và bố cục bản in A4 bàn thờ / phả đồ | 100% | |
| 24120490 | Lê Thành Vinh | Developer: thiết kế mô-đun quy đổi lịch Âm và Dương theo thuật toán Hồ Ngọc Đức (`lunar.ts`), bộ kiểm tra `QD-01`/`QD-02` (`validation.ts`), biểu mẫu nhập hồ sơ người quá cố và đặc tả ràng buộc từng bảng dữ liệu | 100% | |

## 2. Mô hình quan niệm

### 2.1. Sơ đồ mô hình quan niệm (EER)

Mô hình thực thể quan hệ mở rộng (EER) biểu diễn hệ thống ở mức ngữ nghĩa nghiệp vụ, tách biệt khỏi các khóa ngoại vật lý và bảng trung gian kỹ thuật. Phân cấp kế thừa rời rạc (Disjoint Specialization `d`) chia thực thể cha `ThanhVien` thành hai lớp con `QuanTriVien (Admin)` và `ConChau (Member)`, trong khi tác nhân bên ngoài `KhachMoi` tham gia độc lập vào liên kết xác nhận tham dự đám giỗ.

```mermaid
erDiagram
    ThanhVien ||--o| QuanTriVien_Admin : "chuyen_biet_hoa_d"
    ThanhVien ||--o| ConChau_Member : "chuyen_biet_hoa_d"

    QuanTriVien_Admin ||--o{ NguoiQuaCo : "quan_ly_ho_so"
    QuanTriVien_Admin ||--o{ SuKienDamGio : "dieu_phoi_chinh"
    QuanTriVien_Admin ||--o| NhatKyKinhNghiem : "chap_but"

    ThanhVien ||--o{ CongViecChuanBi : "nhan_thuc_hien"
    ThanhVien ||--o{ KhoanThuChi : "chi_hoac_dong_gop"
    ThanhVien ||--o{ ThongBaoNhacHen : "nhan_nhac_hen"
    ThanhVien ||--o{ KhachMoiThamDu : "xac_nhan_rsvp"
    KhachMoi ||--o{ KhachMoiThamDu : "phan_hoi_qua_link"

    NguoiQuaCo ||--o{ NguoiQuaCo : "cha_me_con (0..2 / 0..N)"
    NguoiQuaCo |o--o| NguoiQuaCo : "hon_phoi (0..1 / 0..1)"
    NguoiQuaCo ||--o{ SoThichAmThuc : "co_mon_yeu_thich (thuc_the_yeu)"

    NguoiQuaCo }o--o{ SuKienDamGio : "CungTuongNho (vai_tro_cung, nam, dot_cung)"

    SuKienDamGio ||--|| DuTruMamCo : "du_tru_1_1"
    DuTruMamCo ||--o{ ChiTietThucDon : "gom_mon (thuc_the_yeu)"
    SuKienDamGio ||--o{ CongViecChuanBi : "gom_cong_viec"
    CongViecMau |o--o{ CongViecChuanBi : "khoi_tao_tu_mau"
    SuKienDamGio ||--o{ KhachMoiThamDu : "moi_du_gio"
    SuKienDamGio ||--o| NhatKyKinhNghiem : "luu_kinh_nghiem"
    SuKienDamGio ||--o{ KhoanThuChi : "phat_sinh_thu_chi"
    SuKienDamGio ||--o{ ThongBaoNhacHen : "tao_nhac_lich"

    ThanhVien {
        string ten_dang_nhap
        string ho_ten
        string so_dien_thoai
        string vai_tro
        string trang_thai
    }

    NguoiQuaCo {
        string ho_ten
        string ten_thuong_goi
        string gioi_tinh
        date ngay_sinh
        date ngay_mat_duong
        int ngay_am
        int thang_am
        string quy_tac_nam_nhuan
        string thu_bac_nam_bo
        int the_he
        string vi_tri_mo
        string trang_thai_ho_so
    }

    SoThichAmThuc {
        string ten_mon_an
        string do_yeu_thich
        string ghi_chu_cach_nau
    }

    SuKienDamGio {
        string ten_su_kien
        int nam_to_chuc
        date ngay_chinh_gio_duong
        date ngay_tien_thuong_duong
        string loai_gio
        string trang_thai
    }

    DuTruMamCo {
        int so_mam_cung
        int so_mam_tiec
        decimal chi_phi_du_tinh
    }

    ChiTietThucDon {
        string ten_mon
        string loai_mam
        string dinh_luong_nguyen_lieu
    }

    CongViecMau {
        string ten_mau
        string ten_cong_viec
        string giai_doan
        int so_ngay_truoc_gio
    }

    CongViecChuanBi {
        string ten_cong_viec
        string giai_doan
        date han_chot
        string trang_thai
    }

    KhachMoiThamDu {
        string ho_ten_khach
        string trang_thai_rsvp
        int so_nguoi_di_cung
        string ma_link_moi_hash
    }

    NhatKyKinhNghiem {
        string danh_gia_so_mam
        string kinh_nghiem_rut_ra
        boolean khoa_chinh_sua
    }

    KhoanThuChi {
        string loai_giao_dich
        string ten_khoan_tien
        decimal so_tien
        date ngay_giao_dich
    }

    ThongBaoNhacHen {
        string loai_nhac
        date ngay_nhac
        string trang_thai_gui
    }
```

### 2.2. Giải thích các thực thể ngữ nghĩa và bất biến nghiệp vụ

Mười hai thực thể ngữ nghĩa bao phủ toàn bộ vòng đời lưu trữ hồ sơ tổ tiên, tính lịch âm dương, điều phối đám giỗ và ghi nhận tài chính dòng họ.

| STT | Thực thể ngữ nghĩa | Phân loại EER | Thuộc tính nhận diện và cốt lõi | Quan hệ ngữ nghĩa và bản số |
| :---: | :--- | :--- | :--- | :--- |
| 1 | `ThanhVien` | Thực thể cha (Supertype `d`) | `ten_dang_nhap`, `ho_ten`, `so_dien_thoai`, `vai_tro`, `trang_thai` | Chuyên biệt hóa rời rạc thành `QuanTriVien (Admin)` và `ConChau (Member)` |
| 2 | `NguoiQuaCo` | Thực thể mạnh | `ho_ten`, `ten_thuong_goi`, `ngay_mat_duong`, `ngay_am`, `thang_am`, `the_he`, `trang_thai_ho_so` | Tự tham chiếu Cha/Mẹ (`0..2` đến `0..N`), tự tham chiếu Hôn phối (`0..1`), sở hữu `0..N` `SoThichAmThuc` |
| 3 | `SoThichAmThuc` | Thực thể yếu | `ten_mon_an` (khóa bộ phận), `do_yeu_thich`, `ghi_chu_cach_nau` | Phụ thuộc tồn tại vào 1 `NguoiQuaCo` |
| 4 | `SuKienDamGio` | Thực thể mạnh | `ten_su_kien`, `nam_to_chuc`, `ngay_chinh_gio_duong`, `ngay_tien_thuong_duong`, `loai_gio` | Liên kết N-N `CungTuongNho` với `NguoiQuaCo` qua thuộc tính `vai_tro_cung` (`ChinhKy` hoặc `HiepKy`) |
| 5 | `CongViecMau` | Thực thể danh mục | `ten_mau`, `ten_cong_viec`, `giai_doan`, `so_ngay_truoc_gio`, `do_uu_tien` | Là khuôn mẫu tùy chọn cho `0..N` `CongViecChuanBi` |
| 6 | `CongViecChuanBi` | Thực thể mạnh | `ten_cong_viec`, `giai_doan`, `han_chot`, `trang_thai`, `do_uu_tien` | Thuộc 1 `SuKienDamGio`, gán cho `0..1` `ThanhVien` |
| 7 | `DuTruMamCo` | Thực thể mạnh | `so_mam_cung`, `so_mam_tiec`, `chi_phi_du_tinh` | Quan hệ `1-1` bắt buộc gắn với 1 `SuKienDamGio` |
| 8 | `ChiTietThucDon` | Thực thể yếu | `ten_mon`, `loai_mam`, `dinh_luong_nguyen_lieu` | Phụ thuộc tồn tại vào 1 `DuTruMamCo` |
| 9 | `KhachMoiThamDu` | Thực thể mạnh | `ho_ten_khach`, `trang_thai_rsvp`, `so_nguoi_di_cung`, `ma_link_moi_hash` | Thuộc 1 `SuKienDamGio`, liên kết tùy chọn với `ThanhVien` hoặc tiếp nhận từ `KhachMoi` |
| 10 | `NhatKyKinhNghiem` | Thực thể mạnh | `danh_gia_so_mam`, `kinh_nghiem_rut_ra`, `dan_do_cho_nam_sau`, `khoa_chinh_sua` | Quan hệ `1 - 0..1` với `SuKienDamGio`, do 1 `QuanTriVien` chấp bút |
| 11 | `KhoanThuChi` | Thực thể mạnh | `loai_giao_dich`, `danh_muc`, `ten_khoan_tien`, `so_tien`, `hinh_thuc_thanh_toan` | Thuộc 1 `SuKienDamGio`, ghi nhận người chi hoặc người gửi phụ giỗ |
| 12 | `ThongBaoNhacHen` | Thực thể sự kiện | `loai_nhac`, `ngay_nhac`, `trang_thai_gui`, `thoi_gian_gui` | Liên kết `ThanhVien` với `SuKienDamGio` hoặc `CongViecChuanBi` để tránh gửi trùng |

Các quy định nghiệp vụ từ `QD-01` đến `QD-11` được ánh xạ thành bất biến ngay trong mô hình quan niệm:

| Mã quy định | Bất biến trên mô hình quan niệm | Thực thể và thuộc tính chịu ràng buộc |
| :---: | :--- | :--- |
| `QD-01` | Họ tên dài 2 đến 100 ký tự chữ cái; ngày mất dương lịch không lớn hơn ngày hiện tại và phải sau ngày sinh nếu có ngày sinh. | `NguoiQuaCo`: `ho_ten`, `ngay_sinh`, `ngay_mat_duong` |
| `QD-02` | Đồ thị Cha/Mẹ là đồ thị có hướng không chu trình (DAG); tuổi cha mẹ lớn hơn tuổi con tối thiểu 12 năm; `the_he = max(the_he_cha, the_he_me) + 1`. | `NguoiQuaCo`: liên kết đệ quy Cha/Mẹ, `the_he` |
| `QD-03` | Ngày âm hợp lệ từ 1 đến 30, tháng âm từ 1 đến 12; khi tháng âm lịch của năm đang xét chỉ có 29 ngày, ngày 30 tự động lùi về 29. | `NguoiQuaCo`: `ngay_am`, `thang_am`; `SuKienDamGio`: `ngay_chinh_gio_duong` |
| `QD-04` | Người mất vào tháng nhuận áp dụng một trong ba chính sách: `ThangChinh`, `ThangNhuan` hoặc `CaHaiThang`. | `NguoiQuaCo`: `la_thang_nhuan`, `quy_tac_nam_nhuan`; liên kết `CungTuongNho.dot_cung` |
| `QD-05` | Mỗi sự kiện giỗ tự động xác định ngày cúng Tiên thường bằng `ngay_chinh_gio_duong - 1 ngày`. | `SuKienDamGio`: `ngay_tien_thuong_duong`, `ngay_chinh_gio_duong` |
| `QD-06` | Phân loại đám giỗ theo số năm đã mất: `TieuTuong` (1 năm), `DaiTuong` (2 năm), `CatKy` (từ năm thứ 3). | `SuKienDamGio`: `loai_gio`, `nam_to_chuc` đối chiếu `NguoiQuaCo.ngay_mat_duong` |
| `QD-07` | Một sự kiện có 1 hoặc nhiều người quá cố (`ChinhKy`, `HiepKy`); trong một năm, mỗi người chỉ cúng tối đa 1 sự kiện mỗi đợt (`ThangChinh` / `ThangNhuan`). | Liên kết `CungTuongNho(NguoiQuaCo, SuKienDamGio)` |
| `QD-08` | Hạn chót của mọi công việc chuẩn bị không được trễ hơn ngày Chính giỗ (`han_chot <= ngay_chinh_gio_duong`). | `CongViecChuanBi`: `han_chot`; `SuKienDamGio`: `ngay_chinh_gio_duong` |
| `QD-09` | Số mâm cúng bàn thờ tối thiểu là 1, mâm tiệc và chi phí dự tính không âm; chỉ khách có `trang_thai_rsvp = 'ChacChanVe'` mới cộng vào tổng đầu người ăn cỗ. | `DuTruMamCo`: `so_mam_cung`, `so_mam_tiec`; `KhachMoiThamDu`: `trang_thai_rsvp`, `so_nguoi_di_cung` |
| `QD-10` | Không xóa vật lý hồ sơ thờ cúng (`trang_thai_ho_so = 'DaAn'`), khóa sửa nhật ký khi `khoa_chinh_sua = TRUE`, mọi giao dịch thu chi có `so_tien > 0`. | `NguoiQuaCo`, `SuKienDamGio`, `NhatKyKinhNghiem`, `KhoanThuChi` |
| `QD-11` | Phân tách quyền theo 3 vai trò `Admin`, `ThanhVien` và `Khach`; khách truy cập qua mã băm `ma_link_moi_hash` không cần tài khoản. | `ThanhVien`: `vai_tro`; `KhachMoiThamDu`: `ma_link_moi_hash` |

## 3. Thiết kế kiến trúc

### 3.1. Cây phân rã hệ thống theo chiều dọc

Hệ thống Web Hương Hỏa được phân rã theo chiều dọc thành 6 phân hệ nghiệp vụ (`M01` đến `M06`) và 18 mô-đun chức năng lá, ánh xạ trực tiếp vào cấu trúc thư mục mã nguồn của Frontend (`client/src/features/`) và Backend (`server/src/`).

```mermaid
flowchart TD
    Root["Hệ thống Web Hương Hỏa"]

    Root --> M01["M01: Hồ sơ thờ cúng & Ký ức"]
    Root --> M02["M02: Động cơ Lịch Âm Dương"]
    Root --> M03["M03: Phả hệ 3 thế hệ"]
    Root --> M04["M04: Điều phối Đám giỗ"]
    Root --> M05["M05: Đồng bộ Lịch & Nhắc hẹn"]
    Root --> M06["M06: Phân quyền & Bản in A4"]

    M01 --> M01a["Quản lý Bài vị số (CRUD & Ẩn QD-10)"]
    M01 --> M01b["Sở thích ẩm thực lúc sinh thời"]
    M01 --> M01c["Vị trí & Tọa độ GPS mộ phần"]

    M02 --> M02a["Bộ chuyển đổi Hồ Ngọc Đức UTC+7"]
    M02 --> M02b["Chính sách tháng thiếu 30 & năm nhuận"]
    M02 --> M02c["Tính Tiên thường & Phân loại Tiểu/Đại tường"]

    M03 --> M03a["Liên kết Cha/Mẹ/Hôn phối & Chặn chu trình"]
    M03 --> M03b["Thứ bậc Nam Bộ (Hai..Út) & Tâm điểm 3 đời"]
    M03 --> M03c["Tìm kiếm & Lọc theo đời thứ"]

    M04 --> M04a["Sự kiện Chính kỵ / Hiệp kỵ"]
    M04 --> M04b["Checklist 4 giai đoạn & Bộ mẫu việc"]
    M04 --> M04c["Dự trù mâm cỗ, Thực đơn & RSVP"]
    M04 --> M04d["Nhật ký kinh nghiệm & Sổ thu chi"]

    M05 --> M05a["Dashboard đếm ngược 30 đến 60 ngày"]
    M05 --> M05b["Xuất tập tin lịch iCalendar .ics"]
    M05 --> M05c["Gửi nhắc hẹn Email chống trùng"]

    M06 --> M06a["Xác thực JWT & Phân quyền Admin/Member/Guest"]
    M06 --> M06b["Chế độ in Lịch giỗ & Phả đồ khổ A4"]
```

Bảng ánh xạ từ 6 phân hệ thiết kế sang các thành phần mã nguồn thực tế trong kho lưu trữ:

| Phân hệ | Thành phần Frontend (`client/src/`) | Thành phần Backend (`server/src/`) |
| :---: | :--- | :--- |
| `M01` | `features/family/FamilyPage.tsx` (tab Thành viên & hồ sơ), `components/AncestorFormModal.tsx`, `utils/validation.ts` | `ancestors/ancestors.controller.ts`, `ancestors.service.ts`, `entities/nguoi-qua-co.entity.ts` |
| `M02` | `features/calendar/CalendarPage.tsx`, `data/calendar.ts`, `utils/lunar.ts`, `components/LunarDatePicker.tsx` | `lunar/lunar.service.ts`, `lunar/strategies/leap-month.strategy.ts`, `lunar/lunar.controller.ts` |
| `M03` | `features/family/FamilyPage.tsx` (cuộn gia phả 3 thế hệ), `data/family.ts` | `ancestors/genealogy.service.ts` (kiểm tra DAG, tính `the_he`, trích xuất 3 thế hệ) |
| `M04` | `features/preparation/PreparationPage.tsx`, `data/preparation.ts` (việc cần lo, mời bà con, dự trù, sổ thu chi & nhật ký) | `events/`, `tasks/`, `menus/`, `rsvp/`, `finance/`, `journals/` |
| `M05` | `features/home/HomePage.tsx` (đếm ngược ngày giỗ sắp tới, việc của tôi, chuông thông báo) | `calendar-export/ics.service.ts`, `notifications/notifications.service.ts` |
| `M06` | `features/landing/LandingPage.tsx`, `features/auth/AuthPage.tsx`, `components/AppHeader.tsx`, `styles/print.css` | `auth/` (`JwtAuthGuard`, `RolesGuard`), `members/members.controller.ts`, `members.service.ts` |

### 3.2. Kiến trúc tổng thể 3 tầng và mô hình triển khai

Hệ thống áp dụng kiến trúc Client-Server 3 tầng (3-Tier Architecture). Tầng trình bày chạy SPA React trên trình duyệt người dùng, tầng ứng dụng chạy Modular Monolith trên NestJS chia làm 3 lớp trách nhiệm (`Controller`, `Service`, `Repository`), và tầng dữ liệu dùng PostgreSQL 16 giao tiếp qua TypeORM.

```mermaid
flowchart LR
    subgraph Client["Tầng 1: Presentation (client/ · Cổng 5173)"]
        UI["React 19 + Vite + TypeScript"]
        Print["Print Stylesheet (@media print A4)"]
        ClientLunar["Lunar Preview (lunar.ts & validation.ts)"]
    end

    subgraph Server["Tầng 2: Application (server/ · NestJS 12 · Cổng 3000)"]
        Pipeline["JwtAuthGuard -> RolesGuard -> ValidationPipe"]
        Ctrl["Controller Layer (/api/v1/*)"]
        Svc["Service Layer (Lunar, DAG, Event, Finance)"]
        Repo["Repository Layer (TypeORM / In-Memory Store)"]
        Ext["ICS Generator & SMTP Mailer"]
        Pipeline --> Ctrl --> Svc --> Repo
        Svc --> Ext
    end

    subgraph DB["Tầng 3: Data (db · PostgreSQL 16 · Cổng 5432)"]
        PG[("genealogy_db\n13 bảng 3NF/BCNF\nTriggers & Indexes")]
        Vol[("Docker Volume\npostgres_data")]
        PG --- Vol
    end

    UI -->|"HTTP/HTTPS JSON + Bearer JWT"| Pipeline
    Repo -->|"SQL tham số hóa (driver pg)"| PG
```

Cấu hình `docker-compose.yml` khởi chạy đồng nhất 3 dịch vụ trên mạng nội bộ Docker:

- Dịch vụ `db`: sử dụng image `postgres:16-alpine`, tên container `genealogy-db`, mở cổng `5432`, khởi tạo CSDL `genealogy_db` và gắn volume `postgres_data` để giữ dữ liệu khi khởi động lại container.
- Dịch vụ `server`: xây dựng từ `server/Dockerfile`, tên container `genealogy-server`, phụ thuộc `db`, chạy NestJS ở cổng `3000` với các biến môi trường `DB_HOST=db`, `DB_PORT=5432`, `DB_NAME=genealogy_db`.
- Dịch vụ `client`: xây dựng từ `client/Dockerfile`, tên container `genealogy-client`, phụ thuộc `server`, chạy Vite ở cổng `5173` và trỏ `VITE_API_URL=http://localhost:3000`.

### 3.3. Các điểm đặc biệt trong kiến trúc và mẫu thiết kế

1. Dependency Injection và Modular Monolith (NestJS IoC Container): Mỗi phân hệ (`members`, `ancestors`, `lunar`, `events`, `finance`, `notifications`) đóng gói thành một NestJS Module độc lập. Giao diện kho lưu trữ được tiêm qua token DI, cho phép chuyển đổi giữa `InMemoryMockRepository` (phục vụ giai đoạn prototype và unit test trên Vitest) sang `TypeOrmRepository` kết nối PostgreSQL mà không sửa lớp `Service`.
2. Repository Pattern và Unit of Work (TypeORM `DataSource.transaction`): Mọi câu truy vấn SQL đều đi qua phương thức tham số hóa của TypeORM để phòng chống SQL Injection. Các nghiệp vụ ghi nhiều bảng cùng lúc, như tạo sự kiện giỗ (`SU_KIEN_DAM_GIO`), gắn danh sách người được cúng (`SU_KIEN_NGUOI_QUA_CO`), sinh checklist từ mẫu (`CONG_VIEC_CHUAN_BI`) và tạo bản dự trù (`DU_TRU_MAM_CO`), được bọc trong một giao dịch nguyên tử (ACID) để tránh dữ liệu mồ côi khi có lỗi giữa chừng.
3. Strategy Pattern cho Động cơ Lịch Âm Dương (`QD-04`): Phần lõi thiên văn Hồ Ngọc Đức (`jdFromDate`, `jdToDate`, `newMoon`, `solarToLunar`, `lunarToSolar` trong `lunar.ts`) tách riêng khỏi phần chọn tháng cúng khi gặp năm nhuận. Giao diện `LeapMonthPolicy` định nghĩa ba chiến lược cụ thể (`ThangChinhStrategy`, `ThangNhuanStrategy`, `CaHaiThangStrategy`), kết hợp cùng bước xử lý tháng thiếu 29 ngày (`QD-03`) và tính ngày Tiên thường (`QD-05`).
4. Chain of Responsibility trên đường ống Request/Response: Mọi yêu cầu gửi tới Backend lần lượt đi qua `JwtAuthGuard` (giải mã và xác thực chữ ký JWT), `RolesGuard` (kiểm tra vai trò `Admin` hoặc `ThanhVien` theo decorator `@Roles`), `ValidationPipe` (kiểm tra kiểu và ràng buộc DTO đầu vào), `Controller`, `ResponseTransformInterceptor` (bọc dữ liệu trả về theo chuẩn JSON thống nhất) và `GlobalExceptionFilter` (chuẩn hóa mã lỗi HTTP và câu thông báo tiếng Việt).
5. Soft-Delete và khóa bất biến dữ liệu lịch sử (`QD-10`): Hệ thống không dùng lệnh `DELETE` vật lý đối với bảng `NGUOI_QUA_CO`, `SU_KIEN_DAM_GIO`, `NHAT_KY_KINH_NGHIEM` và `KHOAN_THU_CHI`. Hồ sơ ngừng hiển thị chuyển `trang_thai_ho_so` sang `'DaAn'`; nhật ký các mùa giỗ cũ chuyển `khoa_chinh_sua = TRUE` và được bảo vệ ở tầng cơ sở dữ liệu bằng Trigger chặn mọi thao tác `UPDATE` hoặc `DELETE`.
6. Stateless Token-Hash Guest Access (`QD-11`): Thay vì bắt bà con ở xa đăng ký tài khoản, quản trị viên tạo đường dẫn `/rsvp/:token`. Máy chủ sinh chuỗi ngẫu nhiên, gửi đường dẫn chứa token thô cho người mời và chỉ lưu giá trị băm `SHA-256` (`ma_link_moi_hash`) trong bảng `KHACH_MOI_THAM_DU`. Khi khách mở đường dẫn, Backend băm token nhận được để đối chiếu và chỉ mở quyền đọc thông tin buổi giỗ cùng quyền gửi phản hồi RSVP.
7. Feature-based SPA và Print Stylesheet Adapter (`BR07`): Mã nguồn Frontend tổ chức theo từng tính năng (`landing`, `auth`, `home`, `calendar`, `preparation`, `family`). Tệp `client/src/styles/print.css` định nghĩa quy tắc `@media print` cho khổ giấy A4, tự động ẩn thanh điều hướng, nút thao tác và các thành phần trang trí khi gọi `window.print()`.

### 3.4. Hợp đồng giao tiếp REST API

Mọi endpoint nằm dưới tiền tố `/api/v1` (trừ nhóm xác thực khách mời công khai theo token) và trả về cấu trúc JSON thống nhất:

```json
{
  "success": true,
  "statusCode": 200,
  "message": "Lấy danh sách ngày giỗ năm 2026 thành công",
  "data": {},
  "meta": { "year": 2026, "total": 4 },
  "timestamp": "2026-12-02T12:00:00.000Z"
}
```

| Nhóm Endpoint | Phương thức và Đường dẫn tiêu biểu | Quyền truy cập | Chức năng chính |
| :--- | :--- | :---: | :--- |
| Xác thực | `POST /api/v1/auth/login`, `POST /api/v1/auth/register`, `GET /api/v1/auth/me` | Công khai / Đã đăng nhập | Đăng nhập cấp Bearer JWT chứa `(userId, role)`, đăng ký thành viên mới |
| Thành viên | `GET /api/v1/members`, `POST /api/v1/members`, `PATCH /api/v1/members/:id` | `Admin` (ghi), `Member` (đọc) | Quản lý danh bạ con cháu, đổi vai trò, khóa hoặc mở khóa tài khoản (`U011`) |
| Hồ sơ & Phả hệ | `GET /api/v1/ancestors`, `POST /api/v1/ancestors`, `PATCH /api/v1/ancestors/:id`, `PATCH /api/v1/ancestors/:id/hide`, `GET /api/v1/ancestors/:id/tree-3gen` | `Admin` (ghi/ẩn), `Member` (đọc) | Quản lý bài vị, món ăn yêu thích, tọa độ mộ, kiểm tra `QD-01`/`QD-02` và cây 3 thế hệ |
| Lịch Âm Dương | `GET /api/v1/lunar/annual?year=2026`, `POST /api/v1/lunar/convert` | `Member`, `Admin` | Đổi ngày giỗ Âm sang Dương, xử lý tháng thiếu, năm nhuận, ngày Tiên thường |
| Đám giỗ & Việc | `GET /api/v1/events`, `POST /api/v1/events`, `POST /api/v1/events/:id/tasks/from-template`, `PATCH /api/v1/tasks/:id` | `Admin` (tạo sự kiện), `Member` (nhận/cập nhật việc) | Tổ chức Chính kỵ/Hiệp kỵ (`QD-07`), quản lý checklist 4 giai đoạn (`QD-08`) |
| Mâm cỗ & Thực đơn | `GET /api/v1/events/:id/banquet`, `PUT /api/v1/events/:id/banquet`, `POST /api/v1/events/:id/dishes` | `Admin` (ghi), `Member` (đọc) | Dự trù số mâm cúng (`>= 1`), mâm tiệc, gợi ý món ăn yêu thích (`QD-09`) |
| Khách mời RSVP | `POST /api/v1/events/:id/invitations`, `GET /api/v1/rsvp/:token`, `POST /api/v1/rsvp/:token` | `Admin` (tạo link), `Guest` qua token | Sinh link mời bảo mật và tiếp nhận xác nhận tham dự không cần đăng nhập |
| Thu chi & Nhật ký | `GET /api/v1/events/:id/finance`, `POST /api/v1/events/:id/transactions`, `PUT /api/v1/events/:id/journal`, `PATCH /api/v1/events/:id/journal/lock` | `Admin` (ghi/khóa), `Member` (đọc) | Ghi nhận thu chi (`so_tien > 0`), nhật ký kinh nghiệm và khóa sổ năm cũ (`QD-10`) |
| Đồng bộ & Nhắc hẹn | `GET /api/v1/calendar/export.ics?year=2026`, `GET /api/v1/notifications` | `Member`, `Admin` | Xuất tập tin `.ics` chuẩn RFC 5545 kèm báo thức và lấy danh sách nhắc hẹn |

## 4. Thiết kế dữ liệu

### 4.1. Sơ đồ dữ liệu vật lý và chuẩn hóa

Lược đồ cơ sở dữ liệu trên PostgreSQL 16 gồm 13 bảng chuẩn 3NF/BCNF, mở rộng từ 12 bảng nghiệp vụ cốt lõi bằng cách bổ sung các cột cho Sprint 2 (`ma_vo_chong`, `thu_bac_nam_bo`, `giai_doan`, `dot_cung`, `ma_link_moi_hash`) và bảng thứ 13 `THONG_BAO_NHAC_HEN` phục vụ lưu vết chống gửi trùng thông báo nhắc lịch.

```mermaid
erDiagram
    THANH_VIEN ||--o{ NGUOI_QUA_CO : "nguoi_tao_id"
    THANH_VIEN ||--o{ SU_KIEN_DAM_GIO : "nguoi_phu_trach_id"
    THANH_VIEN ||--o{ CONG_VIEC_CHUAN_BI : "ma_nguoi_phu_trach"
    THANH_VIEN ||--o{ KHACH_MOI_THAM_DU : "ma_thanh_vien"
    THANH_VIEN ||--o{ NHAT_KY_KINH_NGHIEM : "nguoi_ghi_id"
    THANH_VIEN ||--o{ KHOAN_THU_CHI : "nguoi_thuc_hien / nguoi_tao"
    THANH_VIEN ||--o{ THONG_BAO_NHAC_HEN : "ma_thanh_vien"

    NGUOI_QUA_CO ||--o{ NGUOI_QUA_CO : "ma_cha / ma_me / ma_vo_chong"
    NGUOI_QUA_CO ||--o{ SO_THICH_AM_THUC : "ma_nguoi_mat"
    NGUOI_QUA_CO ||--o{ SU_KIEN_NGUOI_QUA_CO : "ma_nguoi_mat"

    SU_KIEN_DAM_GIO ||--o{ SU_KIEN_NGUOI_QUA_CO : "ma_su_kien"
    SU_KIEN_DAM_GIO ||--o{ CONG_VIEC_CHUAN_BI : "ma_su_kien"
    SU_KIEN_DAM_GIO ||--|| DU_TRU_MAM_CO : "ma_su_kien"
    SU_KIEN_DAM_GIO ||--o{ KHACH_MOI_THAM_DU : "ma_su_kien"
    SU_KIEN_DAM_GIO ||--o| NHAT_KY_KINH_NGHIEM : "ma_su_kien"
    SU_KIEN_DAM_GIO ||--o{ KHOAN_THU_CHI : "ma_su_kien"
    SU_KIEN_DAM_GIO ||--o{ THONG_BAO_NHAC_HEN : "ma_su_kien"

    CONG_VIEC_MAU |o--o{ CONG_VIEC_CHUAN_BI : "ma_viec_mau"
    CONG_VIEC_CHUAN_BI |o--o{ THONG_BAO_NHAC_HEN : "ma_cong_viec"
    DU_TRU_MAM_CO ||--o{ CHI_TIET_THUC_DON : "ma_du_tru"

    THANH_VIEN {
        serial ma_thanh_vien PK
        varchar ten_dang_nhap UK
        varchar mat_khau_hash
        varchar ho_ten
        varchar so_dien_thoai UK
        varchar email UK
        varchar vai_tro
        varchar trang_thai
        timestamptz ngay_tao
    }

    NGUOI_QUA_CO {
        serial ma_nguoi_mat PK
        varchar ho_ten
        varchar ten_thuong_goi
        varchar gioi_tinh
        date ngay_sinh
        date ngay_mat_duong
        smallint ngay_am
        smallint thang_am
        varchar nam_am
        boolean la_thang_nhuan
        varchar quy_tac_nam_nhuan
        int ma_cha FK
        int ma_me FK
        int ma_vo_chong FK
        varchar thu_bac_nam_bo
        smallint the_he
        text tieu_su
        text anh_tho_url
        varchar ten_nghia_trang
        varchar vi_tri_mo
        numeric kinh_do
        numeric vi_do
        varchar trang_thai_ho_so
        int nguoi_tao_id FK
        timestamptz ngay_tao
    }

    SO_THICH_AM_THUC {
        serial ma_so_thich PK
        int ma_nguoi_mat FK
        varchar ten_mon_an
        varchar do_yeu_thich
        text ghi_chu_cach_nau
    }

    SU_KIEN_DAM_GIO {
        serial ma_su_kien PK
        varchar ten_su_kien
        smallint nam_to_chuc
        date ngay_chinh_gio_duong
        date ngay_tien_thuong_duong
        time gio_cung_tien_thuong
        time gio_cung_chinh_gio
        varchar dia_diem_to_chuc
        varchar loai_gio
        varchar trang_thai
        int nguoi_phu_trach_id FK
        text ghi_chu_tong_quan
        timestamptz ngay_tao
    }

    SU_KIEN_NGUOI_QUA_CO {
        int ma_su_kien PK,FK
        int ma_nguoi_mat PK,FK
        varchar vai_tro_cung
        smallint nam_to_chuc UK
        varchar dot_cung UK
        text ghi_chu_hiep_ky
    }

    CONG_VIEC_MAU {
        serial ma_viec_mau PK
        varchar ten_mau
        varchar ten_cong_viec
        text mo_ta_huong_dan
        varchar giai_doan
        smallint so_ngay_truoc_gio
        varchar do_uu_tien
    }

    CONG_VIEC_CHUAN_BI {
        serial ma_cong_viec PK
        int ma_su_kien FK
        varchar ten_cong_viec
        text mo_ta_chi_tiet
        varchar giai_doan
        date han_chot
        varchar trang_thai
        varchar do_uu_tien
        int ma_nguoi_phu_trach FK
        int ma_viec_mau FK
        timestamptz ngay_hoan_thanh
        text ghi_chu_tien_do
    }

    DU_TRU_MAM_CO {
        serial ma_du_tru PK
        int ma_su_kien UK,FK
        smallint so_mam_cung
        smallint so_mam_tiec
        numeric chi_phi_du_tinh
        text ghi_chu_ke_hoach
    }

    CHI_TIET_THUC_DON {
        serial ma_mon_an PK
        int ma_du_tru FK
        varchar ten_mon
        varchar loai_mam
        varchar dinh_luong_nguyen_lieu
        text ghi_chu
    }

    KHACH_MOI_THAM_DU {
        serial ma_tham_du PK
        int ma_su_kien FK
        int ma_thanh_vien FK
        varchar ho_ten_khach
        varchar so_dien_thoai
        varchar quan_he
        varchar trang_thai_rsvp
        smallint so_nguoi_di_cung
        text loi_nhan_tuong_niem
        char ma_link_moi_hash UK
        timestamptz thoi_gian_xac_nhan
    }

    NHAT_KY_KINH_NGHIEM {
        serial ma_nhat_ky PK
        int ma_su_kien UK,FK
        int nguoi_ghi_id FK
        text danh_gia_so_mam
        text mon_an_duoc_khen
        text kinh_nghiem_rut_ra
        text dan_do_cho_nam_sau
        boolean khoa_chinh_sua
        timestamptz ngay_tao
        timestamptz ngay_cap_nhat
    }

    KHOAN_THU_CHI {
        serial ma_giao_dich PK
        int ma_su_kien FK
        varchar loai_giao_dich
        varchar danh_muc
        varchar ten_khoan_tien
        numeric so_tien
        int nguoi_thuc_hien_id FK
        varchar ten_nguoi_ngoai
        varchar hinh_thuc_thanh_toan
        date ngay_giao_dich
        text hinh_anh_chung_tu_url
        text ghi_chu
        int nguoi_tao_id FK
        timestamptz ngay_tao
    }

    THONG_BAO_NHAC_HEN {
        serial ma_thong_bao PK
        int ma_thanh_vien FK
        int ma_su_kien FK
        int ma_cong_viec FK
        varchar loai_nhac
        date ngay_nhac
        varchar trang_thai_gui
        timestamptz thoi_gian_gui
    }
```

#### Kiểm chứng chuẩn hóa 3NF/BCNF

Toàn bộ lược đồ đạt chuẩn 1NF, 2NF, 3NF và BCNF:

- Tách `SO_THICH_AM_THUC` khỏi `NGUOI_QUA_CO` và `CHI_TIET_THUC_DON` khỏi `DU_TRU_MAM_CO` giúp loại bỏ thuộc tính đa trị, đảm bảo mọi cột chỉ lưu giá trị nguyên tử (1NF).
- Trong bảng nối `SU_KIEN_NGUOI_QUA_CO` có khóa chính ghép `(ma_su_kien, ma_nguoi_mat)`, mọi thuộc tính không khóa (`vai_tro_cung`, `nam_to_chuc`, `dot_cung`, `ghi_chu_hiep_ky`) đều phụ thuộc đầy đủ vào khóa chính ghép (2NF) và mọi định thức ứng viên đều là siêu khóa (BCNF).
- Tách `DU_TRU_MAM_CO` và `NHAT_KY_KINH_NGHIEM` thành hai bảng `1-1` độc lập với `SU_KIEN_DAM_GIO` giúp cô lập phụ thuộc hàm theo từng giai đoạn vòng đời đám giỗ và hạn chế trường `NULL` khi sự kiện mới khởi tạo (3NF).

#### Danh sách chỉ mục (Indexes)

| Tên chỉ mục | Bảng và Cột đánh chỉ mục | Mục đích truy vấn |
| :--- | :--- | :--- |
| `idx_nqc_trang_thai_the_he` | `NGUOI_QUA_CO(trang_thai_ho_so, the_he)` | Lọc nhanh danh sách hồ sơ đang thờ cúng theo đời thứ (`M01`, `M03`) |
| `idx_nqc_cha_me` | `NGUOI_QUA_CO(ma_cha, ma_me)` | Truy xuất nhanh cây phả hệ 3 thế hệ quanh một người (`M03`) |
| `idx_skdg_nam_ngay` | `SU_KIEN_DAM_GIO(nam_to_chuc, ngay_chinh_gio_duong)` | Sắp xếp bảng lịch giỗ cả năm và khung đếm ngược 30 đến 60 ngày (`M02`, `M05`) |
| `idx_cvcb_su_kien_tt` | `CONG_VIEC_CHUAN_BI(ma_su_kien, trang_thai, giai_doan)` | Tính phần trăm tiến độ và lọc việc theo 4 giai đoạn (`M04`) |
| `idx_kmtd_su_kien_rsvp` | `KHACH_MOI_THAM_DU(ma_su_kien, trang_thai_rsvp)` | Tính tổng đầu người `ChacChanVe` phục vụ chia mâm tiệc (`QD-09`) |
| `idx_ktc_su_kien_loai` | `KHOAN_THU_CHI(ma_su_kien, loai_giao_dich)` | Cộng nhanh tổng thu, tổng chi và tồn quỹ của từng đám giỗ (`M04`) |
| `uq_tbnh_chong_trung` | `THONG_BAO_NHAC_HEN(ma_thanh_vien, ma_su_kien, ma_cong_viec, ngay_nhac)` | Chỉ mục duy nhất chống gửi lặp thông báo nhắc hẹn trong cùng một ngày (`M05`) |

#### Danh sách ràng buộc nâng cao và Trigger PostgreSQL

| Tên ràng buộc / Trigger | Bảng áp dụng | Xử lý thực thi quy định nghiệp vụ |
| :--- | :--- | :--- |
| `trg_nqc_kiem_tra_pha_he` | `NGUOI_QUA_CO` | Trước `INSERT/UPDATE`: dùng `WITH RECURSIVE` kiểm tra không tồn tại chu trình tổ tiên, kiểm tra tuổi cha/mẹ lớn hơn tuổi con tối thiểu 12 năm và tự tính `the_he` (`QD-02`). |
| `trg_skdg_tien_thuong` | `SU_KIEN_DAM_GIO` | Tự động gán `ngay_tien_thuong_duong = ngay_chinh_gio_duong - INTERVAL '1 day'` nếu chưa truyền hoặc sai lệch (`QD-05`). |
| `trg_cvcb_han_chot` | `CONG_VIEC_CHUAN_BI` | Đối chiếu `han_chot` với `SU_KIEN_DAM_GIO.ngay_chinh_gio_duong`; từ chối ghi nếu `han_chot > ngay_chinh_gio_duong` (`QD-08`). |
| `trg_nkkn_khoa_sua` | `NHAT_KY_KINH_NGHIEM` | Chặn `UPDATE` và `DELETE` khi bản ghi đang có `OLD.khoa_chinh_sua = TRUE` (`QD-10`). |
| `trg_cam_xoa_cung` | `NGUOI_QUA_CO`, `SU_KIEN_DAM_GIO` | Chặn lệnh `DELETE` vật lý trên bảng hồ sơ thờ cúng và sự kiện giỗ, yêu cầu dùng cập nhật trạng thái ẩn hoặc lưu trữ (`QD-10`). |

### 4.2. Đặc tả dữ liệu chi tiết 13 bảng

#### Bảng 1: `THANH_VIEN` (Tài khoản người dùng trong dòng họ)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_thanh_vien` | `SERIAL` | `PRIMARY KEY` | Mã định danh tự tăng của tài khoản thành viên |
| `ten_dang_nhap` | `VARCHAR(50)` | `NOT NULL`, `UNIQUE`, `CHECK (LENGTH(ten_dang_nhap) >= 4)` | Tên tài khoản dùng khi đăng nhập |
| `mat_khau_hash` | `VARCHAR(255)` | `NOT NULL` | Chuỗi mật khẩu đã băm một chiều bằng `bcrypt` |
| `ho_ten` | `VARCHAR(100)` | `NOT NULL`, `CHECK (LENGTH(TRIM(ho_ten)) >= 2)` | Họ và tên thật của thành viên |
| `so_dien_thoai` | `CHAR(10)` | `NOT NULL`, `UNIQUE`, `CHECK (so_dien_thoai ~ '^0[0-9]{9}$')` | Số điện thoại 10 chữ số để liên hệ và nhắc lịch |
| `email` | `VARCHAR(150)` | `NULL`, `UNIQUE` | Hộp thư điện tử nhận thông báo nhắc giỗ |
| `vai_tro` | `VARCHAR(20)` | `NOT NULL`, `CHECK (vai_tro IN ('Admin','ThanhVien','Khach'))` | Vai trò phân quyền theo `QD-11` |
| `trang_thai` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'KichHoat'`, `CHECK (trang_thai IN ('KichHoat','Khoa'))` | Trạng thái hoạt động hoặc tạm khóa tài khoản |
| `ngay_tao` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Thời điểm tạo tài khoản |

#### Bảng 2: `NGUOI_QUA_CO` (Hồ sơ người quá cố và liên kết phả hệ)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_nguoi_mat` | `SERIAL` | `PRIMARY KEY` | Mã định danh tự tăng của hồ sơ bài vị |
| `ho_ten` | `VARCHAR(100)` | `NOT NULL`, `CHECK (LENGTH(TRIM(ho_ten)) >= 2)` | Họ và tên khai sinh (`QD-01`) |
| `ten_thuong_goi` | `VARCHAR(100)` | `NULL` | Tôn xưng hoặc tên gọi thân mật trong nhà (ví dụ Cụ Cố, Bác Hai) |
| `gioi_tinh` | `VARCHAR(10)` | `NOT NULL`, `CHECK (gioi_tinh IN ('Nam','Nu'))` | Giới tính của người quá cố |
| `ngay_sinh` | `DATE` | `NULL`, `CHECK (ngay_sinh <= ngay_mat_duong)` | Ngày sinh dương lịch (nếu gia đình còn lưu) |
| `ngay_mat_duong` | `DATE` | `NOT NULL`, `CHECK (ngay_mat_duong <= CURRENT_DATE)` | Ngày mất dương lịch, không vượt quá ngày hiện tại (`QD-01`) |
| `ngay_am` | `SMALLINT` | `NOT NULL`, `CHECK (ngay_am BETWEEN 1 AND 30)` | Ngày mất âm lịch gốc (`QD-03`) |
| `thang_am` | `SMALLINT` | `NOT NULL`, `CHECK (thang_am BETWEEN 1 AND 12)` | Tháng mất âm lịch gốc (`QD-03`) |
| `nam_am` | `VARCHAR(30)` | `NULL` | Năm mất theo Can Chi (ví dụ Mậu Thân, Canh Dần) |
| `la_thang_nhuan` | `BOOLEAN` | `NOT NULL`, `DEFAULT FALSE` | Đánh dấu người mất đúng vào tháng nhuận âm lịch |
| `quy_tac_nam_nhuan` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'ThangChinh'`, `CHECK (quy_tac_nam_nhuan IN ('ThangChinh','ThangNhuan','CaHaiThang'))` | Chính sách cúng khi gặp năm nhuận (`QD-04`) |
| `ma_cha` | `INT` | `NULL`, `FOREIGN KEY -> NGUOI_QUA_CO(ma_nguoi_mat)`, `CHECK (ma_cha <> ma_nguoi_mat)` | Tham chiếu đến hồ sơ người cha (`QD-02`) |
| `ma_me` | `INT` | `NULL`, `FOREIGN KEY -> NGUOI_QUA_CO(ma_nguoi_mat)`, `CHECK (ma_me <> ma_nguoi_mat)` | Tham chiếu đến hồ sơ người mẹ (`QD-02`) |
| `ma_vo_chong` | `INT` | `NULL`, `FOREIGN KEY -> NGUOI_QUA_CO(ma_nguoi_mat)`, `CHECK (ma_vo_chong <> ma_nguoi_mat)` | Tham chiếu đến hồ sơ vợ hoặc chồng trên phả đồ 3 thế hệ |
| `thu_bac_nam_bo` | `VARCHAR(20)` | `NULL` | Thứ bậc anh chị em theo cách gọi Nam Bộ (Hai, Ba, Tư đến Út) |
| `the_he` | `SMALLINT` | `NOT NULL`, `DEFAULT 1`, `CHECK (the_he >= 1)` | Bậc đời thứ trong dòng tộc (`QD-02`) |
| `tieu_su` | `TEXT` | `NULL` | Tiểu sử, công lao và kỷ niệm lúc sinh thời |
| `anh_tho_url` | `TEXT` | `NULL` | Đường dẫn ảnh chân dung thờ cúng |
| `ten_nghia_trang` | `VARCHAR(150)` | `NULL` | Tên nghĩa trang hoặc khu đất an táng |
| `vi_tri_mo` | `VARCHAR(100)` | `NULL` | Thông tin khu, hàng và số mộ |
| `kinh_do` | `NUMERIC(9,6)` | `NULL` | Tọa độ kinh độ GPS mộ phần |
| `vi_do` | `NUMERIC(9,6)` | `NULL` | Tọa độ vĩ độ GPS mộ phần |
| `trang_thai_ho_so` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'DangThoCung'`, `CHECK (trang_thai_ho_so IN ('DangThoCung','DaAn'))` | Trạng thái hiển thị hoặc ẩn hồ sơ thay cho xóa cứng (`QD-10`) |
| `nguoi_tao_id` | `INT` | `NOT NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Thành viên `Admin` tạo hồ sơ |
| `ngay_tao` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Thời điểm lập hồ sơ bài vị |

#### Bảng 3: `SO_THICH_AM_THUC` (Món ăn yêu thích lúc sinh thời)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_so_thich` | `SERIAL` | `PRIMARY KEY` | Mã định danh tự tăng của món sở thích |
| `ma_nguoi_mat` | `INT` | `NOT NULL`, `FOREIGN KEY -> NGUOI_QUA_CO(ma_nguoi_mat)` | Người quá cố sở hữu món ăn yêu thích |
| `ten_mon_an` | `VARCHAR(120)` | `NOT NULL`, `UNIQUE(ma_nguoi_mat, ten_mon_an)` | Tên món ăn, không trùng lặp trong cùng hồ sơ |
| `do_yeu_thich` | `VARCHAR(20)` | `NOT NULL`, `CHECK (do_yeu_thich IN ('RatThich','YeuThich','MonKyNiem'))` | Mức độ yêu thích của người đã khuất |
| `ghi_chu_cach_nau` | `TEXT` | `NULL` | Lưu ý gia vị hoặc cách chế biến truyền thống |

#### Bảng 4: `SU_KIEN_DAM_GIO` (Sự kiện đám giỗ tổ chức theo năm)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_su_kien` | `SERIAL` | `PRIMARY KEY` | Mã định danh sự kiện đám giỗ |
| `ten_su_kien` | `VARCHAR(180)` | `NOT NULL` | Tên lễ giỗ kèm năm tổ chức |
| `nam_to_chuc` | `SMALLINT` | `NOT NULL`, `CHECK (nam_to_chuc >= 1900)` | Năm dương lịch tổ chức đám giỗ |
| `ngay_chinh_gio_duong` | `DATE` | `NOT NULL` | Ngày Chính giỗ dương lịch sau quy đổi (`QD-03`) |
| `ngay_tien_thuong_duong` | `DATE` | `NOT NULL`, `CHECK (ngay_tien_thuong_duong = ngay_chinh_gio_duong - 1)` | Ngày cúng Tiên thường trước Chính giỗ 1 ngày (`QD-05`) |
| `gio_cung_tien_thuong` | `TIME` | `NOT NULL`, `DEFAULT '16:00:00'` | Giờ cúng rước chiều hôm trước |
| `gio_cung_chinh_gio` | `TIME` | `NOT NULL`, `DEFAULT '10:30:00'` | Giờ thắp hương cúng chính trưa hôm sau |
| `dia_diem_to_chuc` | `VARCHAR(200)` | `NOT NULL` | Địa chỉ nhà thờ tổ hoặc nhà con cháu đứng ra tổ chức |
| `loai_gio` | `VARCHAR(20)` | `NOT NULL`, `CHECK (loai_gio IN ('TieuTuong','DaiTuong','CatKy'))` | Quy mô giỗ theo số năm đã mất (`QD-06`) |
| `trang_thai` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'LenKeHoach'`, `CHECK (trang_thai IN ('LenKeHoach','DangChuanBi','DaHoanTat','TamHoan','DaHuy','Archived'))` | Trạng thái vòng đời sự kiện và lưu trữ lịch sử (`QD-10`) |
| `nguoi_phu_trach_id` | `INT` | `NOT NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Thành viên `Admin` phụ trách điều phối chính |
| `ghi_chu_tong_quan` | `TEXT` | `NULL` | Lời dặn chung của người lớn tuổi trong nhà |
| `ngay_tao` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Thời điểm tạo sự kiện |

#### Bảng 5: `SU_KIEN_NGUOI_QUA_CO` (Liên kết giỗ đơn và giỗ ghép Hiệp kỵ)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_su_kien` | `INT` | `PRIMARY KEY (ma_su_kien, ma_nguoi_mat)`, `FOREIGN KEY -> SU_KIEN_DAM_GIO(ma_su_kien)` | Mã sự kiện đám giỗ |
| `ma_nguoi_mat` | `INT` | `PRIMARY KEY (ma_su_kien, ma_nguoi_mat)`, `FOREIGN KEY -> NGUOI_QUA_CO(ma_nguoi_mat)` | Mã người quá cố được cúng trong sự kiện |
| `vai_tro_cung` | `VARCHAR(20)` | `NOT NULL`, `CHECK (vai_tro_cung IN ('ChinhKy','HiepKy'))` | Phân biệt người được giỗ chính và người cúng ghép (`QD-07`) |
| `nam_to_chuc` | `SMALLINT` | `NOT NULL`, `UNIQUE (ma_nguoi_mat, nam_to_chuc, dot_cung)` | Năm dương lịch, đảm bảo mỗi người chỉ cúng 1 lần mỗi đợt trong năm |
| `dot_cung` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'ThangChinh'`, `CHECK (dot_cung IN ('ThangChinh','ThangNhuan'))` | Phân biệt hai đợt cúng khi cấu hình `CaHaiThang` (`QD-04`) |
| `ghi_chu_hiep_ky` | `TEXT` | `NULL` | Lý do hoặc ghi chú khi gộp giỗ chung ngày |

#### Bảng 6: `CONG_VIEC_MAU` (Bộ mẫu đầu việc chuẩn bị giỗ truyền thống)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_viec_mau` | `SERIAL` | `PRIMARY KEY` | Mã định danh đầu việc mẫu |
| `ten_mau` | `VARCHAR(100)` | `NOT NULL` | Tên bộ mẫu (ví dụ Đám giỗ truyền thống Nam Bộ) |
| `ten_cong_viec` | `VARCHAR(160)` | `NOT NULL` | Tên đầu việc chuẩn bị |
| `mo_ta_huong_dan` | `TEXT` | `NULL` | Hướng dẫn cách thực hiện chi tiết |
| `giai_doan` | `VARCHAR(20)` | `NOT NULL`, `CHECK (giai_doan IN ('TruocGio','TienThuong','ChinhKy','SauGio'))` | Giai đoạn thực hiện công việc |
| `so_ngay_truoc_gio` | `SMALLINT` | `NOT NULL`, `CHECK (so_ngay_truoc_gio >= 0)` | Số ngày cần hoàn tất trước ngày Chính giỗ (`QD-08`) |
| `do_uu_tien` | `VARCHAR(15)` | `NOT NULL`, `CHECK (do_uu_tien IN ('Cao','TrungBinh','Thap'))` | Mức độ ưu tiên của đầu việc |

#### Bảng 7: `CONG_VIEC_CHUAN_BI` (Checklist công việc thực tế của sự kiện)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_cong_viec` | `SERIAL` | `PRIMARY KEY` | Mã định danh công việc thực tế |
| `ma_su_kien` | `INT` | `NOT NULL`, `FOREIGN KEY -> SU_KIEN_DAM_GIO(ma_su_kien)` | Sự kiện đám giỗ chứa đầu việc |
| `ten_cong_viec` | `VARCHAR(160)` | `NOT NULL` | Tên việc cần chuẩn bị |
| `mo_ta_chi_tiet` | `TEXT` | `NULL` | Ghi chú số lượng, chủng loại lễ vật hoặc thực phẩm |
| `giai_doan` | `VARCHAR(20)` | `NOT NULL`, `CHECK (giai_doan IN ('TruocGio','TienThuong','ChinhKy','SauGio'))` | Nhóm công việc theo 4 giai đoạn phong tục |
| `han_chot` | `DATE` | `NOT NULL` | Hạn chót hoàn thành, kiểm tra `<= ngay_chinh_gio_duong` qua Trigger (`QD-08`) |
| `trang_thai` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'ChuaLam'`, `CHECK (trang_thai IN ('ChuaLam','DangLam','DaHoanThanh'))` | Tiến độ công việc hiện tại |
| `do_uu_tien` | `VARCHAR(15)` | `NOT NULL`, `DEFAULT 'TrungBinh'`, `CHECK (do_uu_tien IN ('Cao','TrungBinh','Thap'))` | Mức độ ưu tiên |
| `ma_nguoi_phu_trach` | `INT` | `NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Thành viên nhận việc; `NULL` khi là việc chung chưa ai nhận |
| `ma_viec_mau` | `INT` | `NULL`, `FOREIGN KEY -> CONG_VIEC_MAU(ma_viec_mau)` | Đầu việc mẫu gốc nếu được tạo từ bộ mẫu |
| `ngay_hoan_thanh` | `TIMESTAMPTZ` | `NULL` | Thời điểm đánh dấu hoàn thành |
| `ghi_chu_tien_do` | `TEXT` | `NULL` | Cập nhật tình hình thực hiện |

#### Bảng 8: `DU_TRU_MAM_CO` (Kế hoạch số lượng mâm cỗ và chi phí dự kiến)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_du_tru` | `SERIAL` | `PRIMARY KEY` | Mã định danh bản dự trù |
| `ma_su_kien` | `INT` | `NOT NULL`, `UNIQUE`, `FOREIGN KEY -> SU_KIEN_DAM_GIO(ma_su_kien)` | Quan hệ `1-1` với sự kiện đám giỗ |
| `so_mam_cung` | `SMALLINT` | `NOT NULL`, `DEFAULT 1`, `CHECK (so_mam_cung >= 1)` | Số mâm cúng bàn thờ, tối thiểu 1 mâm (`QD-09`) |
| `so_mam_tiec` | `SMALLINT` | `NOT NULL`, `DEFAULT 0`, `CHECK (so_mam_tiec >= 0)` | Số mâm tiệc đãi họ hàng (`QD-09`) |
| `chi_phi_du_tinh` | `NUMERIC(14,0)` | `NOT NULL`, `DEFAULT 0`, `CHECK (chi_phi_du_tinh >= 0)` | Ngân sách đi chợ dự kiến tính theo VNĐ |
| `ghi_chu_ke_hoach` | `TEXT` | `NULL` | Ghi chú nấu mâm dự phòng |

#### Bảng 9: `CHI_TIET_THUC_DON` (Danh sách món ăn dâng cúng và đãi tiệc)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_mon_an` | `SERIAL` | `PRIMARY KEY` | Mã định danh món ăn trong thực đơn |
| `ma_du_tru` | `INT` | `NOT NULL`, `FOREIGN KEY -> DU_TRU_MAM_CO(ma_du_tru)` | Tham chiếu tới bản dự trù mâm cỗ |
| `ten_mon` | `VARCHAR(120)` | `NOT NULL` | Tên món ăn nấu trong đám giỗ |
| `loai_mam` | `VARCHAR(25)` | `NOT NULL`, `CHECK (loai_mam IN ('MamCungBanTho','MamTiecKhach','CaHai'))` | Phân loại món dùng dâng cúng bàn thờ, đãi khách hoặc cả hai |
| `dinh_luong_nguyen_lieu` | `VARCHAR(160)` | `NULL` | Khối lượng nguyên liệu cần mua |
| `ghi_chu` | `TEXT` | `NULL` | Lưu ý cách nấu hoặc liên kết từ món yêu thích của người quá cố |

#### Bảng 10: `KHACH_MOI_THAM_DU` (Danh sách khách mời và phản hồi RSVP)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_tham_du` | `SERIAL` | `PRIMARY KEY` | Mã định danh lượt mời |
| `ma_su_kien` | `INT` | `NOT NULL`, `FOREIGN KEY -> SU_KIEN_DAM_GIO(ma_su_kien)` | Sự kiện đám giỗ được mời |
| `ma_thanh_vien` | `INT` | `NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Tài khoản thành viên nếu khách mời là con cháu trong danh bạ |
| `ho_ten_khach` | `VARCHAR(100)` | `NOT NULL`, `CHECK (LENGTH(TRIM(ho_ten_khach)) >= 2)` | Họ tên khách mời hiển thị trên bảng điểm danh |
| `so_dien_thoai` | `VARCHAR(15)` | `NULL` | Số điện thoại liên hệ |
| `quan_he` | `VARCHAR(100)` | `NULL` | Vai vế họ hàng với gia đình |
| `trang_thai_rsvp` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'ChuaPhanHoi'`, `CHECK (trang_thai_rsvp IN ('ChacChanVe','CoTheVe','BanKhongVe','ChuaPhanHoi'))` | Trạng thái xác nhận tham dự (`QD-09`) |
| `so_nguoi_di_cung` | `SMALLINT` | `NOT NULL`, `DEFAULT 0`, `CHECK (so_nguoi_di_cung >= 0)` | Số người thân đi cùng; chỉ cộng vào tổng mâm tiệc khi `ChacChanVe` |
| `loi_nhan_tuong_niem` | `TEXT` | `NULL` | Lời nhắn tưởng niệm của người ở xa |
| `ma_link_moi_hash` | `CHAR(64)` | `NOT NULL`, `UNIQUE` | Mã băm SHA-256 của token đường dẫn `/rsvp/:token` (`QD-11`) |
| `thoi_gian_xac_nhan` | `TIMESTAMPTZ` | `NULL` | Thời điểm khách gửi phản hồi gần nhất |

#### Bảng 11: `NHAT_KY_KINH_NGHIEM` (Sổ tay kinh nghiệm sau đám giỗ)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_nhat_ky` | `SERIAL` | `PRIMARY KEY` | Mã định danh bài nhật ký |
| `ma_su_kien` | `INT` | `NOT NULL`, `UNIQUE`, `FOREIGN KEY -> SU_KIEN_DAM_GIO(ma_su_kien)` | Quan hệ `1-1` với sự kiện đám giỗ |
| `nguoi_ghi_id` | `INT` | `NOT NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Quản trị viên chấp bút ghi nhật ký |
| `danh_gia_so_mam` | `TEXT` | `NOT NULL` | Đánh giá độ vừa vặn, thừa hoặc thiếu mâm cỗ |
| `mon_an_duoc_khen` | `TEXT` | `NULL` | Ghi chú những món hợp khẩu vị bà con |
| `kinh_nghiem_rut_ra` | `TEXT` | `NOT NULL` | Kinh nghiệm đi chợ, sơ chế và sắp xếp bàn ghế |
| `dan_do_cho_nam_sau` | `TEXT` | `NULL` | Lời dặn cho người lo giỗ năm kế tiếp |
| `khoa_chinh_sua` | `BOOLEAN` | `NOT NULL`, `DEFAULT FALSE` | Khi `TRUE`, Trigger chặn sửa hoặc xóa để bảo toàn lịch sử (`QD-10`) |
| `ngay_tao` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Thời điểm tạo nhật ký |
| `ngay_cap_nhat` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Thời điểm chỉnh sửa cuối cùng trước khi khóa sổ |

#### Bảng 12: `KHOAN_THU_CHI` (Sổ thu chi và đóng góp phụ giỗ)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_giao_dich` | `SERIAL` | `PRIMARY KEY` | Mã phiếu thu chi |
| `ma_su_kien` | `INT` | `NOT NULL`, `FOREIGN KEY -> SU_KIEN_DAM_GIO(ma_su_kien)` | Sự kiện đám giỗ phát sinh giao dịch |
| `loai_giao_dich` | `VARCHAR(25)` | `NOT NULL`, `CHECK (loai_giao_dich IN ('ChiPhi_MuaSam','DongGop_PhuGio'))` | Phân biệt khoản chi mua sắm và khoản thu phụ giỗ |
| `danh_muc` | `VARCHAR(60)` | `NOT NULL` | Nhóm chi tiêu hoặc đóng góp (Thực phẩm, Hoa quả, Bàn ghế, Phụ giỗ) |
| `ten_khoan_tien` | `VARCHAR(160)` | `NOT NULL` | Diễn giải cụ thể nội dung khoản tiền |
| `so_tien` | `NUMERIC(14,0)` | `NOT NULL`, `CHECK (so_tien > 0)` | Số tiền nguyên tính theo VNĐ, bắt buộc lớn hơn 0 (`QD-10`) |
| `nguoi_thuc_hien_id` | `INT` | `NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Thành viên đã chi hoặc đã gửi đóng góp |
| `ten_nguoi_ngoai` | `VARCHAR(100)` | `NULL` | Tên bà con chưa có tài khoản gửi phụ giỗ |
| `hinh_thuc_thanh_toan` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'TienMat'`, `CHECK (hinh_thuc_thanh_toan IN ('TienMat','ChuyenKhoan'))` | Phương thức giao dịch |
| `ngay_giao_dich` | `DATE` | `NOT NULL` | Ngày phát sinh thực tế |
| `hinh_anh_chung_tu_url` | `TEXT` | `NULL` | Đường dẫn ảnh chụp hóa đơn hoặc biên lai chuyển khoản |
| `ghi_chu` | `TEXT` | `NULL` | Ghi chú bổ sung |
| `nguoi_tao_id` | `INT` | `NOT NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Người lập phiếu trong sổ cái |
| `ngay_tao` | `TIMESTAMPTZ` | `NOT NULL`, `DEFAULT NOW()` | Thời điểm ghi nhận phiếu |

#### Bảng 13: `THONG_BAO_NHAC_HEN` (Nhật ký gửi thông báo nhắc lịch giỗ và hạn công việc)

| Tên thuộc tính | Kiểu dữ liệu (PostgreSQL) | Ràng buộc khóa và giá trị | Diễn giải thuộc tính |
| :--- | :--- | :--- | :--- |
| `ma_thong_bao` | `SERIAL` | `PRIMARY KEY` | Mã định danh thông báo nhắc hẹn |
| `ma_thanh_vien` | `INT` | `NOT NULL`, `FOREIGN KEY -> THANH_VIEN(ma_thanh_vien)` | Thành viên nhận lời nhắc |
| `ma_su_kien` | `INT` | `NOT NULL`, `FOREIGN KEY -> SU_KIEN_DAM_GIO(ma_su_kien)` | Sự kiện đám giỗ được nhắc |
| `ma_cong_viec` | `INT` | `NULL`, `FOREIGN KEY -> CONG_VIEC_CHUAN_BI(ma_cong_viec)` | Công việc chuẩn bị cụ thể nếu là thông báo nhắc hạn việc |
| `loai_nhac` | `VARCHAR(20)` | `NOT NULL`, `CHECK (loai_nhac IN ('Truoc7Ngay','Truoc3Ngay','TienThuong1Ngay','HanCongViec'))` | Mốc thời gian nhắc lịch |
| `ngay_nhac` | `DATE` | `NOT NULL` | Ngày dương lịch thực hiện gửi nhắc, ghép bộ `UNIQUE` chống gửi trùng |
| `trang_thai_gui` | `VARCHAR(20)` | `NOT NULL`, `DEFAULT 'ChoGui'`, `CHECK (trang_thai_gui IN ('ChoGui','DaGui','Loi'))` | Trạng thái gửi Email và thông báo nội bộ |
| `thoi_gian_gui` | `TIMESTAMPTZ` | `NULL` | Thời điểm gửi thành công thực tế |

### 4.3. Đặc tả cấu trúc tập tin trao đổi dữ liệu

Ngoài cơ sở dữ liệu PostgreSQL, phân hệ `M05` xuất lịch đồng bộ sang điện thoại theo chuẩn iCalendar RFC 5545 (`.ics`) và hệ thống trao đổi dữ liệu qua tệp JSON mẫu (`ancestors.mock.json` hoặc phản hồi API).

#### Cấu trúc tập tin lịch `.ics` (RFC 5545)

| Thành phần / Thuộc tính | Kiểu và Định dạng | Quy tắc giá trị và ý nghĩa |
| :--- | :--- | :--- |
| `BEGIN:VCALENDAR` / `VERSION` | Chuỗi hằng (`2.0`) | Khai báo chuẩn iCalendar 2.0, `PRODID:-//HuongHoa//Nhom12//VI`, `CALSCALE:GREGORIAN` |
| `BEGIN:VEVENT` / `UID` | Chuỗi định danh duy nhất | Sinh theo mẫu `huonghoa-event-{ma_su_kien}-{loai}@huonghoa.vn` để không trùng khi nhập lại |
| `DTSTART;TZID=Asia/Ho_Chi_Minh` | `YYYYMMDDTHHMMSS` | Giờ bắt đầu lễ Tiên thường (`16:00:00`) hoặc Chính giỗ (`10:30:00`) theo múi giờ UTC+7 |
| `SUMMARY` | Chuỗi UTF-8 | Tiêu đề lễ cúng kèm ngày âm lịch gốc để hiển thị trực tiếp trên Google/Apple Calendar |
| `DESCRIPTION` | Chuỗi UTF-8 | Tên người được cúng, phân loại Tiểu tường/Đại tường/Cát kỵ và ghi chú món ăn yêu thích |
| `BEGIN:VALARM` / `TRIGGER` | Khoảng thời gian âm | Khai báo 2 báo thức tự động: `-P3D` (nhắc trước 3 ngày) và `-P1D` (nhắc sáng ngày Tiên thường) |

Ví dụ nội dung tập tin `.ics` xuất cho lễ giỗ bà nội ngày 05/11 âm lịch (nhằm 13/12/2026 dương lịch):

```ics
BEGIN:VCALENDAR
VERSION:2.0
PRODID:-//HuongHoa//Nhom12//VI
CALSCALE:GREGORIAN
METHOD:PUBLISH
BEGIN:VEVENT
UID:huonghoa-event-14-tienthuong@huonghoa.vn
DTSTAMP:20261202T050000Z
DTSTART;TZID=Asia/Ho_Chi_Minh:20261212T160000
DTEND;TZID=Asia/Ho_Chi_Minh:20261212T190000
SUMMARY:Tien thuong Gio ba noi Nguyen Thi Sen (04/11 Am lich)
LOCATION:Tu duong ho Doan
DESCRIPTION:Cung ruoc to tien buoi chieu truoc ngay Chinh ky. Phan loai: Cat ky.
BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:Nhac truoc 3 ngay gio ba noi
TRIGGER:-P3D
END:VALARM
END:VEVENT
BEGIN:VEVENT
UID:huonghoa-event-14-chinhgio@huonghoa.vn
DTSTAMP:20261202T050000Z
DTSTART;TZID=Asia/Ho_Chi_Minh:20261213T103000
DTEND;TZID=Asia/Ho_Chi_Minh:20261213T140000
SUMMARY:Chinh gio ba noi Nguyen Thi Sen (05/11 Am lich)
LOCATION:Tu duong ho Doan
DESCRIPTION:Cung Chinh ky buoi trua. Mon yeu thich: Ca loc nuong trui, che dau trang.
BEGIN:VALARM
ACTION:DISPLAY
DESCRIPTION:Nhac truoc 1 ngay gio ba noi
TRIGGER:-P1D
END:VALARM
END:VEVENT
END:VCALENDAR
```

#### Cấu trúc dữ liệu JSON cho hồ sơ người quá cố (`Ancestor`)

Các đối tượng trao đổi giữa `client/` và `server/` tuân thủ cấu trúc chuẩn từ `client/src/types/ancestor.ts` và bao gồm thông tin âm dương song hành để kiểm tra `QD-01`:

```json
{
  "id": "nguyen-thi-sen",
  "fullName": "Nguyễn Thị Sen",
  "nickname": "Cụ Bà Nội",
  "gender": "female",
  "birthSolar": "1922-04-10",
  "deathSolar": "2004-12-16",
  "deathLunar": { "year": 2004, "month": 11, "day": 5, "leap": false },
  "leapPolicy": "ThangChinh",
  "generation": 1,
  "favoriteFoods": ["Cá lóc nướng trui", "Chè đậu trắng nước cốt dừa"],
  "status": "DangThoCung"
}
```

## 5. Thiết kế giao diện người dùng

### 5.1. Hệ thống thiết kế và quy chuẩn trợ năng

Giao diện ứng dụng Hương Hỏa được xây dựng trên bảng màu ấm gợi không gian bàn thờ và sổ gia phả truyền thống, kết hợp hai họ chữ `Lora` (tiêu đề, tên bài vị, câu chuyện) và `Be Vietnam Pro` (nội dung thao tác, bảng biểu).

| Nhóm Token | Tên biến và Mã màu | Vai trò trong giao diện | Kiểm tra tương phản / Quy chuẩn |
| :--- | :--- | :--- | :--- |
| Màu nền chính | `--cream: #fbf5e7`, `#fffaf0` | Nền trang tổng quan, thẻ công việc và khung lịch | Giảm lóa mắt khi người lớn tuổi đọc lâu |
| Màu chữ và hành động chính | `--green: #344b24`, `#24331b`, `#3b512a` | Chữ nội dung chính, nút xác nhận, trạng thái hoàn thành | Tỷ lệ tương phản trên nền `#fbf5e7` lớn hơn `8.5:1` (đạt WCAG AAA) |
| Màu vàng đồng và đường viền | `--gold: #a8894e`, `#b89c62` | Đường kẻ phân cách header, viền cuộn phả đồ, thẻ hiện tại | Phân tách vùng thông tin nhẹ nhàng |
| Màu son lịch và nhấn thờ cúng | `#a43b28`, `#934E3C` | Dấu son ngày giỗ trên tờ lịch bloc, nhãn mục nổi bật | Tỷ lệ tương phản trên nền sáng lớn hơn `5.2:1` (đạt WCAG AA) |
| Chế độ in A4 bàn thờ | `#11150f` trên nền `#ffffff` | Bản in `print.css` khổ A4 (phả đồ ngang, lịch giỗ dọc) | Cỡ chữ nội dung từ `14pt` trở lên, ẩn hoàn toàn thanh điều hướng web (`BR07`) |

Các quy chuẩn trợ năng áp dụng cho toàn bộ thành phần trong `client/src/styles/`:

- Kích thước vùng chạm tối thiểu `44x44px` trên các nút chuyển tháng lịch (`calendar-month-switcher button`), ô tích việc cần lo (`home-task`) và nút hành động di động.
- Hiển thị vòng viền tiêu điểm (`outline: 2px solid #b58b45`) khi điều hướng bằng bàn phím (`:focus-visible`).
- Thiết kế khung cố định tỉ lệ `1672px` tự co giãn theo chiều rộng màn hình và quy tắc đáp ứng cho thiết bị di động (`responsive.css`) từ `360px` trở lên.

### 5.2. Sơ đồ luồng điều hướng màn hình

Người dùng thành viên đi qua màn hình giới thiệu và đăng nhập để vào không gian gia đình bốn màn hình chính (`Trang chủ`, `Lịch giỗ`, `Chuẩn bị`, `Gia đình`), trong khi khách mời ở xa truy cập thẳng trang xác nhận tham dự qua đường dẫn riêng.

```mermaid
flowchart LR
    Landing["LandingPage\n(4 câu chuyện Hương Hỏa)"] -->|"Nút Đăng nhập / Bắt đầu"| Auth["AuthPage\n(Đăng nhập / Đăng ký)"]
    Auth -->|"Xác thực thành công"| Home["HomePage\n(Chào thành viên, Giỗ sắp tới, Việc của tôi)"]

    Home <-->|"Thanh AppHeader"| Calendar["CalendarPage\n(Tờ lịch bloc, Dấu son ngày giỗ, Chi tiết tháng)"]
    Home <-->|"Xem kế hoạch / Tất cả việc"| Prep["PreparationPage\n(Tab Việc cần lo & Tab Mời bà con)"]
    Calendar <-->|"Nút Xem kế hoạch / Quay lại"| Prep
    Home <-->|"Thanh AppHeader"| Family["FamilyPage\n(Tab Gia phả cuộn & Tab Thành viên)"]

    Family -->|"Nút In phả đồ / In lịch"| PrintView["Chế độ In A4\n(@media print)"]
    Prep -->|"Mở hộp thoại"| Modals["4 Modals: Thêm việc, Thêm nhà, Đã mời, Phản hồi"]
    GuestLink["Link mời /rsvp/:token"] -->|"Không cần đăng nhập"| RsvpPage["Trang Thiệp mời & RSVP Khách"]
```

### 5.3. Đặc tả bố cục các màn hình chính và chế độ in A4

Bảy màn hình và giao diện in của hệ thống ánh xạ trực tiếp từ các yêu cầu nghiệp vụ sang các thành phần React hiện có và kế hoạch mở rộng ở Sprint 2:

| Màn hình / Giao diện | Tệp mã nguồn | Bố cục và thành phần chức năng | Quy định và NFR đáp ứng |
| :--- | :--- | :--- | :--- |
| 1. Trang giới thiệu | `features/landing/LandingPage.tsx` | Thanh tiêu đề cố định; 4 màn hình kể chuyện cuộn dính (`ScrollShowcase`); chân trang minh họa làng quê và thông tin liên hệ. | `NFR-01` (tiếng Việt thuần túy) |
| 2. Đăng nhập & Đăng ký | `features/auth/AuthPage.tsx` | Chia 2 cột: tranh minh họa các thế hệ bên trái, biểu mẫu đăng nhập/đăng ký có nút bật tắt hiện mật khẩu bên phải. | `QD-11`, `NFR-04` |
| 3. Tổng quan gia đình | `features/home/HomePage.tsx` | Bộ chọn chi họ (`Nhà họ Đoàn`), khung ngày giỗ sắp tới (tên lễ giỗ, ngày dương, ngày âm, địa điểm) và thẻ 3 việc cần làm trước hạn. | `US03`, `FR-05` |
| 4. Lịch giỗ gia đình | `features/calendar/CalendarPage.tsx` | Lịch bloc 6 tuần x 7 ngày có nút chuyển tháng và dấu son tròn đỏ ở ngày giỗ; cột phải liệt kê ngày giỗ trong tháng và thẻ chi tiết ngày được chọn. | `QD-03`, `QD-04`, `QD-05` |
| 5. Chuẩn bị đám giỗ | `features/preparation/PreparationPage.tsx` | Chọn dịp giỗ, chuyển 2 tab `Việc cần lo` (danh sách việc kèm toast hoàn tác) và `Mời bà con` (nhà chưa mời, đã mời, tổng người về); 4 hộp thoại modal nhập liệu. | `QD-08`, `QD-09` |
| 6. Gia phả & Thành viên | `features/family/FamilyPage.tsx` | Hai tab: `Gia phả` hiển thị cuộn giấy mở ngang (`3750ms`) 3 thế hệ trên nền phượng hoàng/thư pháp; `Thành viên` có ô tìm kiếm, lọc theo đời và khung hồ sơ chi tiết bên phải. | `QD-02`, `BR05`, `BR06` |
| 7. Bản in A4 (Phả đồ & Lịch giỗ) | `styles/print.css` | Ẩn `AppHeader`, thanh công cụ và trục cuộn; tự co tỷ lệ vừa khít khổ giấy A4 ngang cho phả đồ hoặc khổ A4 dọc chữ `>= 14pt` cho bảng lịch giỗ dán cạnh bàn thờ. | `BR07`, `US05`, `NFR-05` |

Trên chế độ in A4 dán cạnh bàn thờ (`BR07`), bảng lịch giỗ cả năm loại bỏ toàn bộ thanh điều hướng, nút bấm và ô tìm kiếm để giữ lại đúng 6 cột thông tin thiết yếu cho người lớn tuổi: `STT`, `Họ tên và Tôn xưng`, `Ngày giỗ Âm lịch`, `Ngày Tiên thường và Chính giỗ Dương lịch`, `Phân loại giỗ`, và `Địa điểm / Ghi chú chuẩn bị`.
