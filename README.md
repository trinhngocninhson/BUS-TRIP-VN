# BUS TRIP VIETNAM 3D

Game 3D cho livestream TikTok: bạn đóng vai lơ xe, đón người xem lên xe và đưa cả đoàn tới **Chùa Thạch Long** (xã Tân Kỳ, tỉnh Thái Nguyên), rồi quay lại xe đi tiếp.

## Tải về và cài đặt (Windows 10/11 64-bit)

1. Tải bản mới nhất: **[BusTripVietnam3D-Setup.exe](https://github.com/trinhngocninhson/BUS-TRIP-VN/releases/latest/download/BusTripVietnam3D-Setup.exe)** (hoặc vào [trang Releases](https://github.com/trinhngocninhson/BUS-TRIP-VN/releases)).
2. Chạy file vừa tải. Windows có thể hiện “Windows protected your PC” vì phần mềm chưa có chữ ký số: bấm **More info → Run anyway**.
3. Phần mềm tự cài vào máy (không cần quyền quản trị) và tạo biểu tượng trên màn hình.

## Cập nhật ngay trong phần mềm

Phần mềm tự kiểm tra bản mới trên GitHub mỗi khi mở. Khi có bản mới, trong **menu Esc** của game hoặc **Bảng điều khiển → Cài đặt, cập nhật** bấm **Tải về**, rồi **Cài và khởi động lại**. Dữ liệu (khách, hộ chiếu, ảnh, cài đặt) được sao lưu trước khi cập nhật và giữ nguyên sau khi cập nhật.

## Bắt đầu nhanh

1. Mở **BUS TRIP VIETNAM 3D**. Game mở cửa sổ chính; bấm **Mở bảng điều khiển (Admin)** để mở cửa sổ quản trị riêng.
2. Người xem bình luận **LÊN XE** để nhận ghế miễn phí (hiện chỉ đọc được bình luận qua chế độ thử nghiệm, xem bên dưới; bạn cũng có thể thêm khách thủ công ở Bảng điều khiển → Tổng quan).
3. Trong game: W A S D đi, chuột nhìn, E tương tác, C đổi camera (ở camera tự do và chế độ chụp ảnh, nhân vật đứng yên; khi chụp ảnh, nhân vật và khách gần đó quay mặt về máy ảnh và tự tạo dáng: nam khoanh tay dạng chân, nữ chống hông giơ tay vui vẻ), M bản đồ, Esc menu. Bấm **Khởi hành** (Bảng điều khiển) hoặc E ở ghế tài xế.
4. Tới chùa, xe dừng; mở cửa xe (E) để cả đoàn xuống tham quan. Hết giờ, cả đoàn lên xe đi tiếp.
5. Phát LIVE: dùng TikTok LIVE Studio hoặc OBS, chọn **Window capture → BUS TRIP VIETNAM 3D** ([hướng dẫn](Docs/Guides/LIVE_STUDIO_OBS.md)).

## Bến xe và tốc độ chuyến đi

Bảng điều khiển → **Tuyến đường, thời tiết** → **Điểm đến**: Chùa Thạch Long, Tràng An, Bà Nà Hills, Phố cổ Hội An, Thác Bản Giốc, Mũi Sa Vĩ. Xe còn ở bến thì đổi ngay chuyến này, xe đã chạy thì áp dụng từ chuyến sau.

Bảng điều khiển → **Tuyến đường, thời tiết** → **Bến xe xuất phát và kết thúc** (6 bến) và **Tốc độ chuyến đi** (1x, 1,5x, 2x, 3x, 5x). Đường là một vòng khép kín 4,2 km: xe đi từ bến tới Chùa Thạch Long, đi tiếp hết vòng rồi về lại đúng bến xuất phát. Tới bến, khách tự xuống xe và vẫy tay chào. Khi bạn (lơ xe) bước xuống, game chuyển sang không gian bến xe; đứng ở cửa xe bấm **E** để bắt đầu chuyến mới.

## Tập dượt trước khi LIVE (Chế độ thử)

Bảng điều khiển → **Chế độ thử** → **Vào chế độ thử**. Chế độ này dùng bộ dữ liệu riêng, game hiện nhãn **CHẾ ĐỘ THỬ** ở đáy màn hình.

1. **Giả lập người xem**: chọn số người và số bình luận mỗi phút, bấm **Bắt đầu giả lập**. Người xem ảo (tên có “(thử)”) lên xe, chat, check-in, chụp ảnh, bình chọn, tặng quà.
2. **Kiểm tra trước khi LIVE**: game tự chạy một chuyến tới điểm đến đang chọn rồi quay lại, báo **ĐẠT** hoặc bước nào lỗi.
3. **Xoá dữ liệu thử** khi muốn tập lại từ đầu.
4. Xong thì bấm **Chuyển sang LIVE** (thanh trên cùng). Dữ liệu thử không lẫn vào dữ liệu LIVE. Phần mềm nhớ chế độ đang dùng khi mở lại.

Hướng dẫn chi tiết: [Docs/Guides/TEST_MODE.md](Docs/Guides/TEST_MODE.md).

## Cần biết trước khi dùng

- **Kết nối TikTok LIVE là thử nghiệm, chưa kiểm chứng trên phiên LIVE thật.** TikTok không công bố API cho bình luận/quà LIVE. Phần mềm chỉ đọc bình luận đang hiển thị trên trang LIVE trong một cửa sổ riêng do bạn tự đăng nhập; quà phải xác nhận thủ công. Xem [TIKTOK_CAPABILITY_MATRIX.md](TIKTOK_CAPABILITY_MATRIX.md).
- Đồ họa dựng bằng **Three.js (WebGL2)** trong Electron, không phải Unreal Engine 5. Mọi mô hình là tự dựng bằng code; chùa là **phỏng dựng** dựa trên ảnh tham khảo và báo chí, không phải bản quét thật. Xem [DECISIONS.md](DECISIONS.md).
- Chưa có chữ ký số nên Windows SmartScreen sẽ cảnh báo lần đầu.

## Tài liệu

[Kế hoạch](PROJECT_PLAN.md) · [Kiến trúc](ARCHITECTURE.md) · [Quyết định](DECISIONS.md) · [Rủi ro](RISK_REGISTER.md) · [Năng lực TikTok](TIKTOK_CAPABILITY_MATRIX.md) · [Kiểm thử](TEST_REPORT.md) · [Việc tiếp theo](NEXT_STEPS.md) · [Nhật ký](WORK_LOG.md) · [Thay đổi](CHANGELOG.md)

Hướng dẫn: [Cài đặt và cập nhật](Docs/Guides/INSTALL_UPDATE.md) · [Xe và quy tắc quà](Docs/Guides/VEHICLES_GIFTS.md) · [Kết nối TikTok](Docs/Guides/TIKTOK_CONNECT.md) · [LIVE Studio/OBS](Docs/Guides/LIVE_STUDIO_OBS.md) · [Sao lưu/Khôi phục](Docs/Guides/BACKUP_RESTORE.md)

## Dành cho người phát triển

```bash
npm ci
npm run typecheck && npm test
npm start            # chạy bản desktop (Electron)
npm run dev:server   # chỉ backend + web, mở link in ra trong trình duyệt
```

Mỗi lần đẩy code lên nhánh `main` (hoặc nhánh phát triển), GitHub Actions dựng bản cài Windows, cài thử và chạy bài tự kiểm tra trọn chuyến. Nếu số phiên bản trong `package.json` chưa có Release, workflow tự tạo Release mới, và các máy đã cài sẽ nhận cập nhật.

## Nguồn mô hình người
Khuôn người, da, mắt, tóc và vài món đồ cơ bản lấy từ [MakeHuman](http://www.makehumancommunity.org) và các gói cộng đồng của MakeHuman, giấy phép CC0 1.0 (tác giả tóc/đồ: culturalibre, Margaret Toigo, RehmanPolanski, Elvaerwyn, mindfront…). Trang phục, giày và phụ kiện theo mẫu được dựng riêng cho game, script nằm ở `Scripts/people`.
