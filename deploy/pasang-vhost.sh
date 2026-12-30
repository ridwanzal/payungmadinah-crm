#!/usr/bin/env bash
# Pasang vhost Apache + sertifikat Let's Encrypt untuk crm.payungmadinah.id.
# Jalankan di VPS sebagai root; aman diulang.
#   bash deploy/pasang-vhost.sh
#   EMAIL=<email> bash deploy/pasang-vhost.sh   # hanya bila certbot belum punya akun di server ini
set -euo pipefail

HOST=crm.payungmadinah.id
SUMBER="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)/$HOST.conf"
TUJUAN="/etc/apache2/sites-available/$HOST.conf"
SERTIFIKAT="/etc/letsencrypt/live/$HOST/fullchain.pem"

gagal() { echo "[vhost] GAGAL: $*" >&2; exit 1; }

[ "$(id -u)" = 0 ] || gagal "jalankan sebagai root"
[ -d /etc/apache2/sites-available ] || gagal "Apache (Debian/Ubuntu) tidak ditemukan"
command -v certbot >/dev/null || gagal "certbot belum terpasang (apt install certbot python3-certbot-apache)"

a2enmod -q proxy proxy_http headers ssl

CADANGAN=
if [ -f "$TUJUAN" ]; then
  CADANGAN="$TUJUAN.bak-$(date +%Y%m%d%H%M%S)"
  cp -p "$TUJUAN" "$CADANGAN"
fi

# Gagal di langkah mana pun: kembalikan keadaan semula agar situs lain di Apache ini tetap aman.
pulihkan() {
  local kode=$?
  [ "$kode" = 0 ] && return
  echo "[vhost] gagal, mengembalikan konfigurasi semula" >&2
  if [ -n "$CADANGAN" ]; then
    cp -p "$CADANGAN" "$TUJUAN"
  else
    a2dissite -q "$HOST.conf" || true
    rm -f "$TUJUAN"
  fi
  apache2ctl configtest && systemctl reload apache2 || true
}
trap pulihkan EXIT

if [ ! -f "$SERTIFIKAT" ]; then
  # Vhost HTTP sementara supaya certbot bisa menjawab tantangan ACME untuk host ini.
  printf '<VirtualHost *:80>\n    ServerName %s\n</VirtualHost>\n' "$HOST" > "$TUJUAN"
  a2ensite -q "$HOST.conf"
  apache2ctl configtest
  systemctl reload apache2
  OPSI_EMAIL=()
  [ -n "${EMAIL:-}" ] && OPSI_EMAIL=(-m "$EMAIL")
  certbot certonly --apache -d "$HOST" --non-interactive --agree-tos "${OPSI_EMAIL[@]}" \
    --deploy-hook "systemctl reload apache2"
fi

cp "$SUMBER" "$TUJUAN"
a2ensite -q "$HOST.conf"
apache2ctl configtest
systemctl reload apache2
echo "[vhost] https://$HOST -> 127.0.0.1:3910 terpasang"
