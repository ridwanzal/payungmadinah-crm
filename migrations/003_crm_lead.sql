-- 003: inti lead, pipeline, tugas, aktivitas, template (PRD 10 §3.2–3.5). Idempoten.

CREATE TABLE IF NOT EXISTS crm_stage (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kode VARCHAR(32) NOT NULL,
  label VARCHAR(64) NOT NULL,
  sifat ENUM('buka','menang','tunda','gagal') NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  warna VARCHAR(16) NOT NULL DEFAULT 'gray',
  langkah_hari INT NULL COMMENT 'langkah berikut bawaan (hari)',
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_crm_stage_kode (kode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO crm_stage (kode, label, sifat, urutan, warna, langkah_hari) VALUES
 ('baru','Baru','buka',1,'gray',0),
 ('dihubungi','Dihubungi','buka',2,'blue',1),
 ('konsultasi','Konsultasi','buka',3,'cyan',1),
 ('penawaran','Penawaran','buka',4,'purple',2),
 ('pertimbangan','Pertimbangan','buka',5,'amber',3),
 ('siap_daftar','Siap Daftar','buka',6,'gold',0),
 ('terdaftar','Terdaftar','menang',7,'green',NULL),
 ('ditunda','Ditunda','tunda',8,'bronze',NULL),
 ('gagal','Gagal','gagal',9,'red',NULL);

CREATE TABLE IF NOT EXISTS crm_alasan_gagal (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kode VARCHAR(32) NOT NULL,
  label VARCHAR(128) NOT NULL,
  butuh_teks TINYINT(1) NOT NULL DEFAULT 0,
  urutan INT NOT NULL DEFAULT 0,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  UNIQUE KEY uq_crm_alasan_kode (kode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO crm_alasan_gagal (kode, label, butuh_teks, urutan) VALUES
 ('harga','Harga tidak cocok',0,1),
 ('jadwal','Jadwal/bulan tidak tersedia',0,2),
 ('travel_lain','Pilih travel lain',1,3),
 ('dana','Dana belum siap',0,4),
 ('tak_respon','Tidak ada respon',0,5),
 ('batal_niat','Batal niat / kondisi kesehatan',0,6),
 ('sudah_daftar','Sudah daftar lewat admin/cabang lain',0,7),
 ('spam','Spam / salah sambung',0,8),
 ('lainnya','Lainnya',1,9);

CREATE TABLE IF NOT EXISTS crm_kontak (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  phone_e164 VARCHAR(20) NULL,
  ig_handle VARCHAR(64) NULL,
  tiktok_handle VARCHAR(64) NULL,
  email VARCHAR(128) NULL,
  nama VARCHAR(128) NULL,
  kota VARCHAR(64) NULL,
  jenis_kelamin CHAR(1) NULL,
  wa_optin_at DATETIME NULL,
  opt_out_at DATETIME NULL,
  opt_out_alasan VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_crm_kontak_phone (phone_e164),
  KEY idx_crm_kontak_ig (ig_handle)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_lead (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kode VARCHAR(20) NULL,
  kontak_id INT NOT NULL,
  tipe ENUM('individu','keluarga','rombongan','repeat','referral') NOT NULL DEFAULT 'individu',
  owner_id INT NOT NULL,
  branch_id INT NULL,
  created_by INT NOT NULL,
  stage_id INT NOT NULL,
  suhu ENUM('dingin','hangat','panas') NULL,
  program VARCHAR(32) NULL,
  tipe_kamar VARCHAR(16) NULL,
  pax_dewasa INT NOT NULL DEFAULT 1,
  pax_anak INT NOT NULL DEFAULT 0,
  pax_bayi INT NOT NULL DEFAULT 0,
  kota_start CHAR(3) NULL,
  budget_min BIGINT NULL,
  budget_max BIGINT NULL,
  minat_belum_tahu TINYINT(1) NOT NULL DEFAULT 0,
  fleksibel TINYINT(1) NOT NULL DEFAULT 0,
  sumber VARCHAR(16) NOT NULL,
  kanal VARCHAR(16) NOT NULL,
  kampanye VARCHAR(32) NULL,
  organisasi VARCHAR(128) NULL,
  alasan_gagal_id INT NULL,
  alasan_gagal_teks VARCHAR(255) NULL,
  ditunda_sampai DATE NULL,
  kontak_pertama_at DATETIME NOT NULL,
  respon_pertama_at DATETIME NULL,
  aktivitas_terakhir_at DATETIME NOT NULL,
  tindak_lanjut_berikut_at DATETIME NULL,
  menang_at DATETIME NULL,
  gagal_at DATETIME NULL,
  pmc_closing_kode VARCHAR(64) NULL,
  pmc_status ENUM('menunggu_acc','acc','ditolak') NULL,
  catatan TEXT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  deleted_at DATETIME NULL,
  UNIQUE KEY uq_crm_lead_kode (kode),
  KEY idx_crm_lead_owner (owner_id, stage_id),
  KEY idx_crm_lead_branch (branch_id, stage_id),
  KEY idx_crm_lead_kontak (kontak_id),
  KEY idx_crm_lead_tl (tindak_lanjut_berikut_at),
  KEY idx_crm_lead_kp (kontak_pertama_at),
  KEY idx_crm_lead_sk (sumber, kanal)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_lead_minat_bulan (
  lead_id INT NOT NULL,
  periode CHAR(7) NOT NULL,
  PRIMARY KEY (lead_id, periode),
  KEY idx_crm_minat_periode (periode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_lead_anggota (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  nama VARCHAR(128) NOT NULL,
  hubungan VARCHAR(32) NULL,
  phone_e164 VARCHAR(20) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_anggota_lead (lead_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_lead_helper (
  lead_id INT NOT NULL,
  user_id INT NOT NULL,
  alasan VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (lead_id, user_id),
  KEY idx_crm_helper_user (user_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_lead_owner_log (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  dari_user_id INT NULL,
  ke_user_id INT NOT NULL,
  sumber VARCHAR(24) NOT NULL,
  alasan VARCHAR(255) NULL,
  oleh INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_ownerlog_lead (lead_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_activity (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  jenis VARCHAR(16) NOT NULL,
  arah ENUM('masuk','keluar','-') NOT NULL DEFAULT '-',
  hasil VARCHAR(32) NULL,
  isi TEXT NULL,
  terjadi_at DATETIME NOT NULL,
  sumber VARCHAR(16) NOT NULL DEFAULT 'manual',
  created_by INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_activity_lead (lead_id, terjadi_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_task (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  owner_id INT NOT NULL,
  jenis VARCHAR(16) NOT NULL,
  judul VARCHAR(255) NULL,
  jatuh_tempo_at DATETIME NOT NULL,
  hanya_tanggal TINYINT(1) NOT NULL DEFAULT 1,
  utama TINYINT(1) NOT NULL DEFAULT 1,
  status ENUM('terbuka','selesai','dibatalkan') NOT NULL DEFAULT 'terbuka',
  selesai_at DATETIME NULL,
  created_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  KEY idx_crm_task_owner (owner_id, status, jatuh_tempo_at),
  KEY idx_crm_task_lead (lead_id, status)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_template (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kode VARCHAR(32) NOT NULL,
  nama VARCHAR(64) NOT NULL,
  tujuan VARCHAR(32) NULL,
  isi TEXT NOT NULL,
  urutan INT NOT NULL DEFAULT 0,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  dipakai INT NOT NULL DEFAULT 0,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_crm_template_kode (kode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO crm_template (kode, nama, tujuan, urutan, isi) VALUES
 ('salam','Salam pembuka','baru',1,'Assalamualaikum {sapaan}, terima kasih sudah menghubungi Payung Madinah. Saya {nama_admin} yang akan membantu. Rencana umroh untuk berapa orang dan bulan apa?'),
 ('tanya','Tanya kebutuhan','konsultasi',2,'Assalamualaikum {sapaan}, boleh saya tahu rencana keberangkatannya bulan apa, berapa orang, dan berangkat dari kota mana? Supaya saya carikan paket yang paling pas.'),
 ('penawaran','Kirim penawaran','penawaran',3,'Assalamualaikum {sapaan}, berikut pilihan paket untuk {sapaan}: {trip}. Kalau ada yang ingin ditanyakan, saya siap bantu.'),
 ('fu1','Follow-up 1','pertimbangan',4,'Assalamualaikum {sapaan}, bagaimana kabarnya? Apakah sudah sempat melihat paket yang saya kirimkan? Kursi bulan tersebut masih tersedia.'),
 ('fu2','Follow-up 2','pertimbangan',5,'Assalamualaikum {sapaan}, saya {nama_admin} dari Payung Madinah. Apakah ada yang bisa saya bantu jelaskan lagi untuk rencana umrohnya?'),
 ('fu3','Follow-up 3','pertimbangan',6,'Assalamualaikum {sapaan}, semoga sehat selalu. Bila rencananya bergeser, tidak apa-apa. Kabari saya kapan saja, insyaAllah saya bantu carikan jadwal yang cocok.'),
 ('daftar','Konfirmasi daftar','siap_daftar',7,'Alhamdulillah {sapaan}, untuk pendaftaran mohon kirimkan foto KTP dan paspor (bila ada) setiap peserta, lalu DP sesuai paket. Saya bantu prosesnya hari ini.'),
 ('terima_kasih','Terima kasih DP','terdaftar',8,'Alhamdulillah, DP {sapaan} sudah kami terima. Jazakumullah khairan. Selanjutnya saya kabari jadwal pelunasan dan manasik.'),
 ('kembali','Selamat datang kembali','repeat',9,'Assalamualaikum {sapaan}, senang sekali bisa melayani kembali. Ada rencana umroh lagi bersama Payung Madinah?');

CREATE TABLE IF NOT EXISTS crm_kampanye (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kode VARCHAR(32) NOT NULL,
  nama VARCHAR(128) NOT NULL,
  sumber VARCHAR(16) NOT NULL DEFAULT 'organik',
  kanal VARCHAR(16) NOT NULL,
  aktif TINYINT(1) NOT NULL DEFAULT 1,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_crm_kampanye_kode (kode)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

INSERT IGNORE INTO crm_setting (kunci, nilai) VALUES
 ('jendela_milik_hari','14'),
 ('ambang_kursi_lebih','3');

CREATE TABLE IF NOT EXISTS crm_audit (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  user_id INT NULL,
  aksi VARCHAR(48) NOT NULL,
  objek VARCHAR(32) NULL,
  objek_id INT NULL,
  detail VARCHAR(500) NULL,
  ip VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_audit_objek (objek, objek_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
