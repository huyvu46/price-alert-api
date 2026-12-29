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

Đưa lên server thật với HTTPS: xem [docs/DEPLOY.md](docs/DEPLOY.md).

## Nhận tin qua Telegram

1. Nhắn `/newbot` cho @BotFather, chép token vào `TELEGRAM_BOT_TOKEN` trong `.env`.
2. Chạy lại `docker compose up -d --wait`.
3. Vào trang **Tài khoản**, bấm **Liên kết Telegram**.

Chưa có token thì thông báo chỉ in ra log.

## Kiến trúc

```mermaid
flowchart LR
  user([Trình duyệt]) -->|HTTPS| caddy[Caddy]
  caddy --> web[nginx + React]
  web -->|/api| api[API]
  binance([Binance]) -->|WebSocket| ingest

  subgraph nest [NestJS]
    api
    ingest[price-ingest] --> matcher[alert-matcher]
    notify[notify.processor]
  end

  api --> pg[(PostgreSQL)]
  ingest -->|giá mới nhất| redis[(Redis)]
  matcher -->|đánh dấu và lưu thông báo<br/>trong một transaction| pg
  matcher -->|job| redis
  redis -->|BullMQ| notify
  notify --> telegram([Telegram])
```

1. `price-ingest` giữ kết nối WebSocket tới Binance, chỉ đăng ký cặp giá đang có cảnh báo, tự nối lại khi mất kết nối.
2. `alert-matcher` tìm cảnh báo chạm ngưỡng, đánh dấu và lưu thông báo trong một transaction.
3. Thông báo được đưa vào hàng đợi BullMQ. Mất Redis thì thông báo vẫn nằm trong PostgreSQL và được đưa vào lại sau.
4. `notify.processor` gửi Telegram, tối đa 25 tin mỗi giây, lỗi tạm thời thì thử lại.

### Vài quyết định thiết kế

- **Không gửi trùng:** ràng buộc unique theo cảnh báo và lần báo, job có id cố định, worker kiểm tra trạng thái trước khi gửi. Telegram không hỗ trợ idempotency key, nên nếu worker chết đúng lúc vừa gửi xong thì vẫn có thể trùng một tin. Chấp nhận trùng còn hơn mất tin.
- **So giá với ngưỡng, không so với giá trước đó:** mất kết nối rồi nối lại mà giá vẫn qua ngưỡng thì vẫn báo. Trường hợp bị lỡ là giá vượt ngưỡng rồi quay về trong lúc mất kết nối.
- **Refresh token dùng một lần:** dùng lại token cũ thì cả phiên bị huỷ, vì có thể đã bị đánh cắp.
- **Test với database thật**, chỉ giả lập Binance và Telegram.

### Chưa làm

- Mã khôi phục khi mất điện thoại có 2FA.
- Gửi thư xác nhận khi đăng ký và đổi email.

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
