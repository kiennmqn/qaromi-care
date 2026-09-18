# Triển khai Qaromi Care bằng Docker trên NAS

Production dùng hai container: API Node.js trên host network (mặc định cổng
`13000`, để kết nối MariaDB của NAS qua `127.0.0.1`) và web Nginx ở cổng host
`5173`. Nginx chuyển `/api/` đến cổng API đã cấu hình. Cloudflare Tunnel chỉ
cần trỏ đến web; không công bố trực tiếp cổng API ra Internet.

## Chuẩn bị từ checkout sạch

1. Cài Docker Engine và Docker Compose plugin. Tạo/cập nhật schema MySQL theo
   [hướng dẫn MySQL](docs/DEPLOY_MYSQL.md). Không chạy migration SQL lại trên
   database đã có dữ liệu nếu chưa kiểm tra và sao lưu.
2. Tại gốc repo, tạo `backend/.env` từ `backend/.env.example`. Đặt `DB_HOST`
   đến MariaDB của NAS, `DB_USER`, `DB_PASSWORD` và `JWT_SECRET` thật. Không
   commit `.env`. `API_PORT`, `UPLOAD_DIR`, `FRONTEND_ORIGIN` và `COOKIE_SECURE`
   trong file này sẽ được Compose ghi đè bằng cấu hình production.
3. Tạo thư mục upload trên host trước khi chạy bằng
   `mkdir -p ./storage/ticket-attachments`. Nếu chuyển từ bản hiện tại trên NAS, **giữ
   nguyên** `/volume1/web/dvgt_qaromi2/storage/ticket-attachments`; đây là
   thư mục host mặc định khi repo nằm ở `/volume1/web/dvgt_qaromi2`.
4. Kiểm tra cấu hình mà không in bí mật ra terminal:

   ```sh
   docker compose -f compose.care.yaml config --quiet
   ```

Compose không tự tạo thư mục upload nếu nó chưa tồn tại. Bản mới gắn thư mục
host vào `/app/storage/ticket-attachments` trong container và đặt `UPLOAD_DIR`
đúng đường dẫn đó, nên ảnh/chứng từ vẫn còn sau khi thay image. Trước khi
chuyển một NAS đang chạy, xác nhận `UPLOAD_DIR` cũ và bind mount hiện tại cùng
trỏ vào thư mục host có dữ liệu; nếu khác, sao lưu và di chuyển dữ liệu trước.

## Build và thử song song, không chạm production

Dùng một database **thử nghiệm riêng** trong file môi trường riêng, không trỏ
staging vào database production khi thử đăng nhập/upload. Ví dụ sau dùng cổng
API `13100`, web `15173` và thư mục upload riêng. Chạy từ gốc repo:

```sh
mkdir -p /volume1/docker/qaromi-care-stage-uploads
export CARE_BACKEND_ENV_FILE=/volume1/docker/qaromi-care-stage.env
export CARE_UPLOAD_HOST_DIR=/volume1/docker/qaromi-care-stage-uploads
export CARE_API_PORT=13100 CARE_WEB_PORT=15173
export CARE_PUBLIC_ORIGIN=http://127.0.0.1:15173 CARE_COOKIE_SECURE=false
export CARE_IMAGE_TAG=build-YYYYMMDD
docker compose -p qaromi-care-stage -f compose.care.yaml up -d --build
curl -fsS http://127.0.0.1:15173/api/health
docker compose -p qaromi-care-stage -f compose.care.yaml ps
```

`qaromi-care-stage.env` phải chứa thông tin database thử nghiệm và secret
riêng. Chỉ dùng `CARE_COOKIE_SECURE=false` ở staging HTTP; production bắt buộc
giữ `true`. Mỗi bản build dùng một `CARE_IMAGE_TAG` duy nhất, không ghi đè tag
cũ cần cho rollback. Kiểm thử thêm đăng nhập, `/api/auth/me`, SPA refresh và tải/xem/xóa
ảnh thử nghiệm. Sau đó dừng **đúng project staging** (không dùng `-v`):

```sh
docker compose -p qaromi-care-stage -f compose.care.yaml down
unset CARE_BACKEND_ENV_FILE CARE_UPLOAD_HOST_DIR CARE_API_PORT CARE_WEB_PORT
unset CARE_PUBLIC_ORIGIN CARE_COOKIE_SECURE
```

## Cập nhật production

Sao lưu database và `storage/ticket-attachments` trước. Giữ `backend/.env`
và dữ liệu upload khi đồng bộ source. Chỉ chuyển sau khi staging đạt yêu cầu.

```sh
export CARE_IMAGE_TAG=build-YYYYMMDD
docker compose -p qaromi-care -f compose.care.yaml config --quiet
docker compose -p qaromi-care -f compose.care.yaml up -d --no-build
docker compose -p qaromi-care -f compose.care.yaml ps
curl -fsS http://127.0.0.1:5173/api/health
```

Thay `build-YYYYMMDD` bằng tag đã thử ở staging. Đảm bảo các biến staging
đã được `unset` trước lệnh production. Kiểm tra tiếp đăng nhập thật, truy vấn
ticket, tải/xem ảnh, `https://care.qaromi.com/api/health`, rồi kiểm tra log:

```sh
docker compose -p qaromi-care -f compose.care.yaml logs --tail=100 api web
```

Không dùng `pm2` để chạy đồng thời trên cổng `13000`/`5173`. File
`ecosystem.config.cjs` chỉ còn để tham khảo lịch sử, không phải cách triển
khai production hiện tại.

## Rollback và backup

Giữ hai image tag của bản đang chạy và bản trước đó. Nếu bản mới lỗi và schema
database vẫn tương thích, đặt `CARE_IMAGE_TAG` về tag cũ rồi chạy lại
`docker compose -p qaromi-care -f compose.care.yaml up -d --no-build`. Không
chạy `down -v` và không xóa thư mục upload. Nếu có migration schema không
tương thích, khôi phục theo [hướng dẫn backup](docs/BACKUP_RESTORE.md) trước.

API dùng host network và lắng nghe `0.0.0.0`; chặn truy cập cổng API từ mạng
không tin cậy bằng firewall NAS/router. Chỉ mở cổng web cần cho Tunnel.
