#!/bin/sh
# Tạo .env với khoá ngẫu nhiên. Không ghi đè file đã có.
set -eu
cd "$(dirname "$0")/.."
if [ -e .env ]; then
  echo ".env đã có, giữ nguyên."
  exit 0
fi
umask 077
sed \
  -e "s/^JWT_ACCESS_SECRET=.*/JWT_ACCESS_SECRET=\"$(openssl rand -hex 32)\"/" \
  -e "s/^TOTP_ENCRYPTION_KEY=.*/TOTP_ENCRYPTION_KEY=\"$(openssl rand -hex 32)\"/" \
  .env.example > .env
echo "Đã tạo .env. Muốn nhận tin Telegram thì điền thêm TELEGRAM_BOT_TOKEN."
