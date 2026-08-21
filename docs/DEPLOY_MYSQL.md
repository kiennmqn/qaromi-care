# Triển khai MySQL/MariaDB

1. Checkout `main`.
2. Chạy `sql/mysql/001_schema.sql` cho hệ thống mới, hoặc restore dump của hệ thống hiện tại.
3. Copy `backend/.env.example` thành `.env` và thay toàn bộ bí mật.
4. `cd backend && npm ci && npm run build`.
5. `cd frontend && npm ci && npm run build`.
6. Chạy `backend/dist/server.js` bằng PM2/systemd.
7. Phục vụ `frontend/dist` bằng Nginx/Caddy và proxy `/api` đến `127.0.0.1:3000`.
8. Bật HTTPS, kiểm tra `/api/health`, đăng nhập và các luồng ticket/giao vận.

Nếu vẫn chạy Vite server bằng PM2 như hệ thống NAS cũ, dùng `npm run dev`; đây là chế độ tương thích, không phải lựa chọn production tối ưu.

