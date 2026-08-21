# Build ứng dụng mobile

## Chuẩn bị

```bash
cd qaromi_mobile
cp .env.example .env
npm install
npm run typecheck
```

Biến bắt buộc:

```env
EXPO_PUBLIC_API_BASE_URL=https://care.qaromi.com
EXPO_PUBLIC_PUBLIC_LOOKUP_URL=https://care.qaromi.com/#public-lookup
```

## Android APK thử nghiệm

```bash
eas login
eas build --platform android --profile preview
```

## Android production

Cấu hình profile production thành AAB và chạy:

```bash
eas build --platform android --profile production
```

## iOS

Cần Apple Developer Program. Để thử nội bộ Ad Hoc, đăng ký UDID rồi build profile internal. Để dùng TestFlight/App Store:

```bash
eas build --platform ios --profile production
eas submit --platform ios
```

Không đưa token Expo, Apple certificate hoặc provisioning profile vào Git.

