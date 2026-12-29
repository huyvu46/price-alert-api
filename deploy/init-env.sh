#!/bin/sh
# Tạo deploy/.env với khoá ngẫu nhiên. Cách dùng: sh init-env.sh ten-mien.com
set -eu
cd "$(dirname "$0")"
domain=${1:?"Cách dùng: sh init-env.sh ten-mien.com"}
case $domain in
  *[!a-zA-Z0-9.-]*) echo "Tên miền không hợp lệ: $domain" >&2; exit 1 ;;
esac
if [ -e .env ]; then
  # Đổi khoá thì mọi người bị đăng xuất, 2FA hỏng và database không vào được.
  echo ".env đã có, giữ nguyên."
  exit 0
fi
umask 077
sed \
  -e "s/^DOMAIN=.*/DOMAIN=\"$domain\"/" \
  -e "s/^POSTGRES_PASSWORD=.*/POSTGRES_PASSWORD=\"$(openssl rand -hex 24)\"/" \
  -e "s/^JWT_ACCESS_SECRET=.*/JWT_ACCESS_SECRET=\"$(openssl rand -hex 32)\"/" \
  -e "s/^TOTP_ENCRYPTION_KEY=.*/TOTP_ENCRYPTION_KEY=\"$(openssl rand -hex 32)\"/" \
  .env.example > .env
echo "Đã tạo deploy/.env. Chép một bản vào trình quản lý mật khẩu:"
echo "mất TOTP_ENCRYPTION_KEY thì mọi tài khoản bật 2FA không đăng nhập được."
