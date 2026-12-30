-- 006: integrasi PMC — kabar webhook, tautan closing, serah terima, penawaran (PRD 02 §5–7, 05). Idempoten.
CREATE TABLE IF NOT EXISTS crm_pmc_event (
  event_id CHAR(36) NOT NULL PRIMARY KEY,
  peristiwa VARCHAR(40) NOT NULL,
  data TEXT NOT NULL,
  diproses_at DATETIME NULL,
  galat VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_pmc_event_waktu (created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_handover (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  user_id INT NOT NULL,
  selesai_at DATETIME NULL,
  diingatkan_at DATETIME NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_handover_lead (lead_id),
  KEY idx_crm_handover_buka (selesai_at, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_penawaran (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  versi INT NOT NULL DEFAULT 1,
  token CHAR(32) NOT NULL,
  status ENUM('draf','terkirim','dilihat','diterima','diganti') NOT NULL DEFAULT 'draf',
  sapaan VARCHAR(140) NOT NULL,
  pax_dewasa INT NOT NULL,
  pax_anak INT NOT NULL DEFAULT 0,
  pax_bayi INT NOT NULL DEFAULT 0,
  opsi TEXT NOT NULL COMMENT 'JSON 1-3 opsi: salinan trip + harga publish PMC saat dibuat',
  syarat TEXT NULL,
  berlaku_sampai DATE NOT NULL,
  opsi_dipilih INT NULL COMMENT 'indeks opsi yang diterima',
  harga_berubah TINYINT(1) NOT NULL DEFAULT 0,
  terkirim_at DATETIME NULL,
  dilihat_at DATETIME NULL,
  dilihat_terakhir_at DATETIME NULL,
  jumlah_lihat INT NOT NULL DEFAULT 0,
  created_by INT NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  UNIQUE KEY uq_crm_penawaran_token (token),
  KEY idx_crm_penawaran_lead (lead_id, versi)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

SET @ada = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'crm_lead' AND column_name = 'pmc_closing_id');
SET @sql = IF(@ada = 0, 'ALTER TABLE crm_lead ADD COLUMN pmc_closing_id INT NULL, ADD KEY idx_crm_lead_pmc_closing (pmc_closing_id)', 'DO 0');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @ada = (SELECT COUNT(*) FROM information_schema.columns WHERE table_schema = DATABASE() AND table_name = 'crm_lead' AND column_name = 'pmc_prospek_id');
SET @sql = IF(@ada = 0, 'ALTER TABLE crm_lead ADD COLUMN pmc_prospek_id INT NULL, ADD UNIQUE KEY uq_crm_lead_prospek (pmc_prospek_id)', 'DO 0');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

-- Template bawaan memakai tautan penawaran; yang sudah disunting tim tidak disentuh.
UPDATE crm_template SET isi = 'Assalamualaikum {sapaan}, berikut penawaran paket umroh dari Payung Madinah: {link_penawaran} Kalau ada yang ingin ditanyakan, saya siap bantu.'
 WHERE kode = 'penawaran' AND isi = 'Assalamualaikum {sapaan}, berikut pilihan paket untuk {sapaan}: {trip}. Kalau ada yang ingin ditanyakan, saya siap bantu.';

INSERT IGNORE INTO crm_setting (kunci, nilai) VALUES
 ('penawaran_hari', '3'),
 ('penawaran_syarat', 'Harga per orang dan mengikuti ketersediaan kursi saat pendaftaran.\nPembayaran hanya melalui rekening resmi Payung Madinah; bukti bayar berupa kwitansi resmi.');
