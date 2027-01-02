'use strict';

// Agregat laporan (PRD 08). Matriks minat memakai angka NASIONAL (lingkup tidak membatasi agregat).
const { promisePool } = require('../config/db');
const simpanan = require('../utils/simpanan');
const { klausaTim } = require('../config/logincontoh');
const { sewilayah } = require('../config/lingkup');

function filterDasar(f) {
  const where = ['l.deleted_at IS NULL'];
  const params = [];
  if (f.dari) { where.push('l.kontak_pertama_at >= ?'); params.push(f.dari + ' 00:00:00'); }
  if (f.owner) { where.push('l.owner_id = ?'); params.push(Number(f.owner)); }
  if (f.branch) { where.push('l.branch_id = ?'); params.push(Number(f.branch)); }
  if (f.kota_start) { where.push('l.kota_start = ?'); params.push(f.kota_start); }
  if (f.program) { where.push('l.program = ?'); params.push(f.program); }
  if (f.sumber) { where.push('l.sumber = ?'); params.push(f.sumber); }
  if (f.kanal) { where.push('l.kanal = ?'); params.push(f.kanal); }
  if (f.suhu) { where.push('l.suhu = ?'); params.push(f.suhu); }
  return { where: where.join(' AND '), params };
}

async function muatMinat(kunci) {
  const [periodeList, f] = JSON.parse(kunci);
  const { where, params } = filterDasar(f);
  const kueriMatriks = promisePool.query(
    `SELECT m.periode,
            SUM(s.sifat = 'buka') AS \`lead\`,
            SUM(IF(s.sifat = 'buka', l.pax_dewasa + l.pax_anak + l.pax_bayi, 0)) AS pax,
            SUM(s.sifat = 'buka' AND l.suhu = 'panas') AS panas,
            SUM(IF(s.sifat = 'buka' AND l.suhu = 'panas', l.pax_dewasa + l.pax_anak + l.pax_bayi, 0)) AS pax_panas,
            SUM(s.sifat = 'buka' AND s.kode IN ('penawaran','pertimbangan')) AS penawaran,
            SUM(s.kode = 'siap_daftar') AS siap_daftar,
            SUM(IF(s.kode = 'siap_daftar', l.pax_dewasa + l.pax_anak + l.pax_bayi, 0)) AS pax_siap,
            SUM(s.sifat = 'menang') AS terdaftar,
            SUM(s.sifat = 'menang' AND l.pmc_status = 'acc') AS acc,
            SUM(s.sifat = 'tunda') AS ditunda
       FROM crm_lead_minat_bulan m
       JOIN crm_lead l ON l.id = m.lead_id
       JOIN crm_stage s ON s.id = l.stage_id
      WHERE ${where} AND m.periode IN (?)
      GROUP BY m.periode`,
    [...params, periodeList]
  );
  const kueriBelumTahu = promisePool.query(
    `SELECT COUNT(*) AS \`lead\`, COALESCE(SUM(l.pax_dewasa + l.pax_anak + l.pax_bayi), 0) AS pax
       FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
      WHERE ${where} AND s.sifat = 'buka' AND l.minat_belum_tahu = 1`, params);
  const [[rows], [[bt]]] = await Promise.all([kueriMatriks, kueriBelumTahu]);
  return { rows, belumTahu: bt };
}
const minatBersama = simpanan(muatMinat, 0);
/** Matriks Analisa Minat Bulan per periode (YYYY-MM). Angkanya nasional, jadi pembaca bersamaan berbagi satu kueri. */
exports.minatBulan = (periodeList, f) => minatBersama(JSON.stringify([periodeList, f]));

/** Metrik aktivitas per pemilik dalam rentang tanggal. */
exports.kinerja = async (dari, sampai, ownerFilter) => {
  const wOwner = ownerFilter ? ' AND u.id IN (?)' : '';
  const pOwner = ownerFilter ? [ownerFilter] : [];
  const [rows] = await promisePool.query(
    `SELECT u.id, u.nama, u.branch_kota, u.peran, u.level_nama, u.level_order, (SELECT a.nama FROM crm_user a WHERE a.id = u.supervisor_id) AS atasan,
       (SELECT COUNT(*) FROM crm_lead l WHERE l.owner_id = u.id AND l.deleted_at IS NULL AND l.kontak_pertama_at BETWEEN ? AND ?) AS lead_baru,
       (SELECT COUNT(*) FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id WHERE l.owner_id = u.id AND l.deleted_at IS NULL AND s.sifat = 'buka') AS terbuka,
       (SELECT COUNT(*) FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id WHERE l.owner_id = u.id AND l.deleted_at IS NULL AND s.sifat = 'buka'
           AND NOT EXISTS (SELECT 1 FROM crm_task t WHERE t.lead_id = l.id AND t.status = 'terbuka' AND t.utama = 1)) AS tanpa_langkah,
       (SELECT COUNT(*) FROM crm_task t JOIN crm_lead l ON l.id = t.lead_id WHERE t.owner_id = u.id AND t.status = 'terbuka' AND t.utama = 1 AND t.jatuh_tempo_at < NOW() AND l.deleted_at IS NULL) AS terlambat,
       (SELECT COUNT(*) FROM crm_task t JOIN crm_lead l ON l.id = t.lead_id WHERE t.owner_id = u.id AND t.status = 'terbuka' AND t.utama = 1 AND t.jatuh_tempo_at < NOW() - INTERVAL 2 DAY AND l.deleted_at IS NULL) AS terlambat2,
       (SELECT COUNT(*) FROM crm_task t WHERE t.owner_id = u.id AND (t.status = 'selesai' OR (t.status = 'dibatalkan' AND DATE(t.updated_at) > DATE(t.jatuh_tempo_at))) AND t.jatuh_tempo_at BETWEEN ? AND ?) AS tugas_selesai,
       (SELECT COUNT(*) FROM crm_task t WHERE t.owner_id = u.id AND t.status = 'selesai' AND t.jatuh_tempo_at BETWEEN ? AND ? AND t.selesai_at <= t.jatuh_tempo_at + INTERVAL IF(t.hanya_tanggal, 0, 60) MINUTE) AS tugas_tepat,
       (SELECT COUNT(*) FROM crm_activity a WHERE a.created_by = u.id AND a.jenis NOT IN ('sistem') AND a.terjadi_at BETWEEN ? AND ?) AS aktivitas,
       (SELECT COUNT(*) FROM crm_lead l WHERE l.owner_id = u.id AND l.deleted_at IS NULL AND l.menang_at BETWEEN ? AND ?) AS terdaftar,
       (SELECT COUNT(*) FROM crm_lead l WHERE l.owner_id = u.id AND l.deleted_at IS NULL AND l.pmc_status = 'acc' AND l.menang_at BETWEEN ? AND ?) AS acc,
       (SELECT COUNT(*) FROM crm_lead l WHERE l.owner_id = u.id AND l.deleted_at IS NULL AND l.gagal_at BETWEEN ? AND ?) AS gagal
     FROM crm_user u
     WHERE u.aktif = 1 AND u.peran IN ('staff','spv','manager','cso') ${wOwner}
     ORDER BY u.nama`,
    [dari, sampai, dari, sampai, dari, sampai, dari, sampai, dari, sampai, dari, sampai, dari, sampai, ...pOwner]
  );
  return rows;
};

/** Selisih respon pertama (menit) per pemilik untuk median. */
exports.respon = async (dari, sampai, ownerFilter) => {
  const [rows] = await promisePool.query(
    `SELECT owner_id, TIMESTAMPDIFF(MINUTE, kontak_pertama_at, respon_pertama_at) AS menit
       FROM crm_lead WHERE deleted_at IS NULL AND respon_pertama_at >= kontak_pertama_at AND kontak_pertama_at BETWEEN ? AND ?${ownerFilter ? ' AND owner_id IN (?)' : ''}`,
    [dari, sampai, ...(ownerFilter ? [ownerFilter] : [])]
  );
  return rows;
};

/**
 * Funnel kohort: lead yang kontak pertamanya dalam rentang. `n` = lead per tahap saat ini; `puncak` = lead per
 * tahap aktif terjauh yang pernah dicapai (riwayat tahap), jadi lead gagal/ditunda tetap terhitung.
 */
exports.funnel = async (dari, sampai, ownerFilter) => {
  const wOwner = ownerFilter ? ' AND l.owner_id IN (?)' : '';
  const [[rows], [[acc]], [puncak]] = await Promise.all([promisePool.query(
    `SELECT s.kode, s.label, s.sifat, s.urutan, COUNT(l.id) AS n
       FROM crm_stage s
       LEFT JOIN crm_lead l ON l.stage_id = s.id AND l.deleted_at IS NULL AND l.kontak_pertama_at BETWEEN ? AND ? ${wOwner}
      GROUP BY s.id ORDER BY s.urutan`,
    [dari, sampai, ...(ownerFilter ? [ownerFilter] : [])]
  ), promisePool.query(
    `SELECT COUNT(*) n FROM crm_lead l WHERE l.deleted_at IS NULL AND l.pmc_status = 'acc' AND l.kontak_pertama_at BETWEEN ? AND ? ${wOwner}`,
    [dari, sampai, ...(ownerFilter ? [ownerFilter] : [])]
  ), promisePool.query(
    `SELECT x.urutan, COUNT(*) AS n FROM (
       SELECT l.id, GREATEST(IF(s.sifat IN ('buka','menang'), s.urutan, 0), COALESCE(MAX(r.urutan), 0)) AS urutan
         FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
         LEFT JOIN crm_lead_stage_log g ON g.lead_id = l.id
         LEFT JOIN crm_stage r ON r.id IN (g.dari_stage_id, g.ke_stage_id) AND r.sifat = 'buka'
        WHERE l.deleted_at IS NULL AND l.kontak_pertama_at BETWEEN ? AND ? ${wOwner}
        GROUP BY l.id, s.sifat, s.urutan) x GROUP BY x.urutan`,
    [dari, sampai, ...(ownerFilter ? [ownerFilter] : [])]
  )]);
  return { rows, acc: acc.n, puncak };
};

exports.alasanGagal = async (dari, sampai, ownerFilter) => {
  const wOwner = ownerFilter ? ' AND l.owner_id IN (?)' : '';
  const [rows] = await promisePool.query(
    `SELECT a.label, COUNT(*) n FROM crm_lead l JOIN crm_alasan_gagal a ON a.id = l.alasan_gagal_id
      WHERE l.deleted_at IS NULL AND l.gagal_at BETWEEN ? AND ? ${wOwner} GROUP BY a.id ORDER BY n DESC`,
    [dari, sampai, ...(ownerFilter ? [ownerFilter] : [])]
  );
  return rows;
};

exports.sumberKanal = async (dari, sampai, ownerFilter) => {
  const wOwner = ownerFilter ? ' AND l.owner_id IN (?)' : '';
  const [rows] = await promisePool.query(
    `SELECT l.sumber, l.kanal, COUNT(*) AS \`lead\`, SUM(s.sifat = 'menang') AS terdaftar, SUM(l.pmc_status = 'acc') AS acc
       FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
      WHERE l.deleted_at IS NULL AND l.kontak_pertama_at BETWEEN ? AND ? ${wOwner}
      GROUP BY l.sumber, l.kanal ORDER BY \`lead\` DESC`,
    [dari, sampai, ...(ownerFilter ? [ownerFilter] : [])]
  );
  return rows;
};

// Pilihan saringan cabang; berubah hanya saat sinkron pengguna, cukup 60 detik.
exports.cabang = simpanan(async () =>
  (await promisePool.query('SELECT DISTINCT branch_id AS id, branch_kota AS kota FROM crm_user WHERE branch_id IS NOT NULL ORDER BY branch_kota'))[0], 60000);

/** Cabang tiap pengguna, termasuk yang sudah nonaktif: Map(id → { id, kota }). */
exports.cabangPengguna = async () => {
  const [rows] = await promisePool.query('SELECT id, branch_id, branch_kota FROM crm_user');
  return new Map(rows.map((r) => [r.id, { id: r.branch_id, kota: r.branch_kota }]));
};

/** Anggota tim Sales aktif dalam lingkup pemimpin (SPV & pemantau wilayah: cabangnya). */
exports.anggotaTim = async (user) => {
  const spv = sewilayah(user);
  const [rows] = await promisePool.query(
    `SELECT id, nama FROM crm_user WHERE aktif = 1 AND peran IN ('staff','spv','manager','cso') ${spv ? 'AND (branch_id = ? OR id = ?)' : ''} AND ${klausaTim(user)} ORDER BY nama`,
    spv ? [user.branch_id || 0, user.id] : []);
  return rows;
};
/** Tak pernah kosong: pemantau di cabang tanpa tim Sales mendapat [0], bukan `IN ()` yang galat. */
exports.idTim = async (user) => {
  const ids = (await exports.anggotaTim(user)).map((r) => r.id);
  return ids.length ? ids : [0];
};
