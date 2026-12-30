-- 007: antrean email keluar & daftar blokir alamat (pola mail_queue PMC). Idempoten.
CREATE TABLE IF NOT EXISTS crm_email (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  kategori VARCHAR(32) NOT NULL,
  ke VARCHAR(255) NOT NULL,
  subjek VARCHAR(255) NOT NULL,
  html MEDIUMTEXT NOT NULL,
  status ENUM('menunggu','mengirim','terkirim','gagal','diblokir') NOT NULL DEFAULT 'menunggu',
  percobaan INT NOT NULL DEFAULT 0,
  galat VARCHAR(500) NULL,
  kunci VARCHAR(120) NULL COMMENT 'anti-dobel; NULL = tanpa pemeriksaan',
  kirim_setelah DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  terkirim_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  UNIQUE KEY uq_crm_email_kunci (kunci),
  KEY idx_crm_email_antre (status, kirim_setelah),
  KEY idx_crm_email_terkirim (status, terkirim_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_email_blokir (
  email VARCHAR(255) NOT NULL PRIMARY KEY,
  alasan VARCHAR(500) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
