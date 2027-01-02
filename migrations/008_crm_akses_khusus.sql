-- 008: akses CRM khusus per akun PMC di luar aturan peran (config/peran.js), mis. pimpinan IT. Idempoten.
-- Isinya lewat `npm run akses:admin`, bukan migrasi. Login & sandi tetap dari PMC.
CREATE TABLE IF NOT EXISTS crm_akses_khusus (
  user_id INT NOT NULL PRIMARY KEY,
  peran VARCHAR(16) NOT NULL,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
