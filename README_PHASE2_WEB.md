# QAROMI CARE — Phase 2 Web (Employee Delivery)

## Nội dung

- Employee User xem chi tiết đầy đủ Ticket của chính mình ở chế độ chỉ đọc.
- Trang **Đơn tôi giao**: xác nhận nhận hàng, xác nhận đã giao khách.
- Trang **Cước vận chuyển của tôi**: tổng hợp theo tháng, chờ/đã đối soát và chi tiết.
- Menu **Tra cứu chung** mở Public Lookup hiện có.
- `tickets.status` tiếp tục là trạng thái nghiệp vụ; `ticket_deliveries.delivery_status` là trạng thái giao hàng.
- Unit User/Manager/Admin vẫn chốt doanh thu và hoàn thành Ticket. Khi chốt Ticket Qaromi đã giao, vận chuyển được đánh dấu đối soát.
- Không thay đổi source Android trong Phase 2 này.

## Trạng thái vận chuyển

`PENDING` → `HANDED_OVER` → `DELIVERED` → `SETTLED`

- Employee được gán giao: `PENDING` → `HANDED_OVER` → `DELIVERED`.
- Unit User/Manager/Admin: xác nhận đối soát/chốt hoàn thành → `SETTLED`.
- Ticket cũ đã `COMPLETED` được migration sang `SETTLED`, không mất dữ liệu.

## Triển khai qua Tailscale/Windows

1. Tải `QAROMI_CARE_PHASE2_WEB_PATCH.zip` về máy.
2. Qua Tailscale/SMB, copy ZIP vào một thư mục tạm trên NAS, ví dụ:
   `/volume1/web/phase2_upload/QAROMI_CARE_PHASE2_WEB_PATCH.zip`
3. Không giải nén trực tiếp đè trước khi backup.

## Lệnh PuTTY từng bước

Đăng nhập NAS, sau đó:

```bash
sudo -i
cd /volume1/web
date
```

### 1. Backup source và database

```bash
cp -a dvgt_qaromi2 "dvgt_qaromi2_backup_phase2_$(date +%Y%m%d_%H%M%S)"
mysqldump -u root -p --single-transaction --routines --triggers qaromi_system > "/volume1/web/qaromi_system_before_phase2_$(date +%Y%m%d_%H%M%S).sql"
```

Nhập mật khẩu MariaDB khi được hỏi. Kiểm tra backup:

```bash
ls -lh /volume1/web/qaromi_system_before_phase2_*.sql
ls -ld /volume1/web/dvgt_qaromi2_backup_phase2_*
```

### 2. Giải nén patch vào thư mục tạm

```bash
mkdir -p /volume1/web/phase2_work
cd /volume1/web/phase2_work
unzip -o /volume1/web/phase2_upload/QAROMI_CARE_PHASE2_WEB_PATCH.zip
find . -maxdepth 4 -type f | sort
```

### 3. Chạy migration (chỉ sau khi backup)

```bash
mysql -u root -p qaromi_system < sql/phase2_employee_delivery.sql
```

Kiểm tra:

```bash
mysql -u root -p qaromi_system -e "SHOW COLUMNS FROM ticket_deliveries; SELECT delivery_status,COUNT(*) FROM ticket_deliveries GROUP BY delivery_status;"
```

### 4. Copy đè source Phase 2

```bash
cp -a backend/src/. /volume1/web/dvgt_qaromi2/backend/src/
cp -a frontend/src/. /volume1/web/dvgt_qaromi2/frontend/src/
```

Patch không chứa `.env`, không ghi đè cấu hình database/JWT đang chạy.

### 5. Build và restart

```bash
cd /volume1/web/dvgt_qaromi2/backend
npm run build

cd /volume1/web/dvgt_qaromi2/frontend
npm run build

pm2 restart qaromi-api
pm2 status
pm2 logs qaromi-api --lines 80
```

Không có lỗi đỏ nghiêm trọng thì nhấn `Ctrl+C`, rồi trên trình duyệt nhấn `Ctrl+F5`.

Nếu PM2 không thấy `qaromi-api` khi đang root, gõ `exit` về user DSM và chạy lại `pm2 status` / `pm2 restart qaromi-api`.

## Kiểm thử sau triển khai

1. Employee User mở **Đơn hàng của tôi** → **Xem chi tiết**: không có nút sửa/chốt/hủy.
2. Employee User là `deliverer_emp_id` mở **Đơn tôi giao**:
   - Chờ bàn giao → xác nhận nhận hàng.
   - Đã nhận hàng → xác nhận giao khách.
   - Sau giao khách chỉ hiện chờ Unit User đối soát.
3. **Cước vận chuyển của tôi**: chọn tháng/năm, đối chiếu tổng đơn, sản phẩm và tiền.
4. **Tra cứu chung** mở đúng Public Lookup và SĐT public vẫn bị che.
5. Unit User mở Ticket Qaromi đã giao → **Đối soát & hoàn thành**, nhập ngày và doanh thu.
6. Employee User kiểm tra lại: vận chuyển chuyển **Đã đối soát**, Ticket chuyển **COMPLETED**.

## Hoàn tác nếu có lỗi

Không xóa bản đang chạy. Đổi tên để lưu lại rồi phục hồi backup source:

```bash
cd /volume1/web
mv dvgt_qaromi2 "dvgt_qaromi2_failed_phase2_$(date +%Y%m%d_%H%M%S)"
cp -a /volume1/web/dvgt_qaromi2_backup_phase2_YYYYMMDD_HHMMSS /volume1/web/dvgt_qaromi2
pm2 restart qaromi-api
```

Nếu cần phục hồi cả database:

```bash
mysql -u root -p qaromi_system < /volume1/web/qaromi_system_before_phase2_YYYYMMDD_HHMMSS.sql
```

Thay `YYYYMMDD_HHMMSS` bằng đúng tên backup đã tạo.

## Kết quả kiểm tra trước khi giao

- Backend TypeScript: đạt (`tsc`).
- Frontend TypeScript/TSX: đạt (`tsc`).
- Vite bundle trên máy kiểm tra không chạy được vì gói ZIP nguồn thiếu optional native binding dành cho Windows; đây là lỗi bộ `node_modules` được đóng từ hệ khác, không phải lỗi TypeScript source. Trên NAS chạy `npm install` nếu `npm run build` báo thiếu native binding.
