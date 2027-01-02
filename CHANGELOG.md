# Thay đổi

## 1.2.4 – 03/01/2027
- **Sửa cửa sổ TikTok bị tải lại nhiều lần rồi ngừng nhận bình luận**:
  - Khi TikTok tự chuyển hướng lúc đang mở, game tưởng là lỗi nên tải lại trang tới 3 lần rồi ngừng đọc. Nay không còn tải lại.
  - Game đọc được bình luận cả khi trang LIVE chưa tải xong hẳn (trước đây lệnh đọc có thể treo mãi).
  - Nhấn **Kết nối** lúc đang đọc tốt không làm tải lại trang nữa.
- Nếu trang TikTok bị trống, trạng thái báo đúng là đang trống, không còn ghi RECEIVING. Game tự mở lại tối đa 3 lần, cách nhau thưa dần, rồi hướng dẫn cách xử lý.
- Trang tải lại giữa chừng: bình luận đến trong lúc đó vẫn được nhận, bình luận cũ không bị tính lại.
- Phiên LIVE còn vắng: bình luận đầu tiên không còn bị bỏ qua.
- app.log ghi lại các lần trang TikTok tải lại và lỗi tải trang (chỉ ghi đường dẫn, không ghi thông tin đăng nhập).

## 1.2.3 – 02/01/2027
- **Sửa lỗi bình luận LÊN XE trên TikTok LIVE không được nhận** khi người xem có huy hiệu cạnh tên (ví dụ "No. 1").
  - Nguyên nhân: game đọc dính cả huy hiệu, thành "No. 1 LÊN XE", nên không hiểu lệnh. Mọi lệnh khác của người đó cũng bị.
  - Nay game chỉ lấy phần bình luận nằm dưới dòng tên, nên huy hiệu hạng, cấp độ, hội fan không còn lẫn vào.
- Bài tự kiểm tra trước khi phát hành có thêm bước đọc thử các kiểu bình luận này.

## 1.2.2 – 01/01/2027
- **Bà Nà Hills làm lại**:
  - Cầu vàng có hai bàn tay đá khổng lồ nâng cầu, ngón tay vươn cao hơn lan can, đá loang rêu. Trụ cầu thép xanh, tay đỡ mạ vàng.
  - Đi hết cầu là tới sân **lâu đài**: tháp tròn mái nhọn, tường răng cưa, bậc thang lên cổng vòm đi được tới tận cửa.
  - Hai bên sân là dãy phố đá cổ: toà tháp mái vòm, quán cà phê ô che, dây đèn sáng về đêm.

## 1.2.1 – 01/01/2027
- **Sửa lỗi nút G (tập hợp)**: khách không còn đi thẳng xuyên vật thể hay bay trên không. Khách đi theo lối đi thật, xuống cầu thang từng bậc, vòng qua lan can và tượng. Ai ở xa thì chạy, tới gần thì đi bộ; người cao tuổi chỉ rảo bước.
  - Chỗ xếp hàng luôn nằm trên nền đi được, kể cả khi lơ xe đứng giữa cầu thang hoặc trên cầu hẹp.
  - Lúc khách tự tham quan và lúc ra xe cũng đi theo lối thật như vậy.
- **Năm khu du lịch mới**: Khu du lịch Tràng An (Ninh Bình), Bà Nà Hills (Đà Nẵng), Phố cổ Hội An, Thác Bản Giốc (Cao Bằng), Mũi Sa Vĩ (Móng Cái). Cảnh phỏng dựng theo đặc trưng từng nơi, bố cục thu gọn, không phải bản đo đạc.
- **Chọn điểm đến** trong Bảng điều khiển → Tuyến đường, thời tiết. Kết quả bình chọn được xác nhận cũng đổi điểm đến. Biển đường, bản đồ, thông báo, ảnh, dấu check-in và câu đố đi theo điểm đến.

## 1.2.0 – 01/01/2027
- **Người ở bến xe cử động**: lấy điện thoại từ túi ra xem (bàn tay ngửa, máy nằm trong lòng bàn tay) rồi cất lại, ngó nghiêng xe cộ, vẫy tay, nói chuyện, đi một quãng ngắn rồi quay về chỗ cũ. Lúc đứng nghỉ vẫn đổi chân nhẹ nhàng.
- **Bến xe Miền Đông (TP. Hồ Chí Minh)**: sáu anh em đứng cạnh nhau, xung quanh là 5 ô tô và 1 mô tô thể thao, mỗi người nói chuyện riêng. Các bến ở Hà Nội và Thái Nguyên vẫn là bàn trà đá.
- Sáu người này là nhân vật hư cấu; xe do game tự thiết kế, không mang tên hãng.

## 1.1.1 – 31/12/2026
- **Sửa lỗi game đứng mãi ở màn hình đen "Đang khởi động…"** (có từ 1.1.0).
  - Nguyên nhân: bản 1.1.0 chờ nạp file nhân vật 3D trước khi bắt đầu nghe máy chủ trong máy. Nếu dữ liệu chuyến đi tới trước lúc nạp xong thì bị bỏ mất, và game chờ mãi.
  - Nay dữ liệu tới sớm được giữ lại và xử lý ngay khi game sẵn sàng.
- **Nhật ký khởi động**: từng bước khởi động kèm thời gian được ghi vào `app.log`.
- Nếu khởi động đứng quá 25 giây, màn hình nêu rõ lý do và có nút Thử lại, Bảng điều khiển, Kiểm tra cập nhật.
- Bài tự kiểm tra trước khi phát hành nay luôn thử đúng tình huống gây lỗi.

## 1.1.0 – 31/12/2026
- **Nhân vật mới**: hai khuôn người (nam, nữ) chung một bộ xương 15 khớp. Trang phục, giày, phụ kiện, tóc là các lớp riêng xếp chồng lên khuôn.
- **Tủ đồ may lại hoàn toàn** theo ảnh mẫu, 20 bộ phối sẵn gồm cả giày và phụ kiện:
  - Nam: blazer rộng + balo ca rô; áo sát nách + quần dù + túi đeo chéo; bomber + hoodie + mũ lông + dây chuyền sao; áo phao gile + boots cổ cao; áo thun + jeans rộng; sơ mi.
  - Nữ: cardigan gân + jeans ống loe + túi trần trám; áo một dây + quần dù; áo chấm bi xoè eo + ren trắng; váy hồng xếp tầng ren; váy trắng dây đan + giày đỏ; váy xanh phồng đính hoa; váy trắng nhiều tầng; váy nơ nhỏ + chuỗi ngọc trai; váy chấm bi lệch vai; áo dài.
  - Màu đổi ngẫu nhiên theo từng người. Trẻ em và người lớn tuổi chỉ mặc các bộ kín đáo, hợp tuổi.
- **Giới tính và độ tuổi** của người xem: khách tự gõ trong chat ("nữ 25", "LÊN XE nam 40", "bé gái"), bạn chọn trong Bảng điều khiển → Hành khách, đoán giới tính theo tên hiển thị, không có gì thì ngẫu nhiên. TikTok không cung cấp hai thông tin này và game không đoán từ ảnh.
- **Khuôn mặt dùng ảnh đại diện TikTok** của người xem (tắt được trong Bảng điều khiển). Chưa tải được ảnh thì dùng mặt mặc định.
- Khi ngồi, váy ôm theo chân và phủ tới gối; túi xách và balo được cất đi.
- Chủ quán, khách quán trà, tài xế, lơ xe cũng dùng nhân vật mới.

## 1.0.14 – 31/12/2026
- **Đồ họa điện ảnh** (tự bật theo mức đồ họa; mức THẤP chỉ có chỉnh màu, bóng mềm nhẹ và nước văng ít):
  - **Đường ướt / khô**: khi mưa, mặt đường ướt dần theo từng mảng và bóng loáng phản chiếu bầu trời. Vũng nước nằm trong vệt bánh xe thì phẳng và bóng như gương. Chỗ khô vẫn nhám, không bóng.
  - **Ambient occlusion** (CAO, SIÊU CAO): bóng râm tiếp xúc dưới mái hiên, mái chờ bến xe, gầm xe, khe giữa các xe.
  - **Bầu trời HDR, hoàng hôn**: quầng sáng quanh mặt trời, dải chân trời cam đỏ, vòm hồng phía đối diện, mây được nắng chiều rọi từ dưới lên. Ánh sáng môi trường lấy từ chính bầu trời này.
    - Đổi giờ thì trời chuyển dần, nên thấy được hoàng hôn kéo về.
    - Bảng điều khiển có nút nhanh: Bình minh, Sáng, Trưa, Hoàng hôn, Chạng vạng, Đêm.
  - **Bóng mềm**: bóng nhà, cây bên đường có viền mờ tự nhiên.
  - **Tán lá phát sáng** (subsurface scattering): lá và cỏ ngược nắng sáng vàng xanh.
  - **Nước văng theo bánh xe** khi đường ướt: tia nước và hơi nước sau từng bánh, mạnh dần theo tốc độ.
  - **Tia nắng xuyên tán cây** (TRUNG BÌNH trở lên), rõ nhất khi nhìn về phía mặt trời lúc chiều.
  - **Mờ chuyển động** (TRUNG BÌNH trở lên): cảnh vật bên đường nhoè theo tốc độ xe. Xe buýt và người trong xe vẫn nét, xoay camera bằng chuột không bị nhoè.
  - **Chỉnh màu kiểu phim**: vùng tối hơi xanh ngọc, vùng sáng ấm, tương phản mềm, viền tối ống kính, hạt phim mịn.

## 1.0.13 – 31/12/2026
- **Mặt đường sinh bằng procedural noise**: thêm vết loang (chỗ bạc màu, chỗ sẫm), vết nứt, vết dầu và vệt lốp giữa mỗi làn, vài miếng vá đường, hạt đá khi nhìn gần, độ nhám thay đổi theo chỗ.
  - Hoa văn gắn theo toạ độ của con đường, nên khi xe chạy, mặt đường dưới gầm trôi ra sau theo tốc độ. Mảng xám đồng đều dưới xe không còn trông như đứng yên đi theo xe.
  - Tự mờ dần ở xa để không bị nhiễu răng cưa.

## 1.0.12 – 30/12/2026
- **Quán trà đá – cốc trà đá đúng chỗ**: mỗi người có một cốc thủy tinh (trà, đá viên) đặt trên bàn trước mặt.
  - Thỉnh thoảng (mỗi 7–21 giây, không trùng lúc đang kể chuyện), người đó cúi người với tay cầm cốc, đưa lên miệng, ngửa đầu nhấp một ngụm rồi đặt cốc về chỗ cũ.
  - Ghế kê sát bàn hơn cho vừa tầm tay.
  - Trước đây cốc gắn cứng vào cẳng tay nên bị nằm ngang và lơ lửng.
- Dây chuyền vàng đeo trên ngực, không xoay lệch theo cổ khi quay đầu nữa. Đầu trọc dùng đúng màu da của từng người.

## 1.0.11 – 30/12/2026
- **Nút "Về bến (reset chuyến)"** trong Bảng điều khiển → Điều khiển chuyến. Nhấn nút (có hỏi xác nhận) thì:
  - Chuyến đang chạy bị huỷ dù xe đang ở đâu (trên đường hay ở chùa).
  - Lơ xe về bến xe buýt, xe trống khách. Đến cửa xe nhấn E để bắt đầu chuyến mới.
- **Chuyến mới luôn trống khách**: khách chuyến trước vẫn đi được chuyến sau, nhưng phải thao tác lại:
  - Xe bình dân hoặc phổ thông: bình luận **LÊN XE**.
  - Xe yêu cầu quà (cao cấp, VIP): tặng quà lại, vì quà chuyến trước chỉ có giá trị cho chuyến đó.
  - Chỉ chat bình thường thì không được lên xe.
- **Sửa lỗi khách cũ hiện lại trên chuyến mới**: game nhận lệnh dựng xe mới trước khi nhận danh sách khách của chuyến mới, nên dựng xe với khách chuyến cũ. Giờ máy chủ gửi trạng thái mới trước rồi mới gửi lệnh.
- **Tắt game rồi bật lại sau khi chuyến đã kết thúc**: game không chạy lại chuyến cũ nữa mà mở chuyến mới trống ở điểm xuất phát. Chuyến chưa kết thúc vẫn được chơi tiếp như trước. Nếu không muốn đi tiếp, dùng nút "Về bến".
- **Sửa hộp thoại lỗi "database is not open"** khi nhấn Cài bản cập nhật hoặc tắt game: cửa sổ TikTok đóng sau khi dữ liệu đã đóng, nhưng vẫn cố ghi trạng thái kết nối. Giờ việc ghi này được bỏ qua khi game đang tắt.

## 1.0.10 – 30/12/2026
- **Tập hợp check-in (phím G)**: khi cả đoàn đang tham quan, lơ xe (người dẫn đường) nhấn **G** và giơ tay ra hiệu ngay tại chỗ đứng.
  - Hành khách đi tới và xếp hàng ngay ngắn: mỗi hàng 5 người, đứng thẳng hàng quay mặt về lơ xe, và giữ nguyên chỗ đến khi nhấn **G** lần nữa.
  - Trên màn hình có dòng "Đang tập hợp check-in: x/y khách đã vào hàng".
  - Nhấn **G** lần nữa để xong: mọi người đã vào hàng được check-in (tính vào nhiệm vụ "Cả đoàn đạt 5 lượt check-in"), rồi tản ra tham quan tiếp.
- **Gợi ý cách làm nhiệm vụ**: dưới mỗi nhiệm vụ của lơ xe có dòng chữ vàng nhỏ ghi cách làm, ví dụ "Cầm micro thông báo – Nhấn phím T". Nhấn **Tab** để xem tất cả nhiệm vụ.

## 1.0.9 – 30/12/2026
- **Dòng chat dễ đọc hơn**: mỗi dòng ghi *Tên* (vàng), sau đó là ID người xem trong ngoặc, dấu ":" rồi đến nội dung, ví dụ *Mai Anh (@mai_anh.99): lên xe*. Nếu khung chat TikTok có hiện @ID thì dùng @ID; nếu không thì dùng số ID của người xem trong game. Các dòng cách nhau rõ hơn.
- **Sửa lỗi đọc chat TikTok dính chữ** (ví dụ "Sống tích cực hơn đi bạnHostCHỤP ẢNH"):
  - Bộ chọn chữ chat giờ được thử theo đúng thứ tự viết trong cài đặt, nên không còn bắt nhầm khung chứa cả tên và nhãn.
  - Các phần chữ riêng được nối bằng dấu cách.
  - Tên người gửi và nhãn "Host", "Moderator"… được bỏ khỏi nội dung.

## 1.0.8 – 30/12/2026
- **Quán trà đá ở bến xe** (đầu sân phía tây, cạnh sảnh chờ):
  - Bàn gỗ thấp, 6 ghế nhựa xanh, ô đỏ, xe đẩy có biển "TRÀ ĐÁ", khay hướng dương.
  - 6 nhân vật hư cấu đang ngồi uống trà: Anh Tư Mũ Trắng, Chú Bảy Kính Đen, Anh Ba Dây Chuyền, Chú Sáu Xe Ôm, Anh Năm Trọc, Anh Hai Áo Hoa. Mỗi người có vẻ ngoài riêng (mũ, kính đen, dây chuyền vàng, đầu trọc) và cầm cốc trà đá.
  - Họ lần lượt kể chuyện của mình trong bóng thoại (tên người nói ở trên), người khác nghe, uống trà, vỗ tay. Bóng thoại chỉ hiện khi đứng gần (dưới 30 m).
  - Có điểm đọc "Quán trà đá".

## 1.0.7 – 30/12/2026
- Alt+Tab (hoặc cửa sổ khác lấy tiêu điểm) không bật bảng *Vào xe / Tiếp tục* nữa. Bảng chỉ hiện khi nhấn **Esc**. Quay lại game thì bấm chuột vào màn hình để điều khiển tiếp.
- **Chó bên đường**: to (cao vai khoảng 0,5–0,7 m), có thân, đầu, cổ, bốn chân hai khớp và đuôi chuyển động riêng. Có 7 kiểu lông: vàng mõm đen, trắng đốm đen tai dựng, trắng lông xù, đỏ cam lông dài, lưng đen kiểu becgie, vàng kiểu lab, lông xù đen nâu.
  - Chúng đi lại, đánh hơi, ngồi, gãi tai, nằm duỗi, vẫy đuôi và đuổi nhau chơi theo cặp.
  - Khi xe tới, chúng quay ra sủa (có tiếng) hoặc chạy theo xe một đoạn. Chó không bao giờ chạy xuống mặt đường.
  - Chó xuất hiện chủ yếu ở các đoạn có nhà: 5 con với đồ họa LOW, 8 con MEDIUM, 12 con HIGH/ULTRA.

## 1.0.6 – 30/12/2026
- **Đường vòng khép kín** dài 4,2 km. Xe xuất phát từ bến, dừng ở Chùa Thạch Long, đi tiếp hết vòng rồi về lại đúng chỗ xuất phát: cùng điểm dừng, biển bến, dãy nhà, dòng sông. Chỗ nối của vòng được hoà dần địa hình trên 150 m nên không có vết nứt.
- Sửa lỗi Chế độ thử: sự kiện giả lập còn trong hàng đợi lúc chuyển sang LIVE có thể bị ghi vào dữ liệu LIVE. Giờ sự kiện còn chờ được xử lý vào đúng chế độ đã nhận chúng, và dữ liệu LIVE luôn từ chối sự kiện nguồn SIMULATOR.
- Bản đồ lớn (phím M) vẽ cả vòng, có bến xe, Chùa Thạch Long và phần trăm đã đi. Bản đồ nhỏ ghi điểm cuối là *Về bến*.

## 1.0.5 – 30/12/2026
- **Bến xe buýt**: chuyến đi xuất phát từ bến xe và quay về chính bến đó. Admin chọn bến trong Bảng điều khiển → *Tuyến đường, thời tiết*: Bến xe Thái Nguyên, Mỹ Đình, Giáp Bát, Gia Lâm, Nước Ngầm, Miền Đông. Biển tên bến dựng ở điểm xuất phát, 300 m trước bến và ở điểm kết thúc.
- **Kết thúc chuyến**: xe về bến thì cửa tự mở. Khách lần lượt đi ra cửa, bước ra ngoài, quay lại vẫy tay chào rồi rời đi. Khi lơ xe (bạn) bước xuống, màn hình đen rồi tải không gian bến xe.
- **Không gian bến xe**: thế giới riêng, rộng khoảng 160 × 120 m. Có nhà chờ lớn với biển tên bến màu riêng, đồng hồ, bảng giờ xe chạy, ki-ốt bán vé, ghế chờ; hai dãy bãi đỗ đánh số, nhiều xe buýt đủ loại và màu; một xe đang ra bến; sân ga giữa có mái che; người chờ xe có hành lý; cổng vào có biển tên bến; đèn đường và phố xung quanh. Xe của bạn đỗ ở bãi số 10, đứng ở cửa xe bấm E để *Bắt đầu chuyến mới từ bến*.
- **Tốc độ chuyến đi**: 1x, 1,5x, 2x, 3x, 5x. Xe và dòng xe trên đường chạy nhanh hơn, còn người đi bộ và hoạt cảnh giữ tốc độ thật.

## 1.0.4 – 30/12/2026
- Nhấn **C** sang camera tự do hoặc chế độ chụp ảnh: nhân vật đứng yên, không xoay theo camera.
- Chế độ chụp ảnh: nhân vật quay mặt về phía máy ảnh và tự tạo dáng. Dáng nam khoanh tay, dạng chân, hơi ngẩng đầu. Dáng nữ một tay chống hông, một tay giơ cạnh mặt, dồn trọng tâm một chân, nghiêng đầu, đung đưa nhẹ. Khách tham quan trong vòng 18 m cũng dừng lại tạo dáng theo giới tính, và đi tiếp khi thoát chế độ chụp ảnh (trừ lúc đang tập trung về xe).

## 1.0.3 – 30/12/2026
- Chùa Thạch Long: tháp cờ Lungta có **cổng** (cột đỏ, mũ vàng, biển *THÁP CỜ LUNGTA*) để đi vào bên dưới chóp, giữa các dây cờ nhiều màu. Bên trong đi lại được, có trụ giữa; khách tham quan cũng có thể đi vào.
- Phần trên của tháp đổi thành **rất nhiều cờ Việt Nam** xếp chồng lên nhau như vảy, có cờ lớn trên đỉnh cột và một vòng cờ xoè quanh đỉnh. Các tầng cờ màu phía dưới giữ nguyên.
- Giả lập người xem: người xem ảo chưa có ghế sẽ tiếp tục xin lên xe (trước đây câu LÊN XE có thể bị giới hạn tốc độ bình luận chặn).

## 1.0.2 – 30/12/2026
- Thêm **Chế độ thử**: bộ dữ liệu riêng, nhãn CHẾ ĐỘ THỬ trong game, giả lập người xem (bình luận, check-in, chụp ảnh, bình chọn, quà; ghi nguồn SIMULATOR), nút **Kiểm tra trước khi LIVE**, xoá dữ liệu thử, chuyển qua lại LIVE/THỬ ngay khi đang chạy.

## 1.0.1 – 30/12/2026
- Bản kiểm tra cơ chế tự cập nhật: máy đang dùng 1.0.0 sẽ nhận bản này qua nút cập nhật trong phần mềm.
- Cửa sổ tự kiểm tra nhỏ hơn để chạy nhanh hơn trên máy không có card đồ họa.

## 1.0.0 – 30/12/2026
- Bản đầu tiên: game lơ xe 3D, tuyến đường tới Chùa Thạch Long, 4 loại xe, Bảng điều khiển 22 mục, chụp ảnh/album, hộ chiếu, nhiệm vụ, sự kiện, bình chọn, rủ bạn, sao lưu/khôi phục.
- Bộ cài Windows, tự cập nhật qua GitHub Releases.
- Kết nối TikTok LIVE thử nghiệm (đọc bình luận hiển thị).
