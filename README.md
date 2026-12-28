# Price Alert API

API đặt cảnh báo giá crypto: NestJS, PostgreSQL, Prisma.
Đang ở tuần 4: đăng nhập, phân quyền, 2FA, step-up, chống dò mật khẩu.

## Chạy

Cần Node.js 22.12 trở lên và Docker.

    cp .env.example .env         # rồi điền các khoá theo hướng dẫn trong file
    npm install                  # tự chạy "prisma generate"
    docker compose up -d --wait  # PostgreSQL ở cổng 55432
    npx prisma migrate dev       # tạo bảng
    npx prisma db seed           # tạo tài khoản mẫu
    npm run start:dev            # Swagger: http://localhost:3000/docs

Tài khoản mẫu, chỉ dùng ở máy local:

- `demo@example.com` / `demo-password`
- `admin@example.com` / `admin-password`

Trên Swagger: gọi `POST /auth/login`, chép `accessToken`, bấm **Authorize** rồi dán vào.

Xem dữ liệu: `npx prisma studio`

## Test

    npm run test:e2e

Test dùng database riêng `price_alert_test`, không đụng dữ liệu đang dùng.
