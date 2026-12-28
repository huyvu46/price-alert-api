# Price Alert API

API đặt cảnh báo giá crypto: NestJS, PostgreSQL, Prisma.
Đang ở tuần 2: dữ liệu lưu trong PostgreSQL.

## Chạy

Cần Node.js 22.12 trở lên và Docker.

    cp .env.example .env
    npm install                  # tự chạy "prisma generate"
    docker compose up -d --wait  # PostgreSQL ở cổng 55432
    npx prisma migrate dev       # tạo bảng
    npx prisma db seed           # tạo user demo và 2 cảnh báo mẫu
    npm run start:dev            # Swagger: http://localhost:3000/docs

Xem dữ liệu: `npx prisma studio`

## Test

    npm run test:e2e

Test dùng database riêng `price_alert_test`, không đụng dữ liệu đang dùng.
