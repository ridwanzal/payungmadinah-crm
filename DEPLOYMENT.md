# Deployment produksi: crm.payungmadinah.id

GitHub Actions → SSH → [deploy/deploy.sh](deploy/deploy.sh) di VPS → PM2 `crm-pm` (port 3910) → Apache (HTTPS).
CRM berjalan di VPS yang sama dengan PMC, dengan folder, database, dan proses sendiri.

| Pemicu | Yang jalan |
|---|---|
| Pull request ke `main` | `ci`: lint, test, build CSS |
| Push ke `main` / tombol **Run workflow** | `ci` → `deploy` → notifikasi Telegram |

## Setup awal (sekali, sebagai root di VPS)

1. **Kode**

   ```bash
   cd /root/web
   git clone https://github.com/ridwanzal/payungmadinah-crm.git
   cd payungmadinah-crm
   ```

   `git pull` harus bisa berjalan tanpa menanyakan sandi (deploy key atau kredensial tersimpan).

2. **Database CRM** (di `mysql -u root -p`; ganti `SANDI`, hasil `openssl rand -hex 24`)

   ```sql
   CREATE DATABASE db_payungmadinah_crm CHARACTER SET utf8mb4;
   CREATE USER 'crm_app'@'127.0.0.1' IDENTIFIED BY 'SANDI';
   CREATE USER 'crm_app'@'localhost' IDENTIFIED BY 'SANDI';
   GRANT ALL ON db_payungmadinah_crm.* TO 'crm_app'@'127.0.0.1', 'crm_app'@'localhost';
   ```

3. **Akses login PMC**: buat user read-only `crm_pmc_ro` mengikuti
   [scripts/pmc_readonly_user.sql](scripts/pmc_readonly_user.sql). Catat sandinya untuk `.env`.

4. **`.env`**: isi semua yang kosong, kecuali bagian SSO. `PMC_API_KEY` dibuat di folder PMC
   dengan `npm run crm:kunci`; bila kosong, kolom closing dan halaman Paket tidak punya data PMC.

   ```bash
   cp deploy/env.produksi.example .env && chmod 600 .env && nano .env
   ```

   Webhook dan SSO menyusul setelah cabang integrasi PMC dirilis dan migrasi `854_crm_integrasi.sql`-nya jalan.
   Nilai di kiri (`.env` PMC) harus sama dengan nilai di kanan (`.env` CRM):

   | `.env` PMC | `.env` CRM |
   |---|---|
   | `CRM_WEBHOOK_URL=https://<domain CRM>/hooks/pmc` | (tidak ada) |
   | `CRM_WEBHOOK_SECRET` | `PMC_WEBHOOK_SECRET` |
   | `SSO_CLIENT_SECRET` (minimal 32 karakter) | `SSO_CLIENT_SECRET` |
   | `SSO_REDIRECT_URI=https://<domain CRM>/auth/callback` | `SSO_REDIRECT_URI` |
   | `SSO_AKTIF=true` | `SSO_ISSUER=https://<domain PMC>/sso` |

   Email pemberitahuan: isi `MAIL_USER` dan `MAIL_PASS`. Sebaiknya buat mailbox sendiri di hPanel
   (mis. `crm@payungmadinah.id`), karena mailbox yang dipakai bersama PMC akan berhenti bersama bila ditangguhkan.
   Kosong = email mati. Setelah deploy, uji dari Pengaturan → Email → Kirim email uji ke saya.

5. **Domain & HTTPS** (DNS harus sudah menunjuk ke VPS ini)

   ```bash
   bash deploy/pasang-vhost.sh
   ```

6. **Deploy pertama**, lalu simpan daftar PM2 agar CRM hidup lagi setelah server restart.
   Pastikan `app-pm` juga berstatus online sebelum `pm2 save`.

   ```bash
   bash deploy/deploy.sh
   pm2 ls && pm2 save
   ```

7. **GitHub Secrets** di repo CRM (secret repo PMC tidak ikut terbaca): `VPS_HOST`, `VPS_USER`,
   `VPS_SSH_KEY` (atau `VPS_PASSWORD`), `TELEGRAM_BOT_TOKEN`, `TELEGRAM_CHAT_ID`. Telegram opsional.

## Yang dilakukan deploy.sh

1. `git pull --ff-only` dari `main`.
2. Memeriksa Node 22 dan `.env` (menolak mode development atau isian wajib yang kosong).
3. `npm ci` bila dependensi berubah, `npm run tw:build`, `npm run migrate`.
4. `pm2 startOrReload` untuk `crm-pm` saja; PMC tidak disentuh.
5. Memeriksa `/api/v1/health` di port 3910, lalu di `https://crm.payungmadinah.id`.

Gagal di langkah 1–3: proses lama tetap berjalan. Gagal di langkah 5: versi baru sudah berjalan
dan perlu diperbaiki; tidak ada rollback otomatis.

## Kembali ke versi sebelumnya

`git revert <commit>` lalu push ke `main`. Migrasi database tidak ikut dibatalkan.

## Bila gagal

| Gejala | Periksa |
|---|---|
| `git pull` gagal | `git status` di server: ada perubahan lokal, atau kredensial Git |
| Migrasi gagal | `npm run migrate:status` |
| Tidak sehat di port 3910 | `pm2 logs crm-pm`, `.env`, koneksi database |
| Domain tidak menjawab | `apache2ctl -S`, `tail /var/log/apache2/error.log` |
| Email tidak terkirim | Pengaturan → Email, `MAIL_*` di `.env`, status mailbox di hPanel |
| Tidak bisa login padahal sehat | `PMC_DB_*` di `.env` dan hak user `crm_pmc_ro` |
