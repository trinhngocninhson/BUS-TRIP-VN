# Kiến trúc

```
Electron main (Desktop/)
 ├─ Backend (Backend/src) – HTTP + WebSocket chỉ nghe 127.0.0.1, token phiên ngẫu nhiên, SQLite (node:sqlite)
 │    ├─ engine: chuyến, ghế, hàng chờ, quy tắc quà, nhiệm vụ, sự kiện, bình chọn, rủ bạn, hộ chiếu, bảng xếp hạng
 │    └─ db: migrations, sao lưu tự động (mở app, mỗi giờ, khi đóng, trước cập nhật), khôi phục
 ├─ TikTokConnector – hàng đợi sự kiện, khử trùng lặp; adapter đọc giao diện LIVE (thử nghiệm, opt-in)
 ├─ Updater – electron-updater + GitHub Releases (latest.yml, kiểm tra SHA-512)
 ├─ Cửa sổ Game (Game/) – Three.js WebGL2
 │    SceneCoordinator: chỉ một thế giới tồn tại tại một thời điểm; màn hình đen khi chưa sẵn sàng
 │    RoadWorld (đường liên tục, tải theo đoạn) ⇄ ThachLongWorld
 └─ Cửa sổ Admin (Admin/) – React
Shared/ – kiểu dữ liệu, danh sách xe, tuyến đường dùng chung
```

- Game và Admin chỉ nói chuyện với backend qua `/api/cmd` và WebSocket; mọi nút trong Admin gọi một lệnh thật và được ghi vào nhật ký quản trị.
- Dữ liệu nằm ở `%APPDATA%\BUS TRIP VIETNAM 3D\data` (SQLite, ảnh, sao lưu). Cập nhật phần mềm không chạm vào thư mục này.
- Cửa sổ chạy với `contextIsolation`, `sandbox`, chặn điều hướng ra ngoài; cửa sổ TikTok dùng hồ sơ riêng `persist:tiktok`, không đọc/ghi cookie hay mật khẩu.
