# Đưa lên server

Cần: một máy Ubuntu 24.04 (x86, RAM 2 GB), một tên miền.

## 1. Chuẩn bị

- **Tường lửa của nhà cung cấp:** chỉ mở cổng 22, 80 và 443.
- **Tên miền:** tạo bản ghi `A` trỏ về IP tĩnh của server. Kiểm tra bằng `dig +short ten-mien.com`, phải ra đúng IP. Làm bước này trước, vì chứng chỉ HTTPS chỉ xin được khi tên miền đã trỏ đúng.
- **Image:** vào GitHub → Packages, mở từng gói `price-alert-api`, `price-alert-web`, `price-alert-migrate` → Package settings → Change visibility → **Public**. Chỉ làm một lần.

## 2. Cài server

    ssh -i ~/.ssh/<khoá> ubuntu@<IP>
    git clone https://github.com/huyvu46/price-alert-api.git
    cd price-alert-api/deploy
    sudo sh setup-server.sh

Mở cửa sổ khác thử SSH lại. Vào được thì mới thoát cửa sổ cũ, rồi đăng nhập lại để dùng được Docker.

## 3. Chạy

    cd price-alert-api/deploy
    sh init-env.sh ten-mien.com
    nano .env          # điền TELEGRAM_BOT_TOKEN và SENTRY_DSN nếu có
    sh deploy.sh

Mở `https://ten-mien.com`. Lần đầu có thể chờ khoảng một phút để xin chứng chỉ.

Bot Telegram của server phải khác bot dùng ở máy local, vì mỗi bot chỉ cho một nơi nhận tin.

## 4. Sao lưu mỗi ngày

    crontab -e

Thêm dòng sau (3 giờ sáng giờ server):

    0 3 * * * cd $HOME/price-alert-api/deploy && sh backup.sh >> backup.log 2>&1

Bản sao lưu nằm cùng máy với database, hỏng máy là mất cả hai. Bật thêm snapshot tự động của nhà cung cấp.

Khôi phục: `sh restore.sh backups/<tên file>.dump`. Hãy thử một lần trước khi cần đến thật.

## 5. Khi có lỗi

    docker compose ps                                    # container nào hỏng
    docker compose logs api --since 1h | grep '"level":50'   # chỉ lỗi
    docker compose logs api --since 1h | grep <mã request>   # lần theo một request
    docker compose logs caddy --tail 50                  # lỗi chứng chỉ HTTPS

Mã request nằm trong header `X-Request-Id` của mọi phản hồi từ API.

## 6. Lên bản mới, quay về bản cũ

    sh deploy.sh                    # bản mới nhất trên main
    sh deploy.sh <mã commit đầy đủ>    # quay về một bản cũ

Quay về bản cũ không hoàn tác migration. Vì vậy migration nên thêm trước, xoá sau.

## 7. Theo dõi

- **Uptime:** cho UptimeRobot hoặc dịch vụ tương tự gọi `https://ten-mien.com/api/health/ready` mỗi 5 phút.
- **Lỗi trong code:** tạo project trên sentry.io, điền `SENTRY_DSN` rồi chạy lại `sh deploy.sh`.
