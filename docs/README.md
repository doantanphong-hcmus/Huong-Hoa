# Trung tâm Tài liệu Hương Hỏa (Single Source of Truth)

Thư mục `docs/` được tổ chức theo nguyên tắc **Một chủ đề – Một nguồn sự thật (SSOT)**. Mọi tài liệu kỹ thuật sống nằm trong các thư mục chuyên đề dưới đây và phản ánh trực tiếp mã nguồn trên nhánh `main`.

## 1. Bản đồ Tài liệu Kỹ thuật Sống (SSOT)

| Chủ đề | Tài liệu SSOT | Chủ sở hữu (Owner) | Phạm vi |
| --- | --- | --- | --- |
| **Tổng quan repo** | [README.md](../README.md) & [client/README.md](../client/README.md) | Tech Lead / FE | Giới thiệu dự án, quick start, lệnh check |
| **Kiến trúc hệ thống** | [architecture/system-architecture.md](architecture/system-architecture.md) & [system-architecture.svg](architecture/system-architecture.svg) | Tech Lead | Kiến trúc 3 tầng React 19 → NestJS 12 → Supabase, luồng `x-family-id` |
| **ADR Thanh toán & Bảo mật** | [architecture/adr-payment-and-security.md](architecture/adr-payment-and-security.md) | Tech Lead / BE | So sánh PayOS/VNPay/SePay, schema `payment_transactions`, rate-limit & email verify |
| **Đặc tả REST API** | [api/api-reference.md](api/api-reference.md) | BE Lead | Toàn bộ endpoints `/api/*`, `FamilyAccessGuard`, DTOs, mã lỗi |
| **Thiết lập Supabase** | [database/supabase-setup.md](database/supabase-setup.md) | BE / DB Lead | Biến môi trường, thứ tự chạy 11 migrations, seed dữ liệu |
| **Schema & Migrations** | [database/schema-and-migrations.md](database/schema-and-migrations.md) | BE / DB Lead | 10 bảng thực tế, RPCs, RLS policies, private Storage `portraits` & `memories` |
| **Hướng dẫn phát triển** | [guides/development.md](guides/development.md) | Tech Lead / DevOps | Node 22, `.env`, Docker Compose, seed & workflow phát triển |
| **Kiểm thử & QA** | [guides/testing-and-qa.md](guides/testing-and-qa.md) | QA / BE / FE | Vitest, Supertest, PGlite (`test:db`, `test:migrations`), client `check`, checklist QA |
| **Kế hoạch Sprint 3** | [sprints/sprint-3-plan.md](sprints/sprint-3-plan.md) | PM / Tech Lead | Backlog `S3-01`..`S3-12`, lộ trình 2 tuần, Risk Register, DoD |
| **Theo dõi Sprint 3** | [sprints/sprint-3-tracking.md](sprints/sprint-3-tracking.md) | PM / Cả nhóm | Bảng trạng thái sống của Sprint 3 (cập nhật theo PR) |
| **Quy trình & Doc-Sync** | [sprints/doc-reorg-and-process.md](sprints/doc-reorg-and-process.md) | PM / Tech Lead | Quy tắc Git, CI, Contract-First và PR Doc-Sync Checklist |

## 2. Tài liệu Quản trị & Kiểm toán Sprint 3 (PM Deliverables)

Các báo cáo điều hành và kế hoạch gốc của đợt tái cấu trúc được giữ nguyên đường dẫn để bảo toàn liên kết:

- [Document_Audit_Report.md](Document_Audit_Report.md) ([HTML](Document_Audit_Report.html)) — Báo cáo kiểm toán toàn bộ 34 tài liệu đối chiếu với mã nguồn.
- [Sprint3_And_Process_Plan.md](Sprint3_And_Process_Plan.md) ([HTML](Sprint3_And_Process_Plan.html)) — Kế hoạch gốc Tái cấu trúc Tài liệu, Sprint 3 & Cải tiến Quy trình.

## 3. Khu vực Lưu trữ Đóng băng (`docs/archive/`)

> **Cảnh báo:** Toàn bộ tài liệu trong `docs/archive/` là bản chụp lịch sử ở trạng thái **chỉ đọc (`read-only`)**. Tuyệt đối **không** dùng làm căn cứ triển khai kỹ thuật hiện tại.

- `docs/archive/sprint-0/` — `notes.md`, `requirements.md` (thiết kế TypeORM/Members ban đầu).
- `docs/archive/sprint-2/` — `s2-02-acceptance.md`, `s2-02-pr-description.md`, `s2-03-pr-description.md`, `Sprint2_Tracking.md` (bản ghi cuối Sprint 2).
- `docs/archive/ui-ux-audit-2026-12-09/` — `OVERVIEW.md`, `DESIGN-SYSTEM-REVIEW.md`, `IMPROVEMENT-ROADMAP.md`, `ALL-ISSUES.md` (ảnh chụp UI/UX audit trước `bc48e58`/`f4a85ad`).
- `docs/archive/academic/` — `S0-12.md`, `Analysis_Report.md`, `Design_Report.md` (báo cáo học phần NMCNPM, gắn nhãn `[ACADEMIC COURSE REPORT - NOT CODE SSOT]`).

## 4. Quy ước cập nhật tài liệu

1. Mỗi PR chạm DB/migration, API/DTO, biến môi trường hoặc script build/test bắt buộc kiểm tra và cập nhật tài liệu SSOT tương ứng trong cùng PR theo **PR Doc-Sync Checklist**.
2. Nội dung đề xuất tương lai chưa có trên `main` phải gắn nhãn rõ `[PROPOSED]`.
3. Không tạo các tệp ghi chú/theo dõi rời rạc ở gốc `docs/` hoặc xuất tệp HTML tạm vào git (đã chặn qua `.gitignore`).
