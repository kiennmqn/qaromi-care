# QAROMI CARE – triển khai Phase 3

## Thành phần mới

- `ticket_events`: timeline tạo, sửa, đổi tiến độ, hoàn thành, hủy, giao vận và thêm chứng từ.
- `notifications`, `mobile_push_tokens`: hộp thông báo và Expo Push token theo thiết bị.
- `ticket_attachments`: metadata tệp; tệp thật lưu ở `UPLOAD_DIR`.
- Cảnh báo: chưa liên hệ, đang giao và chờ đối soát quá thời gian cấu hình.
- API Ticket nhận `search`, `page`, `pageSize`; lời đáp có `total`, `totalPages`.
- App cache các GET đã tải và xếp hàng thao tác nhận/giao khi mất mạng. Ảnh không xếp hàng để tránh mất tệp tạm. Trước khi upload, app/web tự thu ảnh xuống tối đa 1600 px và mã hóa JPEG chất lượng khoảng 68–70%.

## Nâng cấp trên NAS

Sao lưu database và thư mục dự án trước. Copy đè source mới, nhưng giữ lại `backend/.env`, `qaromi_mobile/.env` và thư mục upload.

```bash
cd /volume1/web/dvgt_qaromi2
mysql -u root -p qaromi_system < sql/mysql/002_phase3_operations.sql

cd backend
npm install
npm run build
npm test

cd ../frontend
npm install
npm run build

cd ..
pm2 restart qaromi-api
pm2 restart qaromi-web
pm2 save
```

Thêm vào `backend/.env` nếu muốn đổi mặc định:

```env
UPLOAD_DIR=/volume1/web/dvgt_qaromi2/storage/ticket-attachments
EXPO_ACCESS_TOKEN=
```

Tạo thư mục upload và cấp quyền ghi cho tài khoản chạy PM2. Khi backup phải sao lưu cả database **và** `storage/ticket-attachments`.

## Push notification

App tự xin quyền và gửi Expo Push Token lên API sau đăng nhập. Để push hoạt động trong APK production, cấu hình Android FCM credentials trong EAS project. `EXPO_ACCESS_TOKEN` chỉ cần khi Expo project bật push access token security.

Thông báo được gửi cho Admin/Manager, Unit User của đơn vị thực hiện và Employee giới thiệu Ticket, loại trừ người vừa thao tác. Chạm thông báo sẽ mở chi tiết Ticket.

## Build lại APK

```powershell
cd C:\QAROMI\qaromi_mobile
Copy-Item .env.example .env
# EXPO_PUBLIC_API_BASE_URL=https://care.qaromi.com
npm.cmd install
npm.cmd run typecheck
eas.cmd build --platform android --profile preview
```

Phiên bản Phase 3 là `0.6.1`, Android `versionCode` 13. Cài đè được nếu dùng cùng package và keystore EAS cũ.

Trong **Cấu hình hệ thống**, Admin có thể bật/tắt `ticket_completion_photo_required`. Mặc định `0` (không bắt buộc). Khi đặt `1`, backend từ chối chốt hoàn thành nếu Ticket chưa có ảnh/chứng từ. Cấu hình này nằm cùng trang với `default_deliverer_id` và `qaromi_delivery_fee`.

## Kiểm thử bắt buộc

```bash
cd backend && npm test
cd ../frontend && npm run build
cd ../qaromi_mobile && npm run typecheck
```

Kiểm thử tay tối thiểu: quyền xem/sửa theo 4 role; tạo → tiến độ → hoàn thành; yêu cầu/duyệt/từ chối hủy; nhận → giao → đối soát; upload JPG/PNG/WEBP/PDF; tắt mạng sau khi đã mở danh sách và thử thao tác giao hàng; đăng nhập hai thiết bị để kiểm tra push.

## SQL Server

Trên nhánh `sqlserver`, chạy `sql/sqlserver/002_phase3_operations.sql`. Các service nghiệp vụ, policy quyền và repository dùng chung; adapter database của nhánh chuyển cú pháp ngày, LIMIT và kết quả insert cho SQL Server. Luôn chạy lại ba lệnh kiểm thử ở trên sau khi merge tính năng mới giữa hai nhánh.

Công cụ `migrate:mysql-to-sqlserver` chuyển cả metadata timeline, notification, push token và attachment. File ảnh/PDF không nằm trong database: phải copy nguyên thư mục `UPLOAD_DIR` sang máy chủ mới và giữ nguyên `stored_name`.
