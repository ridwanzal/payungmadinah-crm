# AGENTS.md

**CRM Payung Madinah** — workspace Admin Sales & Admin CS. Aplikasi terpisah dari PMC
(`../payungmadinah-app-internal`) dengan **stack & konvensi yang sama**: Express + Handlebars (hbs)
MVC di atas MariaDB/MySQL, Tailwind v4 + Alpine.js + Lucide. Copy UI berbahasa Indonesia.
Spesifikasi produk: [docs/prd/README.md](docs/prd/README.md).

## Commands

```bash
npm start          # dev: Tailwind watch + nodemon (port 3910)
npm run serve      # server saja
npm run tw:build   # build CSS sekali
npm run migrate    # migrasi migrations/NNN_*.sql (status: npm run migrate:status)
npm test           # test unit (node --test)
npm run lint       # ESLint, 0 error wajib
```

- Port: **CRM 3910** (dev PM2 `crm-pm-dev` 3911). **PMC 3900/3901** — jangan bentrok.
- DB sendiri: `db_payungmadinah_crm`. **Jangan query DB PMC langsung**; data PMC lewat API
  integrasi + webhook (PRD 02). Angka closing/periode/kursi/peringkat diminta dari PMC, tak dihitung ulang.
- Login lewat SSO PMC (PRD 01) bila `SSO_CLIENT_SECRET` terisi, selain itu form akun PMC. Dev bisa memakai `DEV_LOGIN_USER_ID` (hanya bila
  `NODE_ENV` & `APP_ENV` = development).
- `SESSION_SECRET` wajib; tak ada rahasia cadangan di kode.

## Konvensi (ikuti PMC)

`routes/*.routes.js` (tipis) → `controllers/*.controller.js` (baca/render) & `*.handler.controller.js`
(mutasi POST) → `models/*.model.js` (semua SQL, `promisePool`, selalu placeholder `?`).
Kebijakan murni di `config/<fitur>.js` + test unit. Migrasi idempoten bernomor. JSON:
`{ success, data?, message? }`. Setiap rilis menulis entri `docs/CHANGELOG/changelog_<bulan>.md`.
Perubahan yang terasa oleh pengguna ditulis juga di `docs/RILIS/rilis_<bulan>.md` (judul `Changelog DD/MM/YYYY`, butir `-`,
tanpa istilah teknis): PMC menampilkannya di `/apa-yang-baru/crm`, dan dibaca seluruh pegawai.

## Email

Hanya ke pegawai dan per kejadian (PRD 04 PIPE-30), tidak pernah ke jamaah atau rekap massal. Selalu lewat
`services/email.notifikasi.js` → `services/mail.queue.js`; jangan memanggil `config/mailer.js` langsung.
Kategori di `config/email.js`, saklarnya di Pengaturan → Email. Di luar produksi wajib `MAIL_ALLOWLIST`.

## Disalin dari PMC (jaga tetap sama)

`tailwind/input.css` (design system `pm-*` utuh), `public/fonts/`, `public/assets/vendor/{alpine,lucide}`,
`utils/pagination.js` + `views/partials/components/pagination.hbs`, `eslint.config.js`, dan helper umum
di `utils/hbsutils.js`, `services/email.template.js`, `services/mail.deliverability.js`,
`public/images/email-{band.jpg,sun.png}`. Bila PMC mengubah berkas-berkas ini, salin ulang — jangan bercabang diam-diam.
