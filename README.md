# Chạm Ngưỡng

[![CI](https://github.com/huyvu46/price-alert-api/actions/workflows/ci.yml/badge.svg)](https://github.com/huyvu46/price-alert-api/actions/workflows/ci.yml)

Đặt một mức giá crypto, nhận tin Telegram khi thị trường chạm tới.

- **Backend:** NestJS, PostgreSQL, Prisma, Redis, BullMQ
- **Frontend:** React, TanStack Query, Tailwind CSS
- **Bảo mật:** argon2, refresh token xoay vòng, 2FA, xác thực lại cho thao tác nhạy cảm, chống dò mật khẩu, CSP chặt

## Chạy cả hệ thống

Chỉ cần Docker.

    sh scripts/init-env.sh              # tạo .env với khoá ngẫu nhiên
    docker compose up -d --build --wait

Mở http://localhost:8080 và tạo tài khoản.

Xem log: `docker compose logs api --since 1h`. Dừng: `docker compose down`.

## Nhận tin qua Telegram

1. Nhắn `/newbot` cho @BotFather, chép token vào `TELEGRAM_BOT_TOKEN` trong `.env`.
2. Chạy lại `docker compose up -d --wait`.
3. Vào trang **Tài khoản**, bấm **Liên kết Telegram**.

Chưa có token thì thông báo chỉ in ra log.

## Luồng xử lý

1. `price-ingest` giữ kết nối WebSocket tới Binance, chỉ đăng ký cặp giá đang có cảnh báo.
2. `alert-matcher` tìm cảnh báo chạm ngưỡng, đánh dấu và lưu thông báo trong một transaction.
3. `notify-queue` đưa thông báo vào BullMQ, và quét lại những cái bị sót.
4. `notify.processor` gửi Telegram, tối đa 25 tin mỗi giây, lỗi tạm thời thì thử lại.

## Phát triển

Cần Node.js 22.12 trở lên. Dừng bản đóng gói trước (`docker compose down`), vì hai bản cùng chạy sẽ tranh nhau nhận tin của bot Telegram.

    sh scripts/init-env.sh
    docker compose up -d --wait db redis   # chỉ PostgreSQL và Redis
    npm ci
    npx prisma migrate dev
    npx prisma db seed                     # tạo tài khoản mẫu
    npm run start:dev                      # API: http://localhost:3000/docs

    cd web && npm ci && npm run dev        # giao diện: http://localhost:5173

Tài khoản mẫu, chỉ dùng ở máy local: `demo@example.com` / `demo-password` và `admin@example.com` / `admin-password`.

## Test

    npm test                 # unit test, không cần Docker
    npm run test:e2e         # API, database và hàng đợi, cần Docker
    npm run test:cov         # như trên, kèm độ phủ
    cd web && npm test       # frontend

Test e2e dùng database riêng `price_alert_test`, không đụng dữ liệu đang dùng.
