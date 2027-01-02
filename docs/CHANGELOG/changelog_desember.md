Changelog 21/12/2026 9:00PM

- Fondasi CRM Payung Madinah: kerangka aplikasi, tampilan dasar Hari Ini, dan pemeriksaan kesehatan sistem

## 21 Desember 2026 — Login sementara dengan akun PMC

- Halaman **Masuk** kini berupa form: username/email/nomor HP + kata sandi akun PMC.
- Sandi dicocokkan ke tabel `users` PMC lewat user MySQL **read-only** `crm_pmc_ro`
  (hanya SELECT pada `users`, `levels`, `departments`, `branches`; skrip `scripts/pmc_readonly_user.sql`).
  CRM tidak menyimpan sandi; identitas disalin ke `crm_user`.
- Akun nonaktif/resign ditolak; non-Sales ditolak. Batas 5 gagal per akun / 20 per IP dalam 15 menit
  (migrasi `002_crm_login_gagal.sql`).
- Sementara sampai SSO PMC (PRD 01) aktif; setelah itu `config/dbpmc.js`, `models/pmcakun.model.js`,
  `controllers/auth.handler.controller.js` dan user MySQL-nya dihapus.

## 21 Desember 2026 — CRM inti Fase 1 (mode manual, tanpa API WhatsApp)

- **Lead**: Tambah Cepat / Tempel Chat / Lengkap / preset Visitor (`/lead/tambah`, tombol `+` dan tombol `N`).
  Parser Tempel Chat berbasis aturan (`config/tempelchat.js`, dipakai server & peramban): nomor, nama,
  bulan (termasuk Ramadhan/Syawal/liburan sekolah), pax, kota → kota start, budget, program, kamar, kode kampanye.
- **Anti double-chat**: nomor dengan lead terbuka → milik sendiri digabung ke timeline; milik orang lain
  dilindungi → "Catat sebagai pembantu" / "Minta alih"; lewat jendela 14 hari → "Ambil alih". Log pemilik lengkap.
- **Daftar Lead** (Saya/Tim, cari nomor format apa pun, filter, ekspor CSV beraudit), **detail lead**
  (timeline, log cepat ≤ 3 ketuk, langkah berikut wajib, tahap + syarat, suhu, anggota, kepemilikan, opt-out),
  **Pipeline** kanban (seret), **Hari Ini** (perlu dibalas, terlambat, hari ini, tanpa langkah, ditunda segera aktif, tunda cepat).
- **WhatsApp klik-untuk-chat** dengan template (`{sapaan}`, `{nama_admin}`), variabel kosong tak terkirim, peringatan opt-out.
- **Closing manual**: "Buka Tambah Closing PMC" → isi kode closing → Terdaftar (Menunggu ACC) → ACC/Ditolak diisi manual
  sampai webhook PMC aktif.
- **Analisa Minat Bulan** (matriks 18 bulan + Salin Ringkasan), **Kinerja** (per admin, funnel, alasan gagal, sumber × kanal),
  **Papan Tim** (terlambat > 2 hari, tanpa langkah, Baru > 1 jam).
- **Pengaturan** (Manager/CSO): template WA, kode kampanye, jendela kepemilikan.
- Paket, Penawaran, Jamaah Saya: halaman "menunggu API integrasi PMC".
- Migrasi `003_crm_lead.sql`; 25 test unit.

## 22 Desember 2026 — Optimasi sasaran (G2, G5, G6, OWN)

- **Sasaran CRM di Kinerja:** empat indikator dengan target PRD 00 §3: lead aktif tanpa langkah (≤5%), tindak lanjut tepat waktu (≥85%), median respon pertama (≤15 mnt), dan lead baru yang dibalas di hari yang sama (≥90%). Warnanya hijau untuk tercapai, kuning untuk dekat, merah untuk jauh. Kebijakannya ada di `config/sasaran.js`.
- **Laporan Harian (menu baru):** draf isian laporan harian PMC per admin per tanggal, berisi chat masuk/follow up/lama, konsultasi, prospek, visitor, minat plus, dan asal sumber×kanal. Ada tombol Salin. SPV/Manager bisa memilih admin.
- **Tempel chat di form log aktivitas:** cap waktu WhatsApp mengisi waktu aktivitas, kontak pertama, dan respon pertama (`config/responchat.js`). Lead baru dari chat tempel yang sudah dibalas langsung pindah ke Dihubungi dengan waktu respon dari chat.
- **Riwayat tahap** (`crm_lead_stage_log`) tercatat di setiap perpindahan tahap dan menjadi dasar angka konsultasi.
- **Antrean sengketa minta alih** (`crm_sengketa`) di Papan Tim. SPV/Manager/CSO memutuskan Tetap, Tetap + pembantu, atau Alihkan. Keputusan tercatat di timeline dan audit.
- **Lonceng topbar:** jumlah tindak lanjut terlambat + lead baru yang belum dibalas.
- Migrasi `004_crm_sasaran.sql`. Respon yang tercatat lebih awal dari kontak pertama diabaikan di statistik.

## 27 Desember 2026 — User contoh (dev)

- `npm run seed:user`: 13 user contoh (ID 990001–990099) untuk semua peran dan tiga cabang.
- Login user contoh lewat form biasa (khusus development): akun `contoh<ID>` atau `contoh<ID>@contoh.invalid`, sandi dari `DEV_CONTOH_SANDI` (`config/logincontoh.js`).

## 28 Desember 2026 — PWA & pembaruan langsung

- **PWA:** CPM bisa dipasang di HP/desktop seperti aplikasi (`manifest.webmanifest`, ikon di `public/images/pwa/`, `sw.js`). Service worker hanya meng-cache aset statis; halaman selalu dari jaringan, dan saat offline tampil `offline.html`.
- **Lonceng langsung:** angka di topbar diperbarui tiap 60 detik lewat `GET /api/v1/lonceng`, tanpa memuat ulang halaman.
- **Papan Tim langsung:** halaman dimuat ulang otomatis tiap 60 detik bila tab terlihat dan pengguna tidak sedang mengetik. Bisa dijeda.

## 28 Desember 2026 — Perbaikan koneksi MySQL 8

- Server tidak lagi crash dengan `PUBLIC_KEY_RETRIEVAL_NOT_ALLOWED` setelah MySQL restart. Kunci publik `caching_sha2_password` diizinkan otomatis hanya untuk host lokal. Host jarak jauh memakai `DB_SSL=1` atau `DB_ALLOW_PUBLIC_KEY=1` (`config/dbaman.js`).
- Galat database saat login user contoh tidak lagi mematikan proses server.

## 28 Desember 2026 — Papan Tim dari data PMC, login CEO & CSO

- **Papan Tim** memuat seluruh tim Sales aktif dari PMC (nama, jabatan, atasan, cabang), termasuk yang belum pernah login ke CRM. Disinkron saat server mulai dan tiap 5 menit (`models/timsales.model.js`) lewat koneksi read-only yang sama dengan login sementara; diganti API I-01 saat tersedia. Anggota yang nonaktif/resign di PMC hilang dari papan.
- Kartu ringkasan tim di Papan Tim: anggota, lead aktif, lead baru, terlambat, tanpa langkah.
- **CEO bisa login** dengan peran baru `ceo`: melihat semua cabang, baca saja. Semua perubahan ditolak di server.
- **CSO** mendarat di Papan Tim dan punya menu Monitoring di atas; hak memutus sengketa, mengalihkan lead, dan Pengaturan tetap ada.
- Akun sistem PMC kini berperan `admin`, sehingga tidak terhitung sebagai anggota tim.
- User contoh (99xxxx) hanya tampil untuk sesama user contoh.

## 28 Desember 2026 — API integrasi PMC

- Sinkron tim Sales memakai API PMC `GET /api/crm/v1/users` bila `PMC_API_KEY` terisi (kunci dari repo PMC: `npm run crm:kunci`). Bila kosong, tetap lewat koneksi read-only.
- **Papan Tim** menampilkan jamaah ACC, target, dan peringkat resmi dari PMC untuk periode berjalan (29 → 28). Bila PMC tidak terjangkau, papan tetap tampil tanpa kolom itu.

## 28 Desember 2026 — Halaman Paket dari Occupancy Trip

- **Paket** menampilkan seluruh data Occupancy Trip PMC: grup, kode, tujuan, durasi, maskapai, rute, PNR, tanggal, kota start, status tiket & trip, kapasitas/terisi/sisa/okupansi, itinerary, harga, dan prospek. Bisa disaring menurut bulan, tujuan, maskapai, kota, status, dan jumlah kursi.
- Halaman detail paket: rincian kursi, jadwal penerbangan, harga per tier, closing per sales, prospek, dan daftar jamaah.
- Data disimpan 2 menit. Bila PMC tidak terjangkau, data terakhir tetap tampil dengan jamnya.

## 29 Desember 2026 — Akses CRM mengikuti status akun PMC

- Akun yang dinonaktifkan atau resign di PMC keluar dari CRM paling lama 60 detik kemudian, tidak lagi menunggu sesi 12 jam habis. Perubahan jabatan, departemen, atau cabang, serta permintaan login ulang dari PMC, meminta pengguna masuk lagi agar perannya diperbarui.
- Statusnya dibaca dari API PMC `GET /users/:id/status` bila `PMC_API_KEY` terisi; bila kosong, lewat koneksi read-only. Bila PMC tidak terjangkau, sesi tetap berjalan.
- Sesi yang dibuat sebelum rilis ini diminta masuk lagi satu kali.
- Tombol **Buka Tambah Closing PMC** mengikuti alamat `PMC_URL`, sehingga di development tidak lagi membuka PMC produksi. `PMC_CLOSING_URL` tersedia bila alamatnya berbeda.

## 29 Desember 2026 — Papan Lead berkelompok

- Halaman **Lead** kini terbuka dalam tampilan **Papan**: lead dikelompokkan menjadi Lead aktif, Terdaftar, Ditunda, dan Gagal. Tiap kelompok bisa dilipat dan menampilkan jumlah lead, total pax, rata-rata progres, dan jumlah yang terlambat.
- **Tahap** dan **Suhu** bisa diubah langsung dari papan. Ditunda, Gagal, dan Terdaftar tetap diatur dari halaman lead karena butuh isian tambahan.
- Tampilan **Tabel** yang lama tetap ada; pilihan tampilan diingat selama sesi.

## 29 Desember 2026 — Deploy produksi ke crm.payungmadinah.id

- Push ke `main` menjalankan lint, test, dan build, lalu men-deploy ke `https://crm.payungmadinah.id` (`.github/workflows/deploy.yml`, `deploy/deploy.sh`). Hasilnya dikirim ke Telegram.
- Skrip pemasangan domain dan HTTPS di Apache: `deploy/pasang-vhost.sh`. Panduan setup awal: `DEPLOYMENT.md`.
- `npm run migrate` tidak lagi gagal terhubung ke MySQL 8 lokal setelah MySQL restart.

## 29 Desember 2026 — Ikon launcher baru

- Ikon aplikasi di layar utama HP dan desktop diganti menjadi rumah dan keluarga berlatar hijau. Di iPhone, hapus ikon lama lalu pasang ulang agar ikon berganti; di Android ikon menyusul sendiri.
- Logo di halaman masuk, sidebar, topbar, halaman offline dan galat, serta ikon tab browser kini memakai gambar yang sama.

## 29 Desember 2026 — Filter sales di Analisa Minat Bulan

- **Analisa Minat Bulan** bisa disaring per **sales** (pemilik lead). SPV memilih dari cabangnya, Manager/CSO/CEO dari seluruh tim, staff hanya dirinya sendiri; viewer tetap melihat agregat saja.
- Tautan ke daftar Lead dan teks **Salin Ringkasan** mengikuti sales yang dipilih.

## 29 Desember 2026 — Ikon launcher: sales & tracking

- Ikon rumah dan keluarga dibatalkan. Ikon kembali ke gaya CPM berlatar emas, dengan gambar payung diganti ikon **sales** (grafik naik) dan **tracking** (pin lokasi). Logo di dalam aplikasi dan ikon tab browser ikut berubah.
- Di iPhone, hapus ikon lama lalu pasang ulang agar ikon berganti; di Android ikon menyusul sendiri.

## 29 Desember 2026 — Optimasi & perapian

- **Analisa Minat Bulan:** angka yang diklik kini membawa semua saringan ke daftar Lead, sehingga jumlahnya sama. Sebelumnya hanya bulan yang terbawa dan lead ditunda ikut terhitung. Siap Daftar, Terdaftar, Ditunda, dan Belum tahu juga bisa diklik. "Masuk 7/30/90 hari" dihitung per tanggal, bukan per jam.
- **Papan Tim, Laporan Harian, Kinerja, Minat Bulan:** kueri dijalankan bersamaan; Kinerja hanya mengambil waktu respon tim yang ditampilkan. Migrasi `005_crm_indeks.sql` menambah indeks aktivitas per admin dan lead per pemilik.
- **Tampilan pertama lebih cepat:** pustaka ikon dimuat di akhir halaman; font, ikon, dan gambar disimpan browser 7 hari.
- **PWA:** CSS baru langsung terpakai setelah rilis. Sebelumnya aplikasi yang terpasang bisa terus memakai CSS lama.
- **Keamanan:** batas login per IP tidak bisa lagi diakali dengan header `X-Forwarded-For` palsu. Sembilan paket npm yang tidak dipakai dihapus, termasuk `xlsx` dan `multer`; `morgan` dan `mysql2` bawaan penyimpanan sesi diperbarui.

## 29 Desember 2026 — Integrasi PMC lengkap

- **Closing otomatis**: closing yang dibuat, di-ACC, ditolak, atau dihapus di PMC langsung mengubah lead. Lead dikenali dari
  serah terima, lalu dari nomor HP. Yang terlewat ditarik ulang tiap 5 menit. Pencocokan ke lead sales lain masuk antrean sengketa.
- **Daftarkan ke PMC**: data lead dan anggota terbawa ke form Tambah Closing PMC. Hanya pemilik lead yang bisa memakainya,
  karena closing tercatat atas nama yang membukanya. Isi kode closing manual tetap ada, dan kodenya kini diperiksa ke PMC.
- **Penawaran** (`/penawaran`): 1–3 pilihan paket dengan harga PMC, tautan untuk calon jamaah (tanpa login, bisa disimpan PDF),
  tanda sudah dilihat, masa berlaku, versi baru, dan peringatan bila harga di PMC berubah.
- **Jamaah Saya** (`/jamaah-saya`): tagihan, data/dokumen yang kurang, dan keberangkatan. SPV ke atas melihat timnya.
- **Riwayat jamaah** di halaman lead: nomor yang sudah dikenal PMC (alumni atau sedang terdaftar), nama disamarkan.
- **Masuk dengan akun PMC (SSO)**: aktif setelah `SSO_CLIENT_SECRET` diisi di kedua aplikasi. Keluar berlaku di keduanya.
- **Impor Prospek PMC**: `npm run impor:prospek` (simulasi), `-- --jalan` untuk menulis. Aman dijalankan ulang.
- Bila API PMC gagal, pemeriksaan akun dan sinkron tim kembali memakai koneksi read-only.
- Migrasi `006_crm_integrasi.sql`. Di PMC: cabang `feat/crm-integrasi`, migrasi `854_crm_integrasi.sql`.

## 29 Desember 2026 — Catatan rilis CRM di PMC

- `docs/RILIS/rilis_<bulan>.md`: catatan rilis untuk pengguna, ditampilkan PMC di **Apa yang Baru**, tab **CRM Payung Madinah**.

## 30 Desember 2026 — Jamaah Tim untuk pimpinan

- **Jamaah Tim** (`/jamaah-saya` untuk SPV ke atas): ringkasan per cabang lalu per sales (jamaah, belum lunas, data kurang, berangkat ≤ 30 hari, sisa tagihan),
  saringan cabang dan sales, serta 50 jamaah per halaman menggantikan batas 300. Nama menu mengikuti peran; tampilan staff tetap.
- Cabang diambil dari `crm_user` menurut sales pemegang pendaftaran. Lingkup data tetap ditentukan PMC (`/registrations`), jadi butuh API integrasi PMC.

## 30 Desember 2026 — Buka PMC di tab baru

- Tautan **Buka PMC** (sidebar, menu profil, halaman menunggu integrasi) memakai `target="_blank" rel="noopener"`.

## 30 Desember 2026 — Email pemberitahuan pegawai

- Email per kejadian (PRD 04 PIPE-30): lead dialihkan, permintaan alih, putusannya, closing ditolak/dibatalkan/dihapus.
  Pelaku, akun nonaktif, dan akun contoh tidak dikirimi. Nomor telepon jamaah tidak ditulis di email.
- Antrean `crm_email` + daftar blokir `crm_email_blokir` (migrasi `007_crm_email.sql`), dikirim di latar tiap 30 detik.
  Penjaga dari PMC: periksa alamat & domain, plafon per menit/jam, berhenti saat penyedia menolak akun pengirim.
- Email yang tak terkirim dalam 24 jam dibatalkan; catatan email dihapus setelah 30 hari.
- Pengaturan → Email: saklar per kategori, status antrean, kirim ulang, email uji.
- `.env`: `MAIL_*` (lihat `.env.example`). Kosong = email mati tanpa mengganggu fitur lain; di luar produksi wajib `MAIL_ALLOWLIST`.
- Dependensi baru: `nodemailer`. Templat & pemeriksa alamat disalin dari PMC.

## 30 Desember 2026 — Performa 20 pengguna bersamaan

- Daftar, papan, pipeline, dan ekspor lead: lingkup "saya" dimulai dari lead milik pengguna (`Lingkup.klausa().milik`), bukan
  memindai seluruh lead; id dipilih dulu, baru digabungkan untuk baris yang tampil. Papan tidak lagi menghitung total yang dibuang.
- `utils/simpanan.js`: simpanan memori pendek (satu proses). Tahap, alasan gagal, aturan, dan cabang 60 detik; aturan langsung
  segar setelah disimpan. Perubahan `crm_stage`/`crm_alasan_gagal` langsung di DB terlihat paling lama 60 detik kemudian.
  Matriks minat dan API PMC (paket, trip jual, kinerja tim): permintaan bersamaan berbagi satu pemuatan.
- Sesi tidak ditulis ulang tiap permintaan (`disableTouch`); batas 12 jam tetap. Kueri kinerja & sasaran berjalan paralel.
- Pipeline memuat 50 kartu per kolom, Papan Tim 100 baris terlambat; keduanya bertautan ke daftar lengkap. Titik "Langsung" tidak lagi beranimasi.
- Terukur pada 12.000 lead uji, 20 pengguna tanpa jeda: median 92 → 30 ms, p95 287 → 75 ms, 165 → 450 permintaan/detik.
- Tanpa migrasi dan tanpa variabel `.env` baru.

## 31 Desember 2026 — Akses admin khusus per akun

- `npm run akses:admin -- <email>` (pemeriksaan), `--jalan` untuk memberi peran admin CRM ke satu akun PMC di luar tim Sales, `--cabut` untuk mencabut.
  Akun dan sandi tetap dari PMC; tidak ada data PMC yang diubah. Berlaku untuk login akun PMC dan SSO, selama PMC mengizinkan akunnya.
- Migrasi `008_crm_akses_khusus.sql`.

## 31 Desember 2026 — C-Level, Manager, dan SPV luar Sales bisa masuk (baca saja)

- Peran baru dari jabatan PMC (`config/peran.js`): `pantau` (C-Level & Manager di luar Sales, `level_order` 1–3) melihat semua cabang;
  `pantau_wil` (SPV di luar Sales, `level_order` 4) hanya cabangnya. Keduanya baca saja seperti CEO dan mendarat di Papan Tim.
- Tim Sales tidak berubah: CSO & Manager semua cabang, SPV/Branch Manager cabangnya, tetap bisa mengubah.
- Akun dan sandi tetap dari PMC. Tanpa migrasi dan tanpa variabel `.env` baru.
- Belum mencakup sisi PMC: `/registrations` & `/sales/team-performance` (Jamaah Tim, kolom closing) dan izin SSO (`config/ssocrm.js`) masih khusus Sales & CEO.
