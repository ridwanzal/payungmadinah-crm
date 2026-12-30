'use strict';

// Penawaran (PRD 05 §4). Isinya salinan saat dibuat; versi lama disimpan.
const crypto = require('crypto');
const { promisePool } = require('../config/db');
const P = require('../config/penawaran');
const Lingkup = require('../config/lingkup');
const PmcApi = require('./pmcapi.model');
const Kerja = require('./kerja.model');

const PILIH = `SELECT p.*, DATE_FORMAT(p.berlaku_sampai, '%Y-%m-%d') AS berlaku_sampai, l.kode AS lead_kode, l.owner_id, l.branch_id,
         k.nama AS lead_nama, k.phone_e164, u.nama AS owner_nama, u.phone AS owner_phone
    FROM crm_penawaran p JOIN crm_lead l ON l.id = p.lead_id AND l.deleted_at IS NULL
    JOIN crm_kontak k ON k.id = l.kontak_id LEFT JOIN crm_user u ON u.id = l.owner_id`;
const bentuk = (r) => (r ? { ...r, opsi: JSON.parse(r.opsi) } : null);

exports.byId = async (id) => bentuk((await promisePool.query(`${PILIH} WHERE p.id = ?`, [id]))[0][0]);
exports.byToken = async (t) => (/^[a-f0-9]{32}$/.test(String(t)) ? bentuk((await promisePool.query(`${PILIH} WHERE p.token = ?`, [t]))[0][0]) : null);
exports.byLead = async (leadId) => (await promisePool.query(`${PILIH} WHERE p.lead_id = ? ORDER BY p.versi DESC`, [leadId]))[0].map(bentuk);

exports.daftar = async (user, tab, batas = 200) => {
  const lk = Lingkup.klausa(user, tab);
  const [rows] = await promisePool.query(`${PILIH} WHERE p.status <> 'diganti' AND ${lk.sql} ORDER BY p.id DESC LIMIT ?`, [...lk.params, batas]);
  return rows.map(bentuk);
};

/** Versi baru menggantikan versi yang masih terbuka. */
exports.buat = async (d) => {
  const conn = await promisePool.getConnection();
  try {
    await conn.beginTransaction();
    // Kunci baris lead: dua penawaran bersamaan tak boleh bernomor versi sama.
    await conn.query('SELECT id FROM crm_lead WHERE id = ? FOR UPDATE', [d.leadId]);
    const [[v]] = await conn.query('SELECT COALESCE(MAX(versi), 0) + 1 AS n FROM crm_penawaran WHERE lead_id = ?', [d.leadId]);
    await conn.query("UPDATE crm_penawaran SET status = 'diganti' WHERE lead_id = ? AND status IN (?)", [d.leadId, P.HIDUP]);
    const [r] = await conn.query(
      `INSERT INTO crm_penawaran (lead_id, versi, token, sapaan, pax_dewasa, pax_anak, pax_bayi, opsi, syarat, berlaku_sampai, created_by)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [d.leadId, v.n, crypto.randomBytes(16).toString('hex'), d.sapaan, d.pax.dewasa, d.pax.anak, d.pax.bayi, JSON.stringify(d.opsi), d.syarat || null, d.berlaku, d.oleh]);
    await conn.commit();
    return { id: r.insertId, versi: v.n };
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
};

exports.kirim = async (id) => (await promisePool.query(
  "UPDATE crm_penawaran SET status = 'terkirim', terkirim_at = NOW() WHERE id = ? AND status = 'draf'", [id]))[0].affectedRows > 0;

exports.lihat = async (p) => {
  await promisePool.query(
    `UPDATE crm_penawaran SET jumlah_lihat = jumlah_lihat + 1, dilihat_at = COALESCE(dilihat_at, NOW()), dilihat_terakhir_at = NOW(),
            status = IF(status IN ('draf', 'terkirim'), 'dilihat', status) WHERE id = ?`, [p.id]);
  if (!p.dilihat_at) await Kerja.sistem(p.lead_id, `Penawaran v${p.versi} dibuka calon jamaah`, null);
};

exports.terima = async (id, indeks) => (await promisePool.query(
  "UPDATE crm_penawaran SET status = 'diterima', opsi_dipilih = ? WHERE id = ? AND status IN (?)", [indeks, id, P.HIDUP]))[0].affectedRows > 0;

/** Bandingkan penawaran yang masih berlaku dengan harga & ketersediaan PMC sekarang (QUO-08). */
exports.periksaHarga = async function periksaHarga() {
  const [rows] = await promisePool.query(
    'SELECT id, lead_id, versi, opsi, harga_berubah FROM crm_penawaran WHERE status IN (?) AND berlaku_sampai >= CURDATE()', [[...P.HIDUP, 'diterima']]);
  if (!rows.length) return;
  const trips = await PmcApi.tripJual();
  for (const r of rows) {
    const kini = P.berubah(JSON.parse(r.opsi), trips) ? 1 : 0;
    if (kini === Number(r.harga_berubah)) continue;
    await promisePool.query('UPDATE crm_penawaran SET harga_berubah = ? WHERE id = ?', [kini, r.id]);
    if (kini) await Kerja.sistem(r.lead_id, `Penawaran v${r.versi}: harga atau ketersediaan trip berubah di PMC. Buat versi baru sebelum melanjutkan.`, null);
  }
};
