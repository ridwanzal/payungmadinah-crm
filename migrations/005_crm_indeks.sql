-- 005: indeks laporan Kinerja, Papan Tim, dan Laporan Harian (hitungan per admin per rentang tanggal). Idempoten.
SET @ada = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'crm_activity' AND index_name = 'idx_crm_activity_oleh');
SET @sql = IF(@ada = 0, 'CREATE INDEX idx_crm_activity_oleh ON crm_activity (created_by, terjadi_at)', 'DO 0');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;

SET @ada = (SELECT COUNT(*) FROM information_schema.statistics WHERE table_schema = DATABASE() AND table_name = 'crm_lead' AND index_name = 'idx_crm_lead_owner_kp');
SET @sql = IF(@ada = 0, 'CREATE INDEX idx_crm_lead_owner_kp ON crm_lead (owner_id, kontak_pertama_at)', 'DO 0');
PREPARE st FROM @sql; EXECUTE st; DEALLOCATE PREPARE st;
