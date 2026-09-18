# Triển khai MySQL/MariaDB

1. Checkout `main`. Với hệ thống mới, tạo schema từ
   `sql/mysql/001_schema.sql` rồi áp dụng các migration cần thiết. Với hệ thống
   đã có dữ liệu, **sao lưu và kiểm tra migration trước**, không nạp lại schema
   khởi tạo.
2. Tạo user database chỉ có quyền cần thiết trên `qaromi_system`.
3. Copy `backend/.env.example` thành `backend/.env`, thay `DB_PASSWORD`,
   `JWT_SECRET` và các giá trị triển khai. Giữ file này ngoài Git.
4. Tạo và sao lưu thư mục `storage/ticket-attachments` trên host. Metadata ở
   MySQL, file thật ở thư mục này; thiếu một trong hai sẽ mất chứng từ.
5. Build, thử staging và chuyển production theo
   [hướng dẫn Docker](../DOCKER_MIGRATION.md). API dùng host network để nối
   MariaDB ở `127.0.0.1`; web Nginx chuyển `/api/` đến API.
6. Kiểm tra `/api/health`, đăng nhập, ticket, upload/xem ảnh và HTTPS qua
   `care.qaromi.com`.

PM2/Vite dev server là cấu hình cũ, không dùng để triển khai production mới.
