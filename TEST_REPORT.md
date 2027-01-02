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
| TEST-019 | Đóng gói bộ cài Windows NSIS | GitHub Actions `windows-latest` | PASS |
| TEST-020 | Cài im lặng bản .exe và chạy bài tự kiểm tra trên Windows | GitHub Actions | PASS |
| TEST-021 | Tạo GitHub Release với latest.yml | GitHub Actions | PASS |
| TEST-022 | Cập nhật từ bản cũ lên bản mới trong ứng dụng | GitHub Actions: cài 1.0.0, app tự cập nhật | PASS (xem mục CI) |
| TEST-026 | Chế độ thử: dữ liệu tách khỏi LIVE, giả lập người xem, nhớ chế độ sau khi mở lại, xoá dữ liệu thử | `Backend/tests/testmode.test.ts` | PASS |
| TEST-027 | Chế độ thử trong game thật: nhãn, giả lập 8 người xem, Kiểm tra trước khi LIVE 15/15 (91 giây, CPU), chuyển về LIVE từ Bảng điều khiển | Playwright + Chromium | PASS |
| TEST-028 | Tháp cờ: đi bộ qua cổng vào dưới chóp (x −12 → 12.3), tường dây cờ chặn ở chỗ khác (z −54.2), bên trong đi lại được; tự kiểm tra Electron 15/15 | Playwright + Electron | PASS |
| TEST-029 | Chế độ chụp ảnh: nhân vật đứng yên, quay mặt về máy ảnh; dáng nam (khoanh tay, dạng chân) và nữ (chống hông, giơ tay) đúng theo giới tính; tự kiểm tra Electron 15/15 | Playwright + Electron | PASS |
| TEST-030 | Bến xe và tốc độ: lưu bến và tốc độ hợp lệ, từ chối giá trị sai | `Backend/tests/station.test.ts` | PASS |
| TEST-031 | Kết thúc chuyến ở tốc độ 3x: về bến (Mỹ Đình, Giáp Bát) → cửa mở → 10 khách xuống, vẫy tay → lơ xe xuống → màn đen → tải bến xe (6 s) → *Bắt đầu chuyến mới từ bến* → về đường ở điểm xuất phát, trạng thái đón khách | Playwright + Chromium | PASS |
| TEST-032 | Đường vòng khép kín: hình dạng, độ cao, điểm dừng ở s và s + 4 200 m trùng nhau; chỗ nối không dốc hơn địa hình nơi khác | `Game/tests/game.test.ts` | PASS |
| TEST-033 | Trong game: chạy qua chỗ nối (s 4 223 m) không có vết nứt; về bến ở s 4 259,6 m giống hệt điểm xuất phát; bản đồ lớn vẽ thành vòng | Playwright + Chromium | PASS |
| TEST-034 | 40 sự kiện giả lập còn trong hàng đợi lúc chuyển sang LIVE: LIVE không nhận cái nào, cả 40 vào dữ liệu thử; sự kiện giả lập lạc sau khi chuyển bị bỏ (test hỏng trước khi sửa, đạt sau khi sửa) | `Backend/tests/testmode.test.ts` | PASS |
| TEST-037 | Chuyến mới trống khách; khách cũ phải LÊN XE lại, xe yêu cầu quà phải tặng lại; "Về bến" từ giữa đường đưa lơ xe về bến; mở lại game sau chuyến đã xong thì bắt đầu chuyến mới | Vitest + Playwright | PASS |
| TEST-036 | Tập hợp check-in: khách xếp hàng 2×5 trước lơ xe, xong thì check-in một lần cho mỗi người, chỉ ở khu tham quan | Vitest + Playwright | PASS |
| TEST-035 | Chó bên đường: xuất hiện theo nhóm ở đoạn có nhà; dáng đi, ngồi, nằm, chơi đúng; không xuống mặt đường; tự kiểm tra Electron 15/15 | Playwright + Electron | PASS |
| TEST-023 | Kết nối TikTok LIVE thật | Cần tài khoản và phiên LIVE thật | NOT RUN |
| TEST-024 | Thu hình bằng LIVE Studio / OBS | Cần máy Windows có giao diện | NOT RUN |
| TEST-025 | FPS trên GPU thật | Môi trường không có GPU | NOT RUN |

Ảnh chụp từ bài tự kiểm tra trên Windows được lưu trong artifact `self-test` của mỗi lần chạy GitHub Actions.

## CI (GitHub Actions, windows-latest, không có GPU – dựng hình bằng SwiftShader)

- [Lần chạy 52784471089](https://github.com/trinhngocninhson/BUS-TRIP-VN/actions/runs/52784471089), bản 1.0.0: typecheck, 31 unit test, build, đóng gói NSIS **PASS**; cài im lặng vào `%LOCALAPPDATA%\Programs\bus-trip-vietnam-3d`, chạy bài tự kiểm tra trên bản đã cài: **15/15 mục PASS** (platform win32, ~7 phút); tạo [Release v1.0.0](https://github.com/trinhngocninhson/BUS-TRIP-VN/releases/tag/v1.0.0) với `BusTripVietnam3D-Setup-1.0.0.exe`, `.blockmap`, `latest.yml` **PASS** (TEST-019, 020, 021).
- [Lần chạy 52786755617](https://github.com/trinhngocninhson/BUS-TRIP-VN/actions/runs/52786755617), bản 1.0.1: bài tự kiểm tra **quá 15 phút → FAIL**, không tạo Release. Không lấy được nhật ký để biết bước nào chậm; đã thêm nhật ký tiến trình.
- [Lần chạy 52790280253](https://github.com/trinhngocninhson/BUS-TRIP-VN/actions/runs/52790280253), bản 1.0.1: tự kiểm tra **15/15 PASS** trong 445 giây (máy CI dựng hình bằng CPU, chỉ ~0,4 FPS); tạo [Release v1.0.1](https://github.com/trinhngocninhson/BUS-TRIP-VN/releases/tag/v1.0.1). Job cập nhật: bản 1.0.0 đã cài **tự tìm thấy 1.0.1, tải về (kiểm tra SHA-512) và chạy trình cài đặt**; script CI báo lỗi vì đọc file .exe đúng lúc đang bị thay — lỗi của script kiểm tra, đã sửa.
- [Lần chạy 52792338522](https://github.com/trinhngocninhson/BUS-TRIP-VN/actions/runs/52792338522): tự kiểm tra 1.0.1 **PASS**; job cập nhật: cài bản 1.0.0 từ Release, chạy ứng dụng → ứng dụng báo `available 1.0.1` → `ready` → `installing`, sau đó file đã cài có phiên bản **1.0.1.0** (**TEST-022 PASS**). Job vẫn báo đỏ vì script so `1.0.1.0` với `1.0.1`; đã sửa phép so sánh.
- [Lần chạy 52795125715](https://github.com/trinhngocninhson/BUS-TRIP-VN/actions/runs/52795125715): **cả hai job xanh**. Tự kiểm tra 1.0.1 15/15 PASS (351 giây); job cập nhật: `Updated v1.0.0 -> 1.0.1.0 through the in-app updater`.
