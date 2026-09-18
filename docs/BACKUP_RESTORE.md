# Backup và chuyển máy chủ

## Cần backup

1. Git repository/source đã tag phiên bản.
2. Database dump.
3. Thư mục upload `storage/ticket-attachments` (bắt buộc: đã có ảnh/chứng từ).
4. `.env` lưu riêng có mã hóa.
5. Token/certificate, file `.env`, cấu hình Docker Compose và Cloudflare Tunnel
   lưu trong kho backup phù hợp; không commit secret.

## MySQL/MariaDB

```bash
mysqldump --single-transaction --routines --triggers --events \
  --default-character-set=utf8mb4 -u qaromi_app -p qaromi_system \
  > qaromi_system.sql
```

Khôi phục:

```bash
mysql -u qaromi_app -p qaromi_system < qaromi_system.sql
```

## SQL Server

Dùng SSMS Backup Database hoặc:

```sql
BACKUP DATABASE qaromi_system
TO DISK = N'D:\Backup\qaromi_system.bak'
WITH INIT, COMPRESSION, CHECKSUM;
```

## Chuyển host

- Restore thử trước và chạy smoke test.
- Kiểm tra bind mount upload và `UPLOAD_DIR` trong container sau khi restore;
  không chỉ kiểm tra database.
- Tạm dừng ghi dữ liệu khi dump lần cuối.
- Chuyển Cloudflare Tunnel/DNS sang host mới nhưng giữ `care.qaromi.com`.
- Vì domain API không đổi, app mobile không cần build lại.
- Giữ máy chủ cũ ở trạng thái chỉ đọc/dự phòng 7–14 ngày.
