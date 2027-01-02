'use strict';

// Draf laporan harian (PRD 08 §6, G6) dan indikator sasaran (PRD 00 §3, G1–G5).
const { promisePool } = require('../config/db');

/**
 * Draf isian sales_daily_report untuk satu admin pada satu tanggal (YYYY-MM-DD).
 * Pemetaan mengikuti RPT-32 (usulan, divalidasi CSO). Kolom manual tidak dihitung.
 */
exports.harian = async (ownerId, tgl) => {
  const a = tgl + ' 00:00:00';
  const b = tgl + ' 23:59:59';
  const q = async (sql, params) => { const [[r]] = await promisePool.query(sql, params); return Number(Object.values(r)[0]) || 0; };

  const [leadBaru, masukLama, followUp, chatLama, konsultasi, prospek, visitor, terdaftar, [asal], [plus]] = await Promise.all([
    q('SELECT COUNT(*) FROM crm_lead WHERE owner_id = ? AND deleted_at IS NULL AND kontak_pertama_at BETWEEN ? AND ?', [ownerId, a, b]),
    q(
    `SELECT COUNT(DISTINCT l.id) FROM crm_lead l JOIN crm_activity x ON x.lead_id = l.id
        WHERE l.owner_id = ? AND l.deleted_at IS NULL AND l.kontak_pertama_at < ? AND x.arah = 'masuk' AND x.terjadi_at BETWEEN ? AND ?`,
    [ownerId, a, a, b]),
    q(
    `SELECT COUNT(DISTINCT l.id) FROM crm_lead l JOIN crm_activity x ON x.lead_id = l.id
        WHERE l.owner_id = ? AND l.deleted_at IS NULL AND l.kontak_pertama_at < ? AND x.arah = 'keluar' AND x.terjadi_at BETWEEN ? AND ?`,
    [ownerId, a, a, b]),
    q(
    `SELECT COUNT(DISTINCT l.id) FROM crm_lead l JOIN crm_activity x ON x.lead_id = l.id
        WHERE l.owner_id = ? AND l.deleted_at IS NULL AND l.kontak_pertama_at < ? - INTERVAL 30 DAY AND x.jenis <> 'sistem' AND x.terjadi_at BETWEEN ? AND ?`,
    [ownerId, a, a, b]),
    q(
    `SELECT COUNT(DISTINCT g.lead_id) FROM crm_lead_stage_log g JOIN crm_lead l ON l.id = g.lead_id JOIN crm_stage s ON s.id = g.ke_stage_id
        WHERE l.owner_id = ? AND l.deleted_at IS NULL AND s.kode = 'konsultasi' AND g.created_at BETWEEN ? AND ?`,
    [ownerId, a, b]),
    q(
    `SELECT COUNT(*) FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
        WHERE l.owner_id = ? AND l.deleted_at IS NULL AND s.kode IN ('penawaran','pertimbangan','siap_daftar')`, [ownerId]),
    q(
    `SELECT COUNT(DISTINCT l.id) FROM crm_lead l LEFT JOIN crm_activity x ON x.lead_id = l.id AND x.jenis = 'kunjungan' AND x.terjadi_at BETWEEN ? AND ?
        WHERE l.owner_id = ? AND l.deleted_at IS NULL AND ((l.kanal = 'visitor' AND l.kontak_pertama_at BETWEEN ? AND ?) OR x.id IS NOT NULL)`,
    [a, b, ownerId, a, b]),
    q('SELECT COUNT(*) FROM crm_lead WHERE owner_id = ? AND deleted_at IS NULL AND menang_at BETWEEN ? AND ?', [ownerId, a, b]),
    promisePool.query(
    `SELECT sumber, kanal, COUNT(*) n FROM crm_lead WHERE owner_id = ? AND deleted_at IS NULL AND kontak_pertama_at BETWEEN ? AND ?
        GROUP BY sumber, kanal ORDER BY n DESC`, [ownerId, a, b]),
    promisePool.query(
    `SELECT SUM(catatan LIKE '%Dubai%') AS dubai, SUM(catatan LIKE '%Turki%') AS turki, SUM(catatan LIKE '%Thaif%') AS thaif
         FROM crm_lead WHERE owner_id = ? AND deleted_at IS NULL AND kontak_pertama_at BETWEEN ? AND ?`, [ownerId, a, b]),
  ]);
  return {
    chat_masuk: leadBaru + masukLama,
    lead_baru: leadBaru,
    chat_follow_up: followUp,
    chat_lama: chatLama,
    konsultasi,
    jamaah_prospek: prospek,
    visitor_kantor: visitor,
    terdaftar,
    asal,
    plus: { dubai: Number(plus[0].dubai) || 0, turki: Number(plus[0].turki) || 0, thaif: Number(plus[0].thaif) || 0 },
  };
};

/** Indikator sasaran untuk sekumpulan pemilik (null = semua) pada rentang tanggal. */
exports.sasaran = async (ownerIds, dari, sampai) => {
  const w = ownerIds ? ' AND l.owner_id IN (?)' : '';
  const p = ownerIds ? [ownerIds] : [];
  const wt = ownerIds ? ' AND t.owner_id IN (?)' : '';
  // Tugas yang ditunda/dibatalkan SETELAH lewat jatuh tempo tetap dihitung terlambat (G2b); yang dijadwal
  // ulang sebelum lewat tidak dihitung. updated_at = waktu pembatalan, karena tugas batal tak diubah lagi.
  const [[[buka]], [[tugas]], [respon]] = await Promise.all([promisePool.query(
    `SELECT COUNT(*) AS total,
            SUM(NOT EXISTS (SELECT 1 FROM crm_task t WHERE t.lead_id = l.id AND t.status = 'terbuka' AND t.utama = 1)) AS tanpa
       FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
      WHERE l.deleted_at IS NULL AND s.sifat = 'buka' AND s.kode <> 'baru' ${w}`, p),
  promisePool.query(
    `SELECT COUNT(*) AS jatuh,
            SUM(t.status = 'selesai' AND DATE(t.selesai_at) <= DATE(t.jatuh_tempo_at)) AS tepat
       FROM crm_task t WHERE t.jatuh_tempo_at BETWEEN ? AND LEAST(?, NOW()) AND (t.status <> 'dibatalkan' OR DATE(t.updated_at) > DATE(t.jatuh_tempo_at)) ${wt}`,
    [dari + ' 00:00:00', sampai + ' 23:59:59', ...p]),
  promisePool.query(
    `SELECT IF(l.respon_pertama_at >= l.kontak_pertama_at, TIMESTAMPDIFF(MINUTE, l.kontak_pertama_at, l.respon_pertama_at), NULL) AS menit,
            DATE(l.respon_pertama_at) = DATE(l.kontak_pertama_at) AS hari_sama
       FROM crm_lead l WHERE l.deleted_at IS NULL AND l.kontak_pertama_at BETWEEN ? AND ? ${w}`,
    [dari + ' 00:00:00', sampai + ' 23:59:59', ...p])]);
  return {
    buka: Number(buka.total) || 0,
    tanpa: Number(buka.tanpa) || 0,
    tugasJatuh: Number(tugas.jatuh) || 0,
    tugasTepat: Number(tugas.tepat) || 0,
    leadBaru: respon.length,
    dibalas: respon.filter((r) => r.menit !== null).map((r) => Number(r.menit)),
    hariSama: respon.filter((r) => Number(r.hari_sama) === 1).length,
  };
};
