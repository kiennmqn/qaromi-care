# Cấu trúc cơ sở dữ liệu

## Quan hệ tổng quát

```text
departments 1 ── n employees
departments 1 ── n users
employees   1 ── 0..1 users (Employee User)

departments 1 ── n tickets (đơn vị giới thiệu)
departments 1 ── n tickets (đơn vị thực hiện)
employees   1 ── n tickets (người giới thiệu)
services    1 ── n tickets (DVGT)
products    1 ── n tickets (Qaromi)
users       1 ── n tickets (người tạo)

tickets     1 ── 0..1 ticket_deliveries
employees   1 ── n ticket_deliveries (người giao)
users       1 ── n ticket_deliveries (người đối soát)

departments 1 ── n department_plans
users       1 ── n mobile_refresh_tokens
```

## Danh sách bảng

### `departments`

Danh mục phòng ban/đơn vị. Các cờ `is_referrer`, `is_executor`, `can_do_service`, `can_do_qaromi` quyết định vai trò nghiệp vụ và danh sách chọn trên giao diện.

### `employees`

Hồ sơ nhân sự, liên kết phòng ban và trạng thái `ACTIVE`/`INACTIVE`. Một nhân sự có thể được liên kết với tối đa một tài khoản Employee User.

### `users`

Tài khoản đăng nhập. `role` từ 1 đến 4; mật khẩu là bcrypt. `department_id` giới hạn phạm vi Unit User; `employee_id` xác định Employee User.

### `services`, `products`

Danh mục DVGT và nước Qaromi. `default_price` dùng để gợi ý doanh thu khi hoàn thành ticket; người có quyền vẫn xác nhận số tiền cuối cùng.

### `tickets`

Bảng nghiệp vụ trung tâm. Một ticket là `SERVICE` hoặc `QAROMI`; chứa khách hàng, sản phẩm/dịch vụ, người/đơn vị giới thiệu, đơn vị thực hiện, tiến độ khách hàng, ngày thực hiện, doanh thu và lý do hủy.

Các trạng thái chính:

- `CHUA_LIEN_LAC`
- `CHUA_HEN_DUOC`
- `HEN_LICH_KHAC`
- `DA_HEN_LICH`
- `COMPLETED`
- `CANCEL_REQ`
- `CANCELLED`

### `ticket_deliveries`

Trạng thái giao vận độc lập với `tickets.status`. Chứa người giao, cước trên sản phẩm, tổng cước, các timestamp nhận hàng/giao khách/đối soát và người xác nhận đối soát.

`delivery_status`: `PENDING` → `HANDED_OVER` → `DELIVERED` → `SETTLED`.

### `department_plans`

Kế hoạch doanh thu theo đơn vị, tháng và năm. Unique theo `(department_id, plan_month, plan_year)`.

### `system_settings`

Các thiết lập linh hoạt, hiện gồm cước vận chuyển Qaromi và người giao mặc định.

### `system_logs`

Nhật ký thao tác quản trị/nghiệp vụ. Dùng cho truy vết, không thay thế hệ thống audit bất biến chuyên dụng.

### `mobile_refresh_tokens`

Refresh token mobile chỉ lưu hash SHA-256, có hạn dùng, thu hồi và xoay token khi refresh.

## Kiểu dữ liệu tương ứng

| Khái niệm | MySQL/MariaDB | SQL Server |
|---|---|---|
| Khóa tự tăng | `AUTO_INCREMENT` | `IDENTITY(1,1)` |
| Chuỗi Unicode | `VARCHAR` + `utf8mb4` | `NVARCHAR` |
| Văn bản dài | `TEXT` | `NVARCHAR(MAX)` |
| Boolean | `TINYINT(1)` | `BIT` |
| Timestamp | `DATETIME` | `DATETIME2` |
| Tiền | `DECIMAL(18,2)` | `DECIMAL(18,2)` |

## Quy tắc dữ liệu

- Doanh thu chỉ được ghi khi Unit User/Manager/Admin hoàn thành ticket.
- Employee xác nhận giao khách không tự hoàn thành ticket.
- Ticket Qaromi có người giao dùng `ticket_deliveries`; đơn giao trực tiếp cho xí nghiệp có thể không có bản ghi giao vận cá nhân.
- Không cộng doanh thu từ ticket hủy hoặc chưa hoàn thành.
- `execution_date` là căn cứ cho báo cáo doanh thu; `received_date` là căn cứ cho số đơn khởi tạo.

