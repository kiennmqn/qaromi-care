# Triển khai Microsoft SQL Server

1. Checkout nhánh `sqlserver`.
2. Bật TCP/IP cho SQL Server và khởi động lại dịch vụ.
3. Chạy `sql/sqlserver/001_schema.sql` trong SSMS.
4. Tạo login/user có quyền `db_datareader`, `db_datawriter`; quyền DDL chỉ cần lúc migration.
5. Copy `backend/.env.sqlserver.example` thành `.env`.
6. Với certificate nội bộ/self-signed, dùng `DB_ENCRYPT=true` và tạm `DB_TRUST_SERVER_CERTIFICATE=true`; production có CA hợp lệ nên đặt `false`.
7. `npm ci && npm run build && npm start`.
8. Build frontend/mobile giống nhánh `main`.

Migration dữ liệu từ MySQL sang SQL Server nên dùng SQL Server Migration Assistant (SSMA) hoặc ETL có kiểm tra số dòng, khóa ngoại, Unicode, decimal và ngày giờ. Không import dump MySQL trực tiếp vào SQL Server.
