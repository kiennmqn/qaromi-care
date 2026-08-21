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
