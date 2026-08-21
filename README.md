# QAROMI CARE

Hệ thống quản lý yêu cầu Dịch vụ gia tăng (DVGT), sản phẩm nước Qaromi, giao vận, doanh thu và báo cáo vận hành của Công ty CP Nước sạch Quảng Ninh.

Repository gồm API Node.js/TypeScript, giao diện React Web và ứng dụng Expo React Native cho Android/iOS.

## Nhánh cơ sở dữ liệu

- `main`: MySQL 8 hoặc MariaDB 10.5+.
- `sqlserver`: Microsoft SQL Server 2019+.

Frontend và ứng dụng mobile dùng chung API nên không thay đổi theo hệ quản trị cơ sở dữ liệu. Chỉ backend, file môi trường và schema SQL khác nhau.

## Cấu trúc dự án

```text
qaromi-care/
├─ backend/                  Express API, xác thực, nghiệp vụ và báo cáo
│  ├─ src/config/            Kết nối database
│  ├─ src/middleware/        Xác thực và phân quyền
│  ├─ src/routes/            API theo từng phân hệ
│  └─ src/utils/             Tiện ích bảo mật/nghiệp vụ
├─ frontend/                 React + TypeScript + Vite
│  ├─ public/                Logo, favicon
│  └─ src/pages/             Các trang web
├─ qaromi_mobile/            Expo Router + React Native
│  ├─ app/                   Màn hình và điều hướng
│  ├─ src/api/               API client
│  └─ assets/                Icon, adaptive icon, logo
├─ sql/
│  ├─ mysql/001_schema.sql
│  ├─ sqlserver/001_schema.sql
│  └─ phase2_employee_delivery.sql
├─ docs/                     Tài liệu database, tính năng và triển khai
└─ ecosystem.config.cjs      Cấu hình PM2 tham khảo
```

## Yêu cầu hệ thống

- Node.js 20 LTS hoặc 22 LTS.
- npm 10+.
- Nhánh `main`: MySQL 8+ hoặc MariaDB 10.5+.
- Nhánh `sqlserver`: SQL Server 2019+ và TCP/IP đã bật.
- Android: Expo/EAS account để tạo APK/AAB.
- iOS: Apple Developer Program nếu build IPA/TestFlight/App Store.

## Cài nhanh bản MySQL/MariaDB

```bash
git clone <repository-url>
cd qaromi-care
git checkout main
```

1. Chạy `sql/mysql/001_schema.sql` bằng tài khoản quản trị database.
2. Tạo tài khoản database chỉ có quyền trên `qaromi_system`.
3. Cấu hình backend:

```bash
cd backend
cp .env.example .env
npm install
npm run build
```

4. Sửa `.env`, đặc biệt `DB_PASSWORD`, `JWT_SECRET`, `CORS_ORIGINS`.
5. Chạy API:

```bash
npm start
```

6. Chạy web trong môi trường phát triển:

```bash
cd ../frontend
npm install
npm run dev
```

Web mặc định ở `http://localhost:5173`; Vite chuyển `/api` đến `http://127.0.0.1:3000`.

## Cài nhanh bản SQL Server

```bash
git checkout sqlserver
cd backend
cp .env.example .env
npm install
npm run build
```

Chạy `sql/sqlserver/001_schema.sql` trong SSMS/sqlcmd, sau đó cấu hình `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ENCRYPT` và `DB_TRUST_SERVER_CERTIFICATE`. Xem [hướng dẫn SQL Server](docs/DEPLOY_SQLSERVER.md).

Khi chuyển hệ thống đang có dữ liệu, nhánh này kèm lệnh `npm run migrate:mysql-to-sqlserver`. Công cụ chỉ nhận SQL Server đích rỗng, giữ nguyên ID, chạy transaction theo bảng và kiểm tra số dòng; xem quy trình cut-over/rollback trong tài liệu SQL Server.

## Tạo tài khoản đầu tiên

Mật khẩu phải được lưu dưới dạng bcrypt. Không chèn mật khẩu rõ vào database. Điền tạm ba biến `ADMIN_USERNAME`, `ADMIN_PASSWORD`, `ADMIN_FULL_NAME` trong `backend/.env`, rồi chạy:

```bash
cd backend
npm run create-admin
```

Script có thể chạy lại để đặt lại Administrator cùng tên đăng nhập. Đăng nhập, đổi mật khẩu ngay, rồi xóa `ADMIN_PASSWORD` khỏi `.env`.

## Phân quyền

| Role | Tên | Phạm vi chính |
|---:|---|---|
| 1 | Administrator | Toàn hệ thống, cấu hình, danh mục, người dùng, nhật ký |
| 2 | Manager | Điều hành và báo cáo toàn hệ thống, quản lý ticket |
| 3 | Unit User | Xử lý ticket thuộc đơn vị, chốt doanh thu, đối soát vận chuyển |
| 4 | Employee User | Tạo/xem đơn của mình, tự giao hàng, xem cước cá nhân |

Admin-only được ưu tiên thao tác trên web PC. Mobile tập trung vào Employee, Unit User và các chức năng điều hành cần thiết.

## Các lệnh kiểm tra

```bash
cd backend && npm run build
cd ../frontend && npm run build
cd ../qaromi_mobile && npm run typecheck
```

## Triển khai production

- API nên chạy bằng `npm start` sau khi build, không dùng `tsx watch` production.
- Frontend nên phục vụ thư mục `frontend/dist` bằng Nginx/Caddy hoặc dịch vụ static; cấu hình fallback SPA về `index.html`.
- Cùng origin nên proxy `/api` đến backend để cookie và CORS đơn giản.
- Có thể dùng Cloudflare Tunnel: `care.qaromi.com` → web server nội bộ.
- Không commit `.env`, token Cloudflare, khóa EAS, certificate, private key hoặc database dump.

Chi tiết: [Triển khai MySQL](docs/DEPLOY_MYSQL.md), [Triển khai SQL Server](docs/DEPLOY_SQLSERVER.md), [Mobile](docs/MOBILE_BUILD.md).

## Tài liệu

- [Tính năng web và mobile](docs/FEATURES.md)
- [Cấu trúc và quan hệ database](docs/DATABASE.md)
- [Luồng trạng thái ticket và giao vận](docs/WORKFLOWS.md)
- [Backup và chuyển server](docs/BACKUP_RESTORE.md)

## Bảo mật

- Dùng HTTPS ở production.
- Đặt `COOKIE_SECURE=true`, `TRUST_PROXY=1` khi đứng sau reverse proxy/tunnel.
- Sinh `JWT_SECRET` dài, ngẫu nhiên và không dùng chung giữa môi trường.
- Database không mở công khai Internet.
- Thu hồi ngay token/khóa nếu xuất hiện trong ảnh chụp hoặc log.
- Backup database định kỳ và thử phục hồi trên môi trường riêng.
