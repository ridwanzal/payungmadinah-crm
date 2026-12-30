'use strict';

// Antrean email (crm_email) & daftar blokir alamat (crm_email_blokir).
const { promisePool } = require('../config/db');

const potong = (s) => String(s || '').slice(0, 500);

/** → true bila baris baru tersimpan; kunci yang sama tidak diantre dua kali. */
exports.antre = async ({ kategori, ke, subjek, html, kunci = null, tolak = null }) => {
  const [r] = await promisePool.query(
    `INSERT INTO crm_email (kategori, ke, subjek, html, kunci, status, galat) VALUES (?, ?, ?, ?, ?, ?, ?)
     ON DUPLICATE KEY UPDATE id = id`,
    [kategori, ke, subjek.slice(0, 255), html, kunci, tolak ? 'diblokir' : 'menunggu', tolak]);
  return !!r.insertId;
};

/** Baris 'mengirim' yang ditinggal proses mati dikembalikan; dihitung satu percobaan karena mungkin sudah terkirim. */
exports.lepasNyangkut = () => promisePool.query(
  `UPDATE crm_email SET status = IF(percobaan >= 2, 'gagal', 'menunggu'), percobaan = percobaan + 1, galat = 'Proses berhenti saat mengirim'
    WHERE status = 'mengirim' AND updated_at < NOW() - INTERVAL 5 MINUTE`);

/** Kabar lebih tua dari 24 jam sudah tidak berguna; isi email dihapus setelah 30 hari. */
exports.bersihkan = async () => {
  await promisePool.query("UPDATE crm_email SET status = 'gagal', galat = 'Kedaluwarsa: tidak terkirim dalam 24 jam' WHERE status = 'menunggu' AND created_at < NOW() - INTERVAL 24 HOUR");
  await promisePool.query("DELETE FROM crm_email WHERE status <> 'mengirim' AND created_at < NOW() - INTERVAL 30 DAY");
};

exports.klaim = async () => {
  const [[row]] = await promisePool.query("SELECT * FROM crm_email WHERE status = 'menunggu' AND kirim_setelah <= NOW() ORDER BY id LIMIT 1");
  if (!row) return null;
  const [r] = await promisePool.query("UPDATE crm_email SET status = 'mengirim' WHERE id = ? AND status = 'menunggu'", [row.id]);
  return r.affectedRows ? row : null;
};

exports.terkirim = (id) => promisePool.query("UPDATE crm_email SET status = 'terkirim', terkirim_at = NOW(), percobaan = percobaan + 1, galat = NULL WHERE id = ?", [id]);
exports.gagal = (id, galat) => promisePool.query("UPDATE crm_email SET status = 'gagal', percobaan = percobaan + 1, galat = ? WHERE id = ?", [potong(galat), id]);
exports.blokirBaris = (id, galat) => promisePool.query("UPDATE crm_email SET status = 'diblokir', galat = ? WHERE id = ?", [potong(galat), id]);
/** hitung=false: penyedia menolak akun kita, jadi jatah percobaan email ini tidak dipakai. */
exports.tunda = (id, menit, galat, hitung) => promisePool.query(
  "UPDATE crm_email SET status = 'menunggu', kirim_setelah = NOW() + INTERVAL ? MINUTE, percobaan = percobaan + ?, galat = ? WHERE id = ?",
  [menit, hitung ? 1 : 0, potong(galat), id]);

exports.terkirimSejamIni = async () => {
  const [[r]] = await promisePool.query("SELECT COUNT(*) AS n FROM crm_email WHERE status = 'terkirim' AND terkirim_at >= NOW() - INTERVAL 1 HOUR");
  return Number(r.n);
};

exports.alasanBlokir = async (email) => {
  const [[r]] = await promisePool.query('SELECT alasan FROM crm_email_blokir WHERE email = ?', [email]);
  return r ? r.alasan || 'Alamat diblokir' : null;
};
exports.blokir = (email, alasan) => promisePool.query('INSERT IGNORE INTO crm_email_blokir (email, alasan) VALUES (?, ?)', [email, potong(alasan)]);

exports.ringkasan = async () => {
  const [rows] = await promisePool.query('SELECT status, COUNT(*) AS n FROM crm_email GROUP BY status');
  return Object.fromEntries(rows.map((r) => [r.status, Number(r.n)]));
};
exports.terakhir = async () => {
  const [rows] = await promisePool.query('SELECT id, kategori, ke, subjek, status, galat, created_at FROM crm_email ORDER BY id DESC LIMIT 30');
  return rows;
};

/** Kirim ulang yang gagal/diblokir; blokir alamatnya ikut dibuka. created_at diperbarui agar tak langsung kedaluwarsa. */
exports.ulang = async (id) => {
  const [[row]] = await promisePool.query("SELECT ke FROM crm_email WHERE id = ? AND status IN ('gagal', 'diblokir')", [id]);
  if (!row) return null;
  await promisePool.query('DELETE FROM crm_email_blokir WHERE email = ?', [row.ke]);
  await promisePool.query("UPDATE crm_email SET status = 'menunggu', percobaan = 0, galat = NULL, kirim_setelah = NOW(), created_at = NOW() WHERE id = ?", [id]);
  return row.ke;
};

/** Pemutus permintaan alih: SPV cabang lead; cabang tanpa SPV → CSO & Manager. */
exports.pemutus = async (branchId) => {
  const [spv] = await promisePool.query("SELECT id, nama, email, aktif FROM crm_user WHERE aktif = 1 AND peran = 'spv' AND branch_id = ?", [branchId || 0]);
  if (spv.length) return spv;
  const [atas] = await promisePool.query("SELECT id, nama, email, aktif FROM crm_user WHERE aktif = 1 AND peran IN ('cso', 'manager')");
  return atas;
};
