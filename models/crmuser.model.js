'use strict';

const { promisePool } = require('../config/db');
const { CONTOH_SQL } = require('../config/logincontoh');

// Salinan tipis identitas PMC (tanpa sandi) — PRD 10 §3.1.
exports.simpanDariPmc = async (u, peran) => {
  await promisePool.query(
    `INSERT INTO crm_user (id, nama, email, phone, department_id, level_id, level_nama, level_order,
                           peran, branch_id, branch_kota, supervisor_id, aktif, synced_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())
     ON DUPLICATE KEY UPDATE nama=VALUES(nama), email=VALUES(email), phone=VALUES(phone),
       department_id=VALUES(department_id), level_id=VALUES(level_id), level_nama=VALUES(level_nama),
       level_order=VALUES(level_order), peran=VALUES(peran), branch_id=VALUES(branch_id),
       branch_kota=VALUES(branch_kota), supervisor_id=VALUES(supervisor_id), aktif=1, synced_at=NOW()`,
    [u.id, u.nama_lengkap || u.credential, u.email || null,
      u.nomor_handphone ? String(u.nomor_handphone).slice(0, 16) : null,
      u.department_id, u.level_id, u.level_name || null, u.level_order ?? null,
      peran, u.branch_id || null, u.branch_city || null, u.supervisor_id || null]
  );
};

/** Anggota yang tak lagi aktif di PMC. User contoh, viewer, pemantau & akses khusus tidak disentuh (tak ada di daftar tim Sales). */
exports.nonaktifkanSelain = async (ids) => {
  if (!ids.length) return 0;
  const [r] = await promisePool.query(
    `UPDATE crm_user SET aktif = 0 WHERE aktif = 1 AND NOT (${CONTOH_SQL}) AND COALESCE(peran, '') NOT IN ('viewer', 'pantau', 'pantau_wil')
       AND id NOT IN (SELECT user_id FROM crm_akses_khusus) AND id NOT IN (?)`, [ids]);
  return r.affectedRows;
};

exports.sinkronTerakhir = async () => {
  const [[r]] = await promisePool.query(`SELECT MAX(synced_at) AS at FROM crm_user WHERE aktif = 1 AND NOT (${CONTOH_SQL})`);
  return r.at;
};

exports.jumlahGagal = async (identitas, ip, menit) => {
  const [[r]] = await promisePool.query(
    `SELECT
       (SELECT COUNT(*) FROM crm_login_gagal WHERE identitas = ? AND created_at > NOW() - INTERVAL ? MINUTE) AS per_akun,
       (SELECT COUNT(*) FROM crm_login_gagal WHERE ip = ? AND created_at > NOW() - INTERVAL ? MINUTE) AS per_ip`,
    [identitas, menit, ip, menit]
  );
  return r;
};
exports.catatGagal = (identitas, ip) =>
  promisePool.query('INSERT INTO crm_login_gagal (identitas, ip) VALUES (?, ?)', [identitas, ip]);
exports.bersihkanGagal = (identitas) =>
  promisePool.query('DELETE FROM crm_login_gagal WHERE identitas = ?', [identitas]);

exports.byId = async (id) => {
  const [[r]] = await promisePool.query('SELECT * FROM crm_user WHERE id = ?', [id]);
  return r || null;
};
