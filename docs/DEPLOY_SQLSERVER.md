# Triển khai Microsoft SQL Server

1. Checkout nhánh `sqlserver`.
2. Bật TCP/IP cho SQL Server và khởi động lại dịch vụ.
3. Chạy `sql/sqlserver/001_schema.sql` trong SSMS.
4. Tạo login/user riêng cho ứng dụng; cấp `db_datareader`, `db_datawriter`. Quyền DDL chỉ dùng cho tài khoản chạy migration, không cấp thường xuyên cho ứng dụng.
5. Copy `backend/.env.example` thành `.env`.
6. Với certificate nội bộ/self-signed, dùng `DB_ENCRYPT=true` và tạm `DB_TRUST_SERVER_CERTIFICATE=true`; production có CA hợp lệ nên đặt `false`.
7. `npm ci && npm run build && npm start`.
8. Build frontend/mobile giống nhánh `main`.

Ví dụ tạo login sau khi đã chạy schema (thay mật khẩu trước khi chạy):

```sql
USE master;
CREATE LOGIN qaromi_app WITH PASSWORD = 'CHANGE_TO_A_STRONG_PASSWORD';
GO
USE qaromi_system;
CREATE USER qaromi_app FOR LOGIN qaromi_app;
ALTER ROLE db_datareader ADD MEMBER qaromi_app;
ALTER ROLE db_datawriter ADD MEMBER qaromi_app;
GO
```

Không mở cổng 1433 trực tiếp ra Internet. API và SQL Server nên ở cùng mạng riêng/VPN; chỉ web/API đi qua reverse proxy hoặc tunnel HTTPS.

Migration dữ liệu từ MySQL sang SQL Server nên dùng SQL Server Migration Assistant (SSMA) hoặc ETL có kiểm tra số dòng, khóa ngoại, Unicode, decimal và ngày giờ. Không import dump MySQL trực tiếp vào SQL Server.

## Chuyển dữ liệu bằng công cụ kèm dự án

Công cụ `migrate:mysql-to-sqlserver` dành cho lần chuyển đổi ban đầu. Nó:

- Chỉ đọc MySQL/MariaDB nguồn.
- Từ chối chạy nếu bất kỳ bảng nghiệp vụ nào ở SQL Server đã có dữ liệu.
- Chuyển bảng theo đúng thứ tự khóa ngoại.
- Giữ nguyên khóa `id` bằng `IDENTITY_INSERT`.
- Dùng transaction riêng cho từng bảng; lỗi bảng nào sẽ rollback bảng đó.
- Đối chiếu số dòng nguồn/đích sau mỗi bảng.

Các bước:

```bash
cd backend
cp .env.migration.example .env
# sửa thông tin nguồn và đích
npm install
npm run migrate:mysql-to-sqlserver
```

Trước khi chạy phải backup MySQL, tạo một SQL Server database mới/rỗng và chạy `sql/sqlserver/001_schema.sql`. Sau khi công cụ báo hoàn tất:

1. Đối chiếu tổng doanh thu hoàn thành theo năm/tháng ở hai hệ thống.
2. Đối chiếu số ticket theo từng trạng thái và số bản ghi giao vận.
3. Chạy API SQL Server ở cổng thử nghiệm, kiểm tra đăng nhập web/mobile và các báo cáo.
4. Chỉ chuyển traffic production sau khi nghiệm thu; giữ MySQL ở chế độ chỉ đọc trong thời gian rollback.

Nếu database đích đã có dữ liệu, không cố sửa công cụ để bỏ qua bảo vệ. Hãy tạo database đích mới hoặc dùng quy trình ETL/upsert được thiết kế riêng.
