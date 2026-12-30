# Năng lực kết nối TikTok LIVE

Kiểm tra ngày 30/12/2026. Trang tài liệu developers.tiktok.com không truy cập được từ môi trường phát triển; tìm kiếm không thấy scope nào cho bình luận hay quà LIVE. **Chưa thử với tài khoản TikTok thật.**

| Sự kiện / dữ liệu | Nguồn | Chính thức? | Quyền cần | Có trên tài khoản thử? | Độ tin cậy | Rủi ro | Phương án dự phòng |
|---|---|---|---|---|---|---|---|
| Bình luận + tên hiển thị | Trang LIVE trong cửa sổ riêng (đọc giao diện) | VISIBLE_UI_AUTOMATION | Chủ LIVE tự đăng nhập | Chưa kiểm chứng | Thấp–trung bình | Điều khoản, đổi giao diện | Nhập thủ công (MANUAL) |
| Ảnh đại diện | Ảnh trên dòng bình luận | VISIBLE_UI_AUTOMATION | như trên | Chưa kiểm chứng | Thấp | như trên | Ảnh chữ cái tự tạo |
| Quà tặng | Chủ LIVE xác nhận trong Admin | MANUAL_ONLY | – | – | Cao (do người xác nhận) | Nhầm tên | Nhật ký nguồn MANUAL |
| Like, share, follow | – | NOT_AVAILABLE | – | – | – | – | – |
| Danh sách người xem | – | NOT_AVAILABLE | – | – | – | – | – |
| API chính thức cho LIVE | Không tìm thấy | NOT_AVAILABLE | – | – | – | – | Theo dõi tài liệu TikTok |
| Thư viện bên thứ ba (WebSocket không chính thức) | Không dùng | THIRD_PARTY_UNOFFICIAL | – | – | – | Cao | Không tích hợp |
| Chế độ giả lập | Chỉ bản phát triển, gắn nhãn SIMULATOR | – | – | – | – | – | – |
