-- 004: log tahap (waktu-di-tahap, laporan harian) + antrean sengketa (PRD 04 PIPE-03, 03 LEAD-25). Idempoten.
CREATE TABLE IF NOT EXISTS crm_lead_stage_log (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  dari_stage_id INT NULL,
  ke_stage_id INT NOT NULL,
  oleh INT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_stagelog_lead (lead_id, created_at),
  KEY idx_crm_stagelog_ke (ke_stage_id, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS crm_sengketa (
  id INT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  lead_id INT NOT NULL,
  jenis VARCHAR(16) NOT NULL DEFAULT 'minta_alih',
  pemohon_id INT NOT NULL,
  alasan VARCHAR(255) NULL,
  status ENUM('terbuka','diputus') NOT NULL DEFAULT 'terbuka',
  keputusan ENUM('tetap','alih','pemilik_plus_pembantu') NULL,
  diputus_oleh INT NULL,
  diputus_at DATETIME NULL,
  catatan VARCHAR(255) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_sengketa_status (status, created_at),
  KEY idx_crm_sengketa_lead (lead_id)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
