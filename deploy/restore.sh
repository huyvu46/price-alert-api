#!/bin/sh
# Khôi phục database: sh restore.sh backups/<tên file>.dump
set -eu
cd "$(dirname "$0")"
file=${1:?"Cách dùng: sh restore.sh backups/<tên file>.dump"}
[ -s "$file" ] || { echo "Không có file $file" >&2; exit 1; }
printf 'Dữ liệu hiện tại sẽ bị thay bằng %s. Gõ "khoi phuc" để tiếp tục: ' "$file"
read -r answer
[ "$answer" = "khoi phuc" ] || { echo "Đã huỷ."; exit 1; }
sh backup.sh
docker compose stop api
# Lỗi giữa chừng thì trả lại nguyên trạng, không để database nửa cũ nửa mới.
docker compose exec -T db pg_restore -U price -d price_alert \
  --clean --if-exists --single-transaction < "$file"
docker compose up -d --wait
echo "Đã khôi phục từ $file"
