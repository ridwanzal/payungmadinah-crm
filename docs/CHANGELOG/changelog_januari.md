## 2 Januari 2027 — Perbaikan lima cacat logika lead dan kinerja

- **Kode closing tidak bisa diklaim sales lain.** "Closing sudah dibuat di PMC" menolak closing atas nama sales lain, dan closing yang
  sudah dipakai lead lain kecuali nomor lead itu memang ada di closing tersebut (`config/kabarpmc.js` `tolakTautan`). Lead dari serah terima
  selalu boleh. Bila PMC mati saat kode diisi, ketidakcocokan masuk antrean sengketa begitu PMC terbaca lagi (`perluSengketa`).
- **Lead Ditunda ikut dijaga** dari pencatatan ganda. Jendela kepemilikan (bawaan 14 hari) baru berjalan sejak tanggal "ditunda sampai".
  Lead Ditunda yang bebas bisa diambil alih. Nomor milik sendiri yang sedang Ditunda ditambahkan ke lead lama, bukan dibuatkan lead baru.
- **Funnel Kinerja** dihitung dari tahap terjauh yang pernah dicapai (`crm_lead_stage_log`), jadi lead gagal/ditunda tidak hilang.
  Terdaftar hanya menghitung lead yang saat ini Terdaftar.
- **Tindak lanjut tepat waktu:** tugas yang ditunda atau dibatalkan setelah lewat jatuh tempo dihitung terlambat, termasuk data lama.
  Menjadwal ulang sebelum lewat tidak dihitung. Angka G2b bisa turun setelah rilis ini.
- **Pengingat "Selesaikan closing di PMC"** menjadi tugas tambahan (`crm_task.utama = 0`) dan tidak lagi membatalkan langkah berikut admin.
  Selesai saat closing tercatat atau aktivitas dicatat; bisa ditunda sendiri dari Hari Ini.
- `npm run test:db`: test kueri di DB MySQL sementara yang dibuat dan dihapus sendiri. Tanpa migrasi dan tanpa variabel `.env` baru.
