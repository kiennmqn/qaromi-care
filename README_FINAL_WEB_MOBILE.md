# QAROMI CARE — Web + Mobile

## Mobile 0.5.3 (versionCode 11) — icon người dùng chốt

- Dùng nguyên ảnh `logo qaromi.png` do người dùng cung cấp làm icon ứng dụng.
- Chỉ chuyển ảnh về đúng 1024 x 1024 PNG; không thay đổi thiết kế, tỷ lệ hay nội dung logo.
- Áp dụng đồng thời cho icon thường và adaptive icon Android.

Không sửa backend, không chạy SQL.

## Mobile 0.5.2 (versionCode 10) — tinh chỉnh giao diện báo cáo

- Tăng kích thước logo lên mức trung gian: lớn hơn 0.5.1 nhưng vẫn có vùng an toàn để Samsung không cắt Q và chữ i.
- Báo cáo thực hiện hiển thị rõ `KH` cho số khách hàng DVGT và `SP` cho số sản phẩm Qaromi; dùng dấu gạch ngang thay dấu chấm.
- Lũy kế năm bổ sung danh sách tất cả phòng ban gồm số nhân viên, sản lượng/dịch vụ, doanh thu và doanh thu bình quân; chọn phòng vẫn tải chi tiết nhân viên phía dưới.

Chỉ cần copy đè `qaromi_mobile` và build APK versionCode 10; không sửa backend, không chạy SQL.

## Mobile 0.5.1 (versionCode 9) — hotfix crash và vùng an toàn icon

- Sửa đúng nguyên nhân crash khi mở hộp chọn: các trang Tra cứu đã import nhầm `SelectModal` dạng named export thay vì default export.
- Hộp chọn không còn dùng native `Modal`, giảm rủi ro tương thích Android và vẫn hỗ trợ tìm kiếm ngay trên màn hình.
- Sửa crash khi chuyển `Vận động`/`Thực hiện`: xóa dữ liệu tab cũ trước khi render tab mới và chuẩn hóa số phần trăm trước khi hiển thị.
- Thu nhỏ cụm logo Qaromi Care, mở rộng vùng an toàn hai bên để Samsung bo góc không cắt chữ Q hoặc chữ i.

Chỉ cần copy đè `qaromi_mobile` và build APK versionCode 9; không sửa backend, không chạy SQL.

## Mobile 0.5.0 (versionCode 8) — Unit User và sửa crash tra cứu

- Thay hộp chọn/tìm kiếm bằng Modal toàn màn hình ổn định trên Android; không còn phụ thuộc `String.normalize`, nguyên nhân có thể làm Hermes đóng app trên một số máy.
- Tra cứu cá nhân, phòng ban, vận chuyển và lũy kế vẫn tự động tải lại sau khi đổi bộ lọc.
- Unit User có thêm `Điều hành đơn vị`: tổng quan tháng/năm, báo cáo vận động so với kế hoạch và báo cáo kết quả thực hiện.
- Unit User có thêm `Đối soát vận chuyển`: tra theo phòng ban hoặc cá nhân, tổng hợp số đơn, sản lượng, doanh thu và cước.
- Các chức năng chỉ dành cho Admin như quản lý nhân sự, users, danh mục và cấu hình hệ thống không đưa lên mobile; bắt buộc dùng Web PC.
- Thay icon ứng dụng bằng mẫu Qaromi Care mới dựa trên biểu tượng Q của QUAWACO, kích thước 1024 x 1024.

Bản này không có SQL migration và không cần sửa backend nếu server đã dùng backend Phase 3/0.4.1. Copy đè `qaromi_mobile`, chạy typecheck rồi build APK versionCode 8.

## Mobile 0.4.1 (versionCode 7) — hoàn thiện thao tác và tra cứu

- Khi hoàn thành Ticket, app tự đề xuất doanh thu từ đơn giá dịch vụ hoặc đơn giá sản phẩm nhân số lượng; Unit/Manager/Admin vẫn có thể sửa trước khi chốt.
- Biểu mẫu chi tiết Ticket tự nâng theo bàn phím, tăng vùng cuộn cuối trang; các ô ngày thực hiện, doanh thu và lý do hủy có nhãn rõ ràng.
- Tra cứu đơn hàng tự tải lại sau khi chọn cá nhân/phòng ban, trạng thái hoặc đổi khoảng ngày; không cần bấm nút Tra cứu.
- Bổ sung hai trang native trong app: Tra cứu vận chuyển và Lũy kế năm. Các bộ lọc đều tự tải dữ liệu.
- Hộp tìm nhân viên/phòng ban nâng theo bàn phím và giữ vùng kết quả đủ cao để chọn.

Khi triển khai 0.4.1 cần copy đè cả `backend` và `qaromi_mobile`, restart API rồi build APK mới. Không có SQL migration mới.

## Mobile Phase 3 — 0.4.0 (versionCode 6)

- Unit User, Manager và Admin xem danh sách Ticket theo đúng phạm vi backend.
- Mở chi tiết để cập nhật tiến độ khách (chỉ đơn không giao cá nhân).
- Chốt doanh thu/ngày thực hiện và hoàn thành Ticket.
- Đơn giao cá nhân bị khóa hoàn thành cho tới khi người giao xác nhận đã giao khách.
- Unit gửi yêu cầu hủy; Manager/Admin duyệt hoặc không duyệt hủy.
- Tra cứu chung chạy native trong app: cá nhân/phòng ban, khoảng ngày, trạng thái, thống kê và danh sách chi tiết; không mở trình duyệt.

Phase này chưa đưa báo cáo vận hành, báo cáo thực hiện và quản trị danh mục/người dùng lên mobile. Các phần đó tiếp tục sử dụng Web để giữ giao diện mobile gọn và sẽ triển khai ở Phase kế tiếp.

## Mobile 0.3.0 (versionCode 5)

- Dùng logo QUAWACO thật trên màn hình đăng nhập và icon Android.
- Employee tạo đơn nước Khối Văn phòng có thể tìm nhân viên theo tên/phòng ban để nhờ giao hộ.
- Backend chỉ chấp nhận người giao đang hoạt động.
- Danh sách/chi tiết đơn Qaromi có người giao chỉ lấy trạng thái vận chuyển làm trạng thái chính, không hiện `Chưa liên lạc` gây hiểu nhầm.

Trước khi build APK 0.3.0 phải copy đè backend mới và restart `qaromi-api`, vì API `/api/tickets/meta` cần trả thêm `deliveryEmployees`.

## Nội dung đã sửa

- Cước Employee mặc định xem cả năm hiện tại, đơn mới nhất ở đầu danh sách.
- Chỉ khi chọn `Lọc theo tháng` mới gửi tháng lên API; nút `Lọc dữ liệu` dùng đúng chế độ đang chọn.
- Đơn Qaromi đã phân công cá nhân giao chỉ hiện trạng thái vận chuyển. Không còn hiện/cập nhật trạng thái xử lý khách gây nhầm lẫn.
- Đơn giao cho đơn vị và đơn dịch vụ không có người vận chuyển vẫn dùng trạng thái xử lý khách như cũ.
- Mobile native 0.2.0: chi tiết đơn chỉ đọc, Đơn tôi giao, Cước vận chuyển, Tra cứu chung.

## A. Cập nhật Web trên NAS bằng PuTTY

Giải nén ZIP vào thư mục tạm, sau đó copy đè các thư mục `backend`, `frontend`, `sql` vào `/volume1/web/dvgt_qaromi2`.

```bash
cd /volume1/web/dvgt_qaromi2/backend
npm install
npm run build

cd /volume1/web/dvgt_qaromi2/frontend
npm install
npm run build

cd /volume1/web/dvgt_qaromi2
pm2 restart ecosystem.config.cjs
pm2 logs --lines 80
```

Migration `sql/phase2_employee_delivery.sql` chỉ cần chạy nếu máy chưa có các cột delivery_status/timestamp. Nếu hệ thống hiện đã chạy Phase 2 thì không chạy lại cũng được.

Sau khi restart, trên PC nhấn `Ctrl + F5`. Nếu vẫn thấy giao diện cũ, xóa cache site `qaromi.duckdns.org:5173` rồi mở lại.

## B. Chuẩn bị source Mobile

```bash
cd /volume1/web/dvgt_qaromi2/qaromi_mobile
cp .env.example .env
npm install
npx expo-doctor
npm run typecheck
```

Nếu source cũ báo TypeScript 6 không còn hỗ trợ `baseUrl`, hãy dùng `tsconfig.json` mới trong gói này (đã bỏ alias không sử dụng).

File `.env` mặc định dùng:

```env
EXPO_PUBLIC_API_BASE_URL=http://qaromi.duckdns.org:5173
EXPO_PUBLIC_PUBLIC_LOOKUP_URL=http://qaromi.duckdns.org:5173/#public-lookup
```

Hai biến public này cũng được khai báo trong `eas.json > build.preview.env`, vì `.env` bị `.gitignore` loại khỏi gói EAS Build. APK preview vì vậy vẫn nhận đúng API khi build trên cloud.

Ứng dụng dùng plugin `expo-build-properties` để bật cleartext HTTP trong AndroidManifest, phù hợp máy chủ HTTP hiện tại. Khi HTTPS hoàn chỉnh, đổi hai URL sang HTTPS và bỏ cấu hình `usesCleartextTraffic` khỏi plugin trong `app.json`.

## C. Build APK bằng EAS

Thực hiện trên PC có Node.js (khuyến nghị Node 20/22):

```powershell
cd qaromi_mobile
Copy-Item .env.example .env
npm install
npm install -g eas-cli
eas login
eas build --platform android --profile preview
```

Mobile 0.2.0 ghim `react` và `react-dom` cùng phiên bản `19.2.3` để tránh npm tự lấy hai patch version khác nhau trên Windows.

Lần đầu EAS hỏi tạo Android keystore thì chọn `Generate new keystore`. Khi build xong EAS trả đường dẫn tải file `.apk`; tải về điện thoại và cài đặt.

## D. Kiểm thử bắt buộc

1. Employee mở Cước vận chuyển: mặc định cả năm, dữ liệu mới nhất trước.
2. Chọn `Theo tháng`, chọn một tháng không có đơn, bấm lọc: danh sách phải rỗng và tổng bằng 0.
3. Chọn lại tháng có đơn: chỉ hiện đơn của tháng đó.
4. Admin/Unit mở đơn có cá nhân giao: chỉ thấy khối `Vận chuyển`, không thấy `Xử lý khách` và không có ô `Tiến độ`.
5. Employee nhận hàng rồi giao khách; Unit chỉ được `Đối soát & hoàn thành` sau trạng thái đã giao.
6. Mobile: bấm một đơn để xem chi tiết; xác nhận nhận/giao; kiểm tra cước theo cả năm và theo tháng.
