# Hướng dẫn chức năng

## Web

### Tổng quan

- Lũy kế doanh thu, số đơn khởi tạo, hoàn thành và đang xử lý.
- Doanh thu DVGT/Qaromi theo tháng và cơ cấu phần trăm.
- Danh sách ticket gần nhất.
- Unit User chỉ nhìn thấy phạm vi đơn vị theo nghiệp vụ; Manager/Admin nhìn toàn hệ thống.

### Quản lý đơn hàng

- Tạo ticket DVGT hoặc Qaromi.
- Chọn tối đa nhiều sản phẩm/dịch vụ theo quy tắc giao diện.
- Gán người giới thiệu, đơn vị thực hiện và người giao Qaromi tại Khối Văn phòng.
- Lọc ngày, đơn vị, trạng thái và loại ticket.
- Cập nhật tiến độ khách hàng, ngày hẹn, ghi chú.
- Hoàn thành với doanh thu được gợi ý từ danh mục.
- Yêu cầu hủy, phê duyệt hoặc từ chối hủy theo quyền.
- Với đơn có giao vận cá nhân, trạng thái giao vận được hiển thị thay cho trạng thái liên hệ dễ gây nhầm lẫn.

### Kế hoạch và báo cáo

- Nhập kế hoạch doanh thu theo tháng/năm cho từng đơn vị.
- Báo cáo vận động: nguồn giới thiệu và kết quả vận động.
- Báo cáo thực hiện: doanh thu DVGT, số khách hàng, doanh thu Qaromi và số sản phẩm.
- Tổng hợp toàn hệ thống và theo từng đơn vị.

### Đối soát vận chuyển

- Xem đơn đã giao chờ đối soát.
- Unit User/Manager/Admin xác nhận đối soát khi chốt hoàn thành.
- Theo dõi người giao, số lượng, cước và thời điểm giao/đối soát.

### Tra cứu công khai/chung

- Tra cứu theo cá nhân, phòng ban, trạng thái và khoảng thời gian.
- Tra cứu vận chuyển.
- Lũy kế năm theo cá nhân/phòng và so sánh trung bình.
- Trang công khai không yêu cầu quyền quản trị.

### Quản trị hệ thống

- Danh mục sản phẩm và dịch vụ.
- Nhân sự, phòng ban, tài khoản và phân quyền.
- Cấu hình cước/người giao mặc định.
- Nhật ký hệ thống.
- Các chức năng này chủ yếu dành cho web PC.

## Ứng dụng Android/iOS

### Employee User

- Đăng nhập bảo mật và duy trì phiên bằng access/refresh token.
- Tạo ticket DVGT/Qaromi.
- Tìm và chọn người giao khác khi tạo đơn Qaromi tại Khối Văn phòng.
- Xem đầy đủ ticket của chính mình ở chế độ chỉ đọc.
- Đơn có người giao hiển thị trạng thái vận chuyển.
- “Đơn tôi giao”: xác nhận nhận hàng và đã giao khách.
- “Cước vận chuyển của tôi”: mặc định lũy kế năm, có lọc tháng, chờ/đã đối soát.
- Tra cứu chung tích hợp trong app.

### Unit User và quyền cao hơn

- Danh sách ticket thuộc phạm vi quyền.
- Cập nhật tiến độ, yêu cầu hủy và hoàn thành.
- Gợi ý doanh thu khi hoàn thành.
- Điều hành đơn vị: tổng quan, vận động và thực hiện.
- Tra cứu cá nhân/phòng ban, vận chuyển và lũy kế năm.

### Trải nghiệm mobile

- Card riêng cho màn hình nhỏ, không phải WebView của trang quản trị.
- Biểu mẫu có xử lý bàn phím để không che ô cuối.
- Các bộ lọc tra cứu tự tải lại, giảm nút bấm thừa.
- Public Lookup mở bên trong app khi phù hợp.

