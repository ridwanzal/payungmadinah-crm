'use strict';

// Akses CRM khusus per akun PMC (npm run akses:admin). Hanya menambah peran; status akun tetap dari PMC.
const { promisePool } = require('../config/db');
const { peranDari } = require('../config/peran');

/** Peran saat login: izin khusus lebih dulu, lalu aturan jabatan PMC. */
exports.peranLogin = async (u) => {
  const [[r]] = await promisePool.query('SELECT peran FROM crm_akses_khusus WHERE user_id = ?', [u.id]);
  return r ? r.peran : peranDari(u);
};

exports.beri = (id, peran) => promisePool.query(
  'INSERT INTO crm_akses_khusus (user_id, peran) VALUES (?, ?) ON DUPLICATE KEY UPDATE peran = VALUES(peran)', [id, peran]);

exports.cabut = async (id) => (await promisePool.query('DELETE FROM crm_akses_khusus WHERE user_id = ?', [id]))[0].affectedRows;
