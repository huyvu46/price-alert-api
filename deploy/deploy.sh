#!/bin/sh
# Lên bản mới nhất:       sh deploy.sh
# Quay về một bản cũ:     sh deploy.sh <mã commit đầy đủ>
set -eu
cd "$(dirname "$0")"
IMAGE_TAG=${1:-latest}
export IMAGE_TAG

# Đặt trong hàm để sh đọc hết file trước, vì git pull có thể sửa chính file này.
main() {
  git pull --ff-only
  docker compose pull
  # Sao lưu trước, vì migration thay đổi cấu trúc database. Lần đầu chưa có gì.
  if [ -n "$(docker compose ps -q db)" ]; then sh backup.sh; fi
  docker compose up -d --wait --remove-orphans
  docker image prune -f
  docker compose ps
  echo "Đã chạy bản $IMAGE_TAG"
}
main
exit
