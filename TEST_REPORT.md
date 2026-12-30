# Báo cáo kiểm thử

Ngày 30/12/2026. PASS = đã chạy và có bằng chứng; NOT RUN = chưa chạy được, kèm lý do.

| ID | Nội dung | Cách kiểm | Kết quả |
|---|---|---|---|
| TEST-001 | Kiểm tra kiểu TypeScript toàn dự án | `npx tsc --noEmit` | PASS |
| TEST-002 | Unit test backend (chuyến, ghế, hàng chờ, quy tắc quà, rủ bạn, bình chọn, sao lưu/khôi phục, migration) | `npx vitest run` | PASS |
| TEST-003 | Unit test hàng đợi kết nối, khử trùng lặp, phân tích bình luận | vitest | PASS |
| TEST-004 | Unit test điều phối cảnh, tài xế, tuyến đường | vitest (tổng 31/31) | PASS |
| TEST-005 | Dựng web + desktop | `npm run build` | PASS |
| TEST-006 | Game tải thế giới đường, xe, khách | Chromium (SwiftShader), ảnh chụp | PASS |
| TEST-007 | Xe chạy, dừng đúng trạm | bài tự kiểm tra `busDrives`, `busStopsAtStop` | PASS |
| TEST-008 | Màn đen → chỉ còn thế giới Chùa Thạch Long | `destinationLoaded`, `onlyOneWorld` | PASS |
| TEST-009 | Khách xuống tham quan tại chùa | `passengersAtTemple` | PASS |
| TEST-010 | Đi bộ ở chùa | `walkedAtTemple` | PASS |
| TEST-011 | Chụp ảnh 3 tỉ lệ, lưu file | `photosSaved` | PASS |
| TEST-012 | Tập trung, quay lại đường, giữ nguyên khách/vị trí xe | `returnedToRoad`, `worldSwappedBack`, `tripStateKept` | PASS |
| TEST-013 | Xe chạy tiếp sau khi quay lại | `busResumes` | PASS |
| TEST-014 | Không có lỗi JavaScript trong cả chuyến | `noErrors` | PASS |
| TEST-015 | Ứng dụng Electron thật chạy trọn bài tự kiểm tra (Linux, xvfb) | `electron . --smoke-test` → 15/15, thoát mã 0 | PASS |
| TEST-016 | SQLite chạy trong Electron | như TEST-015 | PASS |
| TEST-017 | Bảng điều khiển mở đủ 22 trang, không lỗi, không chữ “undefined/NaN” | Playwright | PASS |
| TEST-018 | Lệnh thật từ Admin: thêm khách, sao lưu, tạo mã rủ bạn | Playwright | PASS |
| TEST-019 | Đóng gói bộ cài Windows NSIS | GitHub Actions `windows-latest` | Xem mục CI bên dưới |
| TEST-020 | Cài im lặng bản .exe và chạy bài tự kiểm tra trên Windows | GitHub Actions | Xem mục CI |
| TEST-021 | Tạo GitHub Release với latest.yml | GitHub Actions | Xem mục CI |
| TEST-022 | Cập nhật từ bản cũ lên bản mới trong ứng dụng | Xem mục CI | Xem mục CI |
| TEST-023 | Kết nối TikTok LIVE thật | Cần tài khoản và phiên LIVE thật | NOT RUN |
| TEST-024 | Thu hình bằng LIVE Studio / OBS | Cần máy Windows có giao diện | NOT RUN |
| TEST-025 | FPS trên GPU thật | Môi trường không có GPU | NOT RUN |

Ảnh chụp từ bài tự kiểm tra trên Windows được lưu trong artifact `self-test` của mỗi lần chạy GitHub Actions.

## CI (GitHub Actions, windows-latest, không có GPU – dựng hình bằng SwiftShader)

- [Lần chạy 52784471089](https://github.com/trinhngocninhson/BUS-TRIP-VN/actions/runs/52784471089), bản 1.0.0: typecheck, 31 unit test, build, đóng gói NSIS **PASS**; cài im lặng vào `%LOCALAPPDATA%\Programs\bus-trip-vietnam-3d`, chạy bài tự kiểm tra trên bản đã cài: **15/15 mục PASS** (platform win32, ~7 phút); tạo [Release v1.0.0](https://github.com/trinhngocninhson/BUS-TRIP-VN/releases/tag/v1.0.0) với `BusTripVietnam3D-Setup-1.0.0.exe`, `.blockmap`, `latest.yml` **PASS** (TEST-019, 020, 021).
- TEST-022 (cập nhật 1.0.0 → 1.0.1 qua trình cập nhật trong ứng dụng): xem lần chạy của bản 1.0.1.
