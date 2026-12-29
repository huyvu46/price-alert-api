#!/bin/sh
# Chuẩn bị server Ubuntu mới. Chạy một lần: sudo sh setup-server.sh
# Chạy lại cũng không sao.
set -eu
[ "$(id -u)" = 0 ] || { echo "Cần chạy bằng sudo" >&2; exit 1; }
user=${SUDO_USER:-ubuntu}

# Tắt đăng nhập bằng mật khẩu mà chưa có khoá SSH thì sẽ tự khoá mình ở ngoài.
home=$(getent passwd "$user" | cut -d: -f6)
if [ ! -s "$home/.ssh/authorized_keys" ]; then
  echo "User $user chưa có khoá SSH, dừng lại để không bị khoá ở ngoài." >&2
  exit 1
fi

echo "==> Cập nhật hệ thống và bật tự vá lỗi bảo mật"
export DEBIAN_FRONTEND=noninteractive
apt-get update
apt-get -y upgrade
apt-get -y install ca-certificates curl git unattended-upgrades
printf 'APT::Periodic::Update-Package-Lists "1";\nAPT::Periodic::Unattended-Upgrade "1";\n' \
  > /etc/apt/apt.conf.d/20auto-upgrades

echo "==> Cài Docker từ kho chính thức"
if ! command -v docker >/dev/null; then
  install -m 0755 -d /etc/apt/keyrings
  curl -fsSL https://download.docker.com/linux/ubuntu/gpg -o /etc/apt/keyrings/docker.asc
  chmod a+r /etc/apt/keyrings/docker.asc
  . /etc/os-release
  echo "deb [arch=$(dpkg --print-architecture) signed-by=/etc/apt/keyrings/docker.asc] https://download.docker.com/linux/ubuntu $VERSION_CODENAME stable" \
    > /etc/apt/sources.list.d/docker.list
  apt-get update
  apt-get -y install docker-ce docker-ce-cli containerd.io docker-compose-plugin
fi
usermod -aG docker "$user"

echo "==> Thêm 2 GB swap để không bị hết RAM đột ngột"
if [ ! -e /swapfile ]; then
  fallocate -l 2G /swapfile
  chmod 600 /swapfile
  mkswap /swapfile
  swapon /swapfile
  echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi

echo "==> SSH: chỉ cho đăng nhập bằng khoá, cấm root"
# Số 00 để đứng trước: sshd dùng giá trị đọc được đầu tiên.
printf 'PasswordAuthentication no\nKbdInteractiveAuthentication no\nPermitRootLogin no\n' \
  > /etc/ssh/sshd_config.d/00-hardening.conf
sshd -t
systemctl reload ssh

echo "Xong. Giữ nguyên cửa sổ này, mở cửa sổ khác thử SSH lại trước khi thoát."
