-- User MySQL read-only untuk login sementara CRM memakai akun PMC (PRD 01 §interim).
-- Jalankan sebagai admin MySQL di server PMC. Ganti :DB_PMC dan :SANDI.
--   sed -e 's/:DB_PMC/db_payungmadinah_internal/' -e "s/:SANDI/$(openssl rand -hex 24)/" scripts/pmc_readonly_user.sql | mysql -u root -p
-- Hanya SELECT pada 4 tabel. Cabut saat SSO aktif: DROP USER 'crm_pmc_ro'@'127.0.0.1', 'crm_pmc_ro'@'localhost';
CREATE USER IF NOT EXISTS 'crm_pmc_ro'@'127.0.0.1' IDENTIFIED BY ':SANDI';
CREATE USER IF NOT EXISTS 'crm_pmc_ro'@'localhost' IDENTIFIED BY ':SANDI';
ALTER USER 'crm_pmc_ro'@'127.0.0.1' IDENTIFIED BY ':SANDI';
ALTER USER 'crm_pmc_ro'@'localhost' IDENTIFIED BY ':SANDI';
GRANT SELECT ON `:DB_PMC`.`users` TO 'crm_pmc_ro'@'127.0.0.1', 'crm_pmc_ro'@'localhost';
GRANT SELECT ON `:DB_PMC`.`levels` TO 'crm_pmc_ro'@'127.0.0.1', 'crm_pmc_ro'@'localhost';
GRANT SELECT ON `:DB_PMC`.`departments` TO 'crm_pmc_ro'@'127.0.0.1', 'crm_pmc_ro'@'localhost';
GRANT SELECT ON `:DB_PMC`.`branches` TO 'crm_pmc_ro'@'127.0.0.1', 'crm_pmc_ro'@'localhost';
