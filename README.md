# QAROMI CARE

Hệ thống quản lý yêu cầu Dịch vụ gia tăng (DVGT), sản phẩm nước Qaromi, giao vận, doanh thu và báo cáo vận hành của Công ty CP Nước sạch Quảng Ninh.

Repository gồm API Node.js/TypeScript, giao diện React Web và ứng dụng Expo React Native cho Android/iOS.

Phiên bản API/Web hiện tại: **v2.0.1** (Docker). Bản này khai báo rõ volume
ảnh/chứng từ, cho phép staging riêng cổng API/web và cập nhật dependency
backend. Ứng dụng mobile có version độc lập, không thay đổi trong bản này.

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
│  ├─ mysql/002_phase3_operations.sql
│  ├─ sqlserver/001_schema.sql
│  ├─ sqlserver/002_phase3_operations.sql
│  └─ phase2_employee_delivery.sql
├─ docs/                     Tài liệu database, tính năng và triển khai
├─ compose.care.yaml         API + web production bằng Docker Compose
├─ DOCKER_MIGRATION.md       Build, staging, deploy và rollback trên NAS
└─ ecosystem.config.cjs      Cấu hình PM2 cũ, không dùng cho production
```

## Yêu cầu hệ thống

- Production trên NAS: Docker Engine, Docker Compose plugin và MariaDB/MySQL.
- Node.js 20 LTS hoặc 22 LTS.
- npm 10+.
- Nhánh `main`: MySQL 8+ hoặc MariaDB 10.5+.
- Nhánh `sqlserver`: SQL Server 2019+ và TCP/IP đã bật.
- Android: Expo/EAS account để tạo APK/AAB.
- iOS: Apple Developer Program nếu build IPA/TestFlight/App Store.

## Production trên NAS: Docker

`care.qaromi.com` hiện chạy API và web bằng Docker Compose, không dùng PM2.
Đọc [hướng dẫn Docker](DOCKER_MIGRATION.md) trước khi nâng cấp: tài liệu nêu
cách tạo `.env`, giữ thư mục ảnh/chứng từ, thử bằng cổng và database riêng,
kiểm tra login/upload rồi rollback bằng image tag cũ. Không chạy đồng thời
PM2 và Docker trên cùng cổng. Source trong repo không chứa mật khẩu, database
hay ảnh/chứng từ của production.

## Phát triển cục bộ với MySQL/MariaDB

```bash
git clone <repository-url>
cd qaromi-care
git checkout main
```

1. Cài mới: chạy lần lượt `sql/mysql/001_schema.sql` và `sql/mysql/002_phase3_operations.sql`. Nâng cấp hệ thống hiện có: chỉ chạy file `002_phase3_operations.sql`.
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

Chạy lần lượt `sql/sqlserver/001_schema.sql` và `sql/sqlserver/002_phase3_operations.sql` trong SSMS/sqlcmd, sau đó cấu hình `DB_HOST`, `DB_PORT`, `DB_NAME`, `DB_USER`, `DB_PASSWORD`, `DB_ENCRYPT` và `DB_TRUST_SERVER_CERTIFICATE`. Xem [hướng dẫn SQL Server](docs/DEPLOY_SQLSERVER.md).

## Nâng cấp Phase 3

Phase 3 bổ sung timeline bất biến của Ticket, cảnh báo quá hạn, thông báo đẩy, phân trang/tìm kiếm API, ảnh/chứng từ và cache/chờ đồng bộ khi mạng yếu. Hướng dẫn vận hành, biến môi trường và quy trình build lại APK nằm tại [docs/PHASE3_OPERATIONS.md](docs/PHASE3_OPERATIONS.md).

### Các chức năng của bản phát hành hiện tại

- Web Quản lý đơn hàng luôn có nút **Xem chi tiết**, hiển thị trạng thái xử lý, vận chuyển, doanh thu, timeline, ảnh và chứng từ.
- Quyền xem chi tiết/ảnh: Administrator và Manager xem toàn hệ thống; Unit User xem Ticket của đơn vị thực hiện; Employee User xem Ticket mình tạo hoặc được giao vận chuyển.
- Người có quyền xem Ticket cũng có thể xóa ảnh/chứng từ. Khi xóa, hệ thống xóa cả bản ghi và file vật lý, đồng thời ghi sự kiện vào timeline.
- Tra cứu chung trên web hiển thị ảnh/chứng từ trong popup chi tiết cho tài khoản đã đăng nhập và có quyền; chế độ công khai không làm lộ file nội bộ.
- Mobile nén ảnh JPEG trước khi tải lên, chiều rộng tối đa 1600 px; ảnh không bắt buộc theo mặc định.
- Khi người giao bấm **Xác nhận đã giao khách**, app mở popup chụp ảnh/chọn thư viện. Nếu `ticket_completion_photo_required=1`, nút bỏ qua bị khóa và backend chỉ chuyển sang `DELIVERED` khi Ticket đã có ảnh/chứng từ.
- Nếu `ticket_completion_photo_required=0`, người giao có thể tải ảnh hoặc chọn **Bỏ qua ảnh và xác nhận**.
- Ảnh bảo vệ bằng token được app tải vào cache riêng rồi mới hiển thị, tránh lỗi thumbnail trắng trên Android.
- Unit User vẫn là người đối soát, chốt doanh thu và hoàn thành Ticket; người giao chỉ xác nhận nhận hàng/giao khách.

Ứng dụng mobile hiện tại: **0.6.4**, Android `versionCode=16`. API và tra cứu production mặc định dùng `https://care.qaromi.com`.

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

Chi tiết quyền Ticket:

| Chức năng | Admin/Manager | Unit User | Employee User |
|---|---|---|---|
| Xem chi tiết, timeline, ảnh | Tất cả Ticket | Ticket do đơn vị mình thực hiện | Ticket mình tạo hoặc mình giao |
| Thêm/xóa ảnh, chứng từ | Theo phạm vi xem | Theo phạm vi xem | Theo phạm vi xem |
| Xác nhận nhận/giao hàng | Không thay người giao | Không thay người giao | Chỉ đơn được giao cho chính mình |
| Chốt doanh thu/hoàn thành | Có | Đơn của đơn vị mình | Không |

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
