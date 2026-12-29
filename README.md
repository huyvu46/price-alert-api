# Price Alert API

API đặt cảnh báo giá crypto: NestJS, PostgreSQL, Prisma, Redis, BullMQ.
Đang ở tuần 6: unit test, test với database thật, CI trên GitHub Actions.

## Chạy

Cần Node.js 22.12 trở lên và Docker.

    cp .env.example .env         # rồi điền các khoá theo hướng dẫn trong file
    npm install                  # tự chạy "prisma generate"
    docker compose up -d --wait  # PostgreSQL cổng 55432, Redis cổng 56379
    npx prisma migrate dev       # tạo bảng
    npx prisma db seed           # tạo tài khoản mẫu
    npm run start:dev            # Swagger: http://localhost:3000/docs

Tài khoản mẫu, chỉ dùng ở máy local:

- `demo@example.com` / `demo-password`
- `admin@example.com` / `admin-password`

Trên Swagger: gọi `POST /auth/login`, chép `accessToken`, bấm **Authorize** rồi dán vào.

Xem dữ liệu: `npx prisma studio`

## Luồng xử lý

1. `price-ingest` giữ kết nối WebSocket tới Binance, chỉ đăng ký cặp giá đang có cảnh báo.
2. `alert-matcher` tìm cảnh báo chạm ngưỡng, đánh dấu và lưu thông báo trong một transaction.
3. `notify-queue` đưa thông báo vào BullMQ, và quét lại những cái bị sót.
4. `notify.processor` gửi Telegram, lỗi tạm thời thì thử lại.

## Nhận tin qua Telegram

1. Nhắn `/newbot` cho @BotFather, chép token vào `TELEGRAM_BOT_TOKEN` trong `.env`.
2. Chạy server, gọi `POST /auth/me/telegram/link` rồi mở `url` nhận được và bấm **Start**.

## Test

    npm test             # unit test, không cần Docker
    npm run test:e2e     # test API, database và hàng đợi, cần Docker
    npm run test:cov     # như trên, kèm độ phủ

Test e2e dùng database riêng `price_alert_test`, không đụng dữ liệu đang dùng.
