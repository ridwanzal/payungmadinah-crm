'use strict';

// Tugas (langkah berikut), aktivitas/timeline, template WA (PRD 04 §4, 07 §2).
const { promisePool } = require('../config/db');

// ---------------------------------------------------------------- tugas
/** Tetapkan langkah berikut utama: tugas utama lama dibatalkan, yang baru dibuat. */
exports.setLangkah = async (leadId, ownerId, { jenis, judul, at, hanyaTanggal }, oleh) => {
  await promisePool.query(
    "UPDATE crm_task SET status = 'dibatalkan' WHERE lead_id = ? AND status = 'terbuka' AND utama = 1", [leadId]);
  const [r] = await promisePool.query(
    `INSERT INTO crm_task (lead_id, owner_id, jenis, judul, jatuh_tempo_at, hanya_tanggal, utama, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 1, ?)`,
    [leadId, ownerId, jenis, judul || null, at, hanyaTanggal ? 1 : 0, oleh]
  );
  await promisePool.query('UPDATE crm_lead SET tindak_lanjut_berikut_at = ? WHERE id = ?', [at, leadId]);
  return r.insertId;
};

exports.tutupLangkahUtama = async (leadId, status) => {
  await promisePool.query(
    "UPDATE crm_task SET status = ?, selesai_at = IF(? = 'selesai', NOW(), NULL) WHERE lead_id = ? AND status = 'terbuka' AND utama = 1",
    [status, status, leadId]);
  await promisePool.query('UPDATE crm_lead SET tindak_lanjut_berikut_at = NULL WHERE id = ?', [leadId]);
};

/**
 * Pengingat dari sistem: tidak menggantikan rencana admin. Bila lead sudah punya langkah utama, pengingat
 * menjadi tugas tambahan (utama = 0, PIPE-11); bila belum, ia menjadi langkah utamanya.
 */
exports.ingatkan = async (leadId, ownerId, langkah, oleh) => {
  if (!(await exports.langkahUtama(leadId))) return exports.setLangkah(leadId, ownerId, langkah, oleh);
  const [r] = await promisePool.query(
    `INSERT INTO crm_task (lead_id, owner_id, jenis, judul, jatuh_tempo_at, hanya_tanggal, utama, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`,
    [leadId, ownerId, langkah.jenis, langkah.judul || null, langkah.at, langkah.hanyaTanggal ? 1 : 0, oleh]);
  return r.insertId;
};

exports.tutupPengingat = (leadId, status = 'selesai') => promisePool.query(
  "UPDATE crm_task SET status = ?, selesai_at = IF(? = 'selesai', NOW(), NULL) WHERE lead_id = ? AND status = 'terbuka' AND utama = 0", [status, status, leadId]);

/** Tunda satu pengingat tanpa menyentuh langkah utama. false = bukan pengingat terbuka lead ini. */
exports.tundaPengingat = async (taskId, leadId, { at, hanyaTanggal }, oleh) => {
  const [[t]] = await promisePool.query("SELECT * FROM crm_task WHERE id = ? AND lead_id = ? AND status = 'terbuka' AND utama = 0", [taskId, leadId]);
  if (!t) return false;
  await promisePool.query("UPDATE crm_task SET status = 'dibatalkan' WHERE id = ?", [t.id]);
  await promisePool.query(
    `INSERT INTO crm_task (lead_id, owner_id, jenis, judul, jatuh_tempo_at, hanya_tanggal, utama, created_by)
     VALUES (?, ?, ?, ?, ?, ?, 0, ?)`, [leadId, t.owner_id, t.jenis, t.judul, at, hanyaTanggal ? 1 : 0, oleh]);
  return true;
};

exports.pengingat = async (leadId) => {
  const [rows] = await promisePool.query("SELECT * FROM crm_task WHERE lead_id = ? AND status = 'terbuka' AND utama = 0 ORDER BY jatuh_tempo_at", [leadId]);
  return rows;
};

exports.langkahUtama = async (leadId) => {
  const [[r]] = await promisePool.query(
    "SELECT * FROM crm_task WHERE lead_id = ? AND status = 'terbuka' AND utama = 1 ORDER BY id DESC LIMIT 1", [leadId]);
  return r || null;
};

exports.tugasById = async (id) => {
  const [[r]] = await promisePool.query('SELECT * FROM crm_task WHERE id = ?', [id]);
  return r || null;
};

/** Hari Ini: tugas terbuka milik user (atau lingkup) dikelompokkan oleh pemanggil. */
exports.tugasTerbuka = async (ownerIds, sampai) => {
  if (!ownerIds.length) return [];
  const [rows] = await promisePool.query(
    `SELECT t.id AS task_id, t.jenis, t.judul, t.jatuh_tempo_at, t.hanya_tanggal, t.owner_id,
            l.id, l.kode, l.suhu, l.pax_dewasa, l.pax_anak, l.pax_bayi, l.minat_belum_tahu, l.aktivitas_terakhir_at,
            k.nama, k.phone_e164, k.jenis_kelamin, k.opt_out_at,
            s.label AS stage_label, s.warna AS stage_warna, s.kode AS stage_kode,
            u.nama AS owner_nama,
            (SELECT GROUP_CONCAT(m.periode ORDER BY m.periode) FROM crm_lead_minat_bulan m WHERE m.lead_id = l.id) AS minat,
            (SELECT a.isi FROM crm_activity a WHERE a.lead_id = l.id AND a.jenis <> 'sistem' ORDER BY a.terjadi_at DESC, a.id DESC LIMIT 1) AS cuplikan
       FROM crm_task t
       JOIN crm_lead l ON l.id = t.lead_id AND l.deleted_at IS NULL
       JOIN crm_kontak k ON k.id = l.kontak_id
       JOIN crm_stage s ON s.id = l.stage_id
       LEFT JOIN crm_user u ON u.id = t.owner_id
      WHERE t.status = 'terbuka' AND t.owner_id IN (?) AND t.jatuh_tempo_at <= ?
      ORDER BY t.jatuh_tempo_at ASC, FIELD(l.suhu, 'panas', 'hangat', 'dingin') ASC`,
    [ownerIds, sampai]
  );
  return rows;
};

/** Lead Baru yang belum dibalas (respon_pertama_at kosong). */
exports.perluDibalas = async (ownerIds) => {
  if (!ownerIds.length) return [];
  const [rows] = await promisePool.query(
    `SELECT l.id, l.kode, l.suhu, l.kontak_pertama_at, l.created_at, l.pax_dewasa, l.pax_anak, l.pax_bayi, l.owner_id,
            k.nama, k.phone_e164, k.jenis_kelamin, k.opt_out_at, s.label AS stage_label, s.warna AS stage_warna, u.nama AS owner_nama,
            (SELECT GROUP_CONCAT(m.periode ORDER BY m.periode) FROM crm_lead_minat_bulan m WHERE m.lead_id = l.id) AS minat
       FROM crm_lead l JOIN crm_kontak k ON k.id = l.kontak_id JOIN crm_stage s ON s.id = l.stage_id
       LEFT JOIN crm_user u ON u.id = l.owner_id
      WHERE l.deleted_at IS NULL AND s.kode = 'baru' AND l.respon_pertama_at IS NULL AND l.owner_id IN (?)
      ORDER BY l.kontak_pertama_at ASC LIMIT 100`,
    [ownerIds]
  );
  return rows;
};

exports.tanpaLangkah = async (ownerIds) => {
  if (!ownerIds.length) return [];
  const [rows] = await promisePool.query(
    `SELECT l.id, l.kode, l.suhu, l.aktivitas_terakhir_at, l.owner_id, k.nama, k.phone_e164, s.label AS stage_label, s.warna AS stage_warna, u.nama AS owner_nama
       FROM crm_lead l JOIN crm_kontak k ON k.id = l.kontak_id JOIN crm_stage s ON s.id = l.stage_id
       LEFT JOIN crm_user u ON u.id = l.owner_id
      WHERE l.deleted_at IS NULL AND s.sifat = 'buka' AND l.owner_id IN (?) AND s.kode <> 'baru'
        AND NOT EXISTS (SELECT 1 FROM crm_task t WHERE t.lead_id = l.id AND t.status = 'terbuka' AND t.utama = 1)
      ORDER BY l.aktivitas_terakhir_at ASC LIMIT 100`,
    [ownerIds]
  );
  return rows;
};

/** Reaktivasi: lead Ditunda yang tanggal tundanya ≤ 30 hari lagi. */
exports.ditundaJatuh = async (ownerIds) => {
  if (!ownerIds.length) return [];
  const [rows] = await promisePool.query(
    `SELECT l.id, l.kode, l.ditunda_sampai, k.nama, k.phone_e164, u.nama AS owner_nama
       FROM crm_lead l JOIN crm_kontak k ON k.id = l.kontak_id JOIN crm_stage s ON s.id = l.stage_id
       LEFT JOIN crm_user u ON u.id = l.owner_id
      WHERE l.deleted_at IS NULL AND s.sifat = 'tunda' AND l.owner_id IN (?) AND l.ditunda_sampai <= CURDATE() + INTERVAL 30 DAY
      ORDER BY l.ditunda_sampai ASC LIMIT 50`,
    [ownerIds]
  );
  return rows;
};

// ---------------------------------------------------------------- aktivitas
exports.catat = async (leadId, a, oleh) => {
  const [r] = await promisePool.query(
    `INSERT INTO crm_activity (lead_id, jenis, arah, hasil, isi, terjadi_at, sumber, created_by)
     VALUES (?, ?, ?, ?, ?, COALESCE(?, NOW()), ?, ?)`,
    [leadId, a.jenis, a.arah || '-', a.hasil || null, a.isi || null, a.terjadi_at || null, a.sumber || 'manual', oleh]
  );
  return r.insertId;
};
exports.sistem = (leadId, isi, oleh) => exports.catat(leadId, { jenis: 'sistem', isi, sumber: 'sistem' }, oleh);

exports.timeline = async (leadId) => {
  const [rows] = await promisePool.query(
    `SELECT a.*, u.nama AS oleh_nama FROM crm_activity a LEFT JOIN crm_user u ON u.id = a.created_by
      WHERE a.lead_id = ? ORDER BY a.terjadi_at DESC, a.id DESC LIMIT 300`,
    [leadId]
  );
  return rows;
};

// ---------------------------------------------------------------- template
exports.templates = async (semua) => {
  const [rows] = await promisePool.query(`SELECT * FROM crm_template ${semua ? '' : 'WHERE aktif = 1'} ORDER BY urutan, id`);
  return rows;
};
exports.templateById = async (id) => {
  const [[r]] = await promisePool.query('SELECT * FROM crm_template WHERE id = ?', [id]);
  return r || null;
};
exports.pakaiTemplate = (id) => promisePool.query('UPDATE crm_template SET dipakai = dipakai + 1 WHERE id = ?', [id]);
exports.simpanTemplate = async (t) => {
  if (t.id) {
    await promisePool.query('UPDATE crm_template SET nama = ?, tujuan = ?, isi = ?, urutan = ?, aktif = ? WHERE id = ?',
      [t.nama, t.tujuan || null, t.isi, t.urutan || 0, t.aktif ? 1 : 0, t.id]);
    return t.id;
  }
  const [r] = await promisePool.query('INSERT INTO crm_template (kode, nama, tujuan, isi, urutan, aktif) VALUES (?, ?, ?, ?, ?, ?)',
    [t.kode, t.nama, t.tujuan || null, t.isi, t.urutan || 0, t.aktif ? 1 : 0]);
  return r.insertId;
};

// ---------------------------------------------------------------- log tahap & sengketa
exports.catatTahap = (leadId, dari, ke, oleh) =>
  promisePool.query('INSERT INTO crm_lead_stage_log (lead_id, dari_stage_id, ke_stage_id, oleh) VALUES (?, ?, ?, ?)', [leadId, dari || null, ke, oleh || null]);

exports.bukaSengketa = async (leadId, pemohonId, alasan, jenis = 'minta_alih') => {
  const [[ada]] = await promisePool.query("SELECT id FROM crm_sengketa WHERE lead_id = ? AND pemohon_id = ? AND status = 'terbuka'", [leadId, pemohonId]);
  if (ada) return ada.id;
  const [r] = await promisePool.query('INSERT INTO crm_sengketa (lead_id, jenis, pemohon_id, alasan) VALUES (?, ?, ?, ?)', [leadId, jenis, pemohonId, alasan || null]);
  return r.insertId;
};
exports.sengketaTerbuka = async (ownerIds) => {
  const [rows] = await promisePool.query(
    `SELECT g.*, l.kode, l.owner_id, l.branch_id, k.nama, p.nama AS pemohon_nama, o.nama AS owner_nama, l.aktivitas_terakhir_at
       FROM crm_sengketa g JOIN crm_lead l ON l.id = g.lead_id JOIN crm_kontak k ON k.id = l.kontak_id
       LEFT JOIN crm_user p ON p.id = g.pemohon_id LEFT JOIN crm_user o ON o.id = l.owner_id
      WHERE g.status = 'terbuka' AND l.deleted_at IS NULL ${ownerIds ? 'AND (l.owner_id IN (?) OR g.pemohon_id IN (?))' : ''}
      ORDER BY g.created_at ASC LIMIT 100`,
    ownerIds ? [ownerIds, ownerIds] : []
  );
  return rows;
};
exports.sengketaById = async (id) => {
  const [[r]] = await promisePool.query('SELECT * FROM crm_sengketa WHERE id = ?', [id]);
  return r || null;
};
exports.putusSengketa = (id, keputusan, oleh, catatan) =>
  promisePool.query("UPDATE crm_sengketa SET status = 'diputus', keputusan = ?, diputus_oleh = ?, diputus_at = NOW(), catatan = ? WHERE id = ? AND status = 'terbuka'", [keputusan, oleh, catatan || null, id]);

/** Angka lonceng topbar: tugas terlambat + lead Baru belum dibalas milik user. */
exports.lonceng = async (userId) => {
  const [[r]] = await promisePool.query(
    `SELECT (SELECT COUNT(*) FROM crm_task t JOIN crm_lead l ON l.id = t.lead_id
              WHERE t.owner_id = ? AND t.status = 'terbuka' AND t.jatuh_tempo_at < NOW() AND l.deleted_at IS NULL) AS terlambat,
            (SELECT COUNT(*) FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
              WHERE l.owner_id = ? AND s.kode = 'baru' AND l.respon_pertama_at IS NULL AND l.deleted_at IS NULL) AS balas`,
    [userId, userId]);
  return { terlambat: Number(r.terlambat) || 0, balas: Number(r.balas) || 0, total: (Number(r.terlambat) || 0) + (Number(r.balas) || 0) };
};
