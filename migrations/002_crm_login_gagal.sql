-- 002: jejak login gagal untuk pembatas laju login sementara. Idempoten. Sandi TIDAK disimpan.
CREATE TABLE IF NOT EXISTS crm_login_gagal (
  id BIGINT NOT NULL AUTO_INCREMENT PRIMARY KEY,
  identitas VARCHAR(128) NOT NULL,
  ip VARCHAR(64) NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  KEY idx_crm_login_gagal (identitas, created_at),
  KEY idx_crm_login_gagal_ip (ip, created_at)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
