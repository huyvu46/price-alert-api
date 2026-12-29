#!/bin/sh
# Sao lưu database vào deploy/backups, giữ 14 ngày.
set -eu
umask 077
cd "$(dirname "$0")"
mkdir -p backups
file="backups/$(date +%Y-%m-%d-%H%M%S).dump"
# Ghi ra file tạm trước: hỏng giữa chừng thì không để lại bản sao lưu dở dang.
trap 'rm -f "$file.tmp"' EXIT
docker compose exec -T db pg_dump -U price -Fc price_alert > "$file.tmp"
docker compose exec -T db pg_restore --list < "$file.tmp" > /dev/null
mv "$file.tmp" "$file"
find backups -name '*.dump' -mtime +14 -delete
echo "Đã sao lưu: deploy/$file"
