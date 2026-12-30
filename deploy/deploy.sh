#!/usr/bin/env bash
# Deploy produksi CRM -> https://crm.payungmadinah.id. Dijalankan DI VPS, oleh GitHub Actions
# (.github/workflows/deploy.yml) atau manual:
#   bash /root/web/payungmadinah-crm/deploy/deploy.sh
# Semua langkah sebelum PM2 yang gagal menghentikan deploy; proses lama tetap jalan.
set -euo pipefail

URL_LOKAL=http://127.0.0.1:3910/api/v1/health
URL_PUBLIK=https://crm.payungmadinah.id/api/v1/health

cd "$(dirname "${BASH_SOURCE[0]}")/.."
gagal() { echo "[deploy] GAGAL: $*" >&2; exit 1; }

if [ "${1:-}" != --lanjut ]; then
  # Satu deploy pada satu waktu (Actions & manual bisa berbarengan). Kunci ikut terbawa lewat exec.
  exec 9> .git/deploy.lock
  flock -n 9 || gagal "deploy lain sedang berjalan"
  [ "$(git branch --show-current)" = main ] || gagal "checkout server harus di branch main"
  git pull --ff-only origin main
  # Lanjutkan dengan versi skrip yang baru ditarik.
  exec bash deploy/deploy.sh --lanjut
fi

echo "[deploy] commit $(git rev-parse --short HEAD)"

if [ -s "$HOME/.nvm/nvm.sh" ]; then
  set +eu
  # shellcheck disable=SC1091
  . "$HOME/.nvm/nvm.sh"
  set -eu
fi
command -v node >/dev/null || gagal "node tidak ditemukan"
command -v pm2 >/dev/null || gagal "pm2 tidak ditemukan"
[ "$(node -p 'process.versions.node.split(".")[0]')" = 22 ] || gagal "butuh Node 22, terpasang $(node -v)"

# .env produksi: tolak konfigurasi development atau yang belum lengkap.
[ -f .env ] || gagal ".env belum ada (salin deploy/env.produksi.example)"
nilai() { sed -n "s/^$1=//p" .env | tail -n 1 | tr -d "\r\"'"; }
[ "$(nilai APP_ENV)" = production ] || gagal "APP_ENV di .env harus production"
[ "$(nilai NODE_ENV)" = production ] || gagal "NODE_ENV di .env harus production"
for k in SESSION_SECRET DB_NAME DB_USER DB_PASS PMC_URL PMC_DB_NAME PMC_DB_USER PMC_DB_PASS; do
  [ -n "$(nilai "$k")" ] || gagal "$k di .env masih kosong"
done

# Penanda ada di dalam node_modules: instalasi yang gagal di tengah selalu diulang.
SIDIK=$(cat package.json package-lock.json | sha256sum | cut -d' ' -f1)
if [ "$(cat node_modules/.sidik-deploy 2>/dev/null || true)" != "$SIDIK" ]; then
  npm ci --include=dev --no-audit --no-fund   # dev ikut: CLI Tailwind dipakai saat build
  echo "$SIDIK" > node_modules/.sidik-deploy
fi

npm run tw:build
npm run migrate
# 9>&-: daemon PM2 tidak boleh mewarisi kunci deploy.
pm2 startOrReload ecosystem.config.js --only crm-pm --update-env 9>&-

tunggu() { # url, jumlah percobaan
  local i
  for i in $(seq 1 "$2"); do
    if curl -fsS --max-time 5 "$1" 2>/dev/null | grep -q '"db":true'; then
      echo "[smoke] $1 OK (percobaan $i)"
      return 0
    fi
    sleep 2
  done
  return 1
}
if ! tunggu "$URL_LOKAL" 15; then
  pm2 logs crm-pm --lines 40 --nostream || true
  gagal "aplikasi tidak sehat di port 3910"
fi
tunggu "$URL_PUBLIK" 5 || gagal "aplikasi sehat, tetapi $URL_PUBLIK tidak menjawab: periksa vhost (deploy/pasang-vhost.sh)"
echo "[deploy] selesai: https://crm.payungmadinah.id"
