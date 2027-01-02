'use strict';

// Semua SQL lead, kontak, minat, anggota, pembantu, log pemilik (PRD 10 §3.2).
const { promisePool } = require('../config/db');
const Lingkup = require('../config/lingkup');
const simpanan = require('../utils/simpanan');

const KOLOM_DAFTAR = `
  l.id, l.kode, l.tipe, l.owner_id, l.branch_id, l.stage_id, l.suhu, l.program, l.sumber, l.kanal, l.kampanye,
  l.pax_dewasa, l.pax_anak, l.pax_bayi, l.kota_start, l.minat_belum_tahu,
  l.kontak_pertama_at, l.respon_pertama_at, l.aktivitas_terakhir_at, l.tindak_lanjut_berikut_at, l.ditunda_sampai,
  l.pmc_status, l.created_at,
  k.nama, k.phone_e164, k.ig_handle, k.kota, k.opt_out_at, k.jenis_kelamin,
  s.kode AS stage_kode, s.label AS stage_label, s.sifat, s.warna AS stage_warna,
  u.nama AS owner_nama, u.aktif AS owner_aktif, u.branch_kota,
  (SELECT GROUP_CONCAT(m.periode ORDER BY m.periode) FROM crm_lead_minat_bulan m WHERE m.lead_id = l.id) AS minat`;

const GABUNG_DAFTAR = `
  JOIN crm_kontak k ON k.id = l.kontak_id
  JOIN crm_stage s ON s.id = l.stage_id
  LEFT JOIN crm_user u ON u.id = l.owner_id`;

// ---------------------------------------------------------------- master
// Tahap, alasan, dan aturan dibaca hampir setiap halaman tetapi jarang berubah: disimpan 60 detik.
const salin = (rows) => rows.map((r) => ({ ...r }));
const semuaTahap = simpanan(async () => (await promisePool.query('SELECT * FROM crm_stage ORDER BY urutan'))[0], 60000);
const semuaAlasan = simpanan(async () => (await promisePool.query('SELECT * FROM crm_alasan_gagal ORDER BY urutan'))[0], 60000);
const semuaSetting = simpanan(async () => new Map((await promisePool.query('SELECT kunci, nilai FROM crm_setting'))[0].map((r) => [r.kunci, r.nilai])), 60000);
const satu = (rows, uji) => { const r = rows.find(uji); return r ? { ...r } : null; };

exports.stages = async () => salin((await semuaTahap()).filter((s) => s.aktif));
exports.stageByKode = async (kode) => satu(await semuaTahap(), (s) => s.kode === kode);
exports.stageById = async (id) => satu(await semuaTahap(), (s) => s.id === Number(id));
exports.alasanGagal = async () => salin((await semuaAlasan()).filter((a) => a.aktif));
exports.alasanById = async (id) => satu(await semuaAlasan(), (a) => a.id === Number(id));
exports.setting = async (kunci, bawaan) => {
  const v = (await semuaSetting()).get(kunci);
  return v !== undefined && v !== null ? v : bawaan;
};
exports.simpanSetting = async (kunci, nilai) => {
  await promisePool.query('INSERT INTO crm_setting (kunci, nilai) VALUES (?, ?) ON DUPLICATE KEY UPDATE nilai = VALUES(nilai)', [kunci, String(nilai)]);
  semuaSetting.lupa();
};
exports.kampanyeAktif = async () => {
  const [rows] = await promisePool.query('SELECT * FROM crm_kampanye WHERE aktif = 1 ORDER BY kode');
  return rows;
};
exports.kampanyeByKode = async (kode) => {
  const [[r]] = await promisePool.query('SELECT * FROM crm_kampanye WHERE kode = ? AND aktif = 1', [kode]);
  return r || null;
};
exports.penggunaSales = async (user) => {
  const [rows] = await promisePool.query(
    `SELECT id, nama, peran, branch_id, branch_kota FROM crm_user WHERE aktif = 1 AND peran IN ('staff','spv','manager','cso') AND ${require('../config/logincontoh').klausaTim(user)} ORDER BY nama`
  );
  return rows;
};
exports.userById = async (id) => {
  const [[r]] = await promisePool.query('SELECT * FROM crm_user WHERE id = ?', [id]);
  return r || null;
};

// ---------------------------------------------------------------- kontak & duplikat
exports.kontakByPhone = async (phone) => {
  if (!phone) return null;
  const [[r]] = await promisePool.query('SELECT * FROM crm_kontak WHERE phone_e164 = ? LIMIT 1', [phone]);
  return r || null;
};
exports.kontakByIg = async (ig) => {
  if (!ig) return null;
  const [[r]] = await promisePool.query('SELECT * FROM crm_kontak WHERE ig_handle = ? AND phone_e164 IS NULL LIMIT 1', [ig]);
  return r || null;
};

/** Lead terbuka atau Ditunda milik satu kontak (yang terbuka didahulukan), plus info pemilik untuk keputusan duplikat. */
exports.leadTerbukaByKontak = async (kontakId) => {
  const [[r]] = await promisePool.query(
    `SELECT l.id, l.kode, l.owner_id, l.branch_id, l.aktivitas_terakhir_at, l.ditunda_sampai, s.sifat, u.nama AS owner_nama, u.aktif AS owner_aktif
       FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id LEFT JOIN crm_user u ON u.id = l.owner_id
      WHERE l.kontak_id = ? AND l.deleted_at IS NULL AND s.sifat IN ('buka','tunda')
      ORDER BY s.sifat = 'buka' DESC, l.id DESC LIMIT 1`,
    [kontakId]
  );
  return r || null;
};
exports.adaLeadLama = async (kontakId) => {
  const [[r]] = await promisePool.query(
    `SELECT COUNT(*) n FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
      WHERE l.kontak_id = ? AND l.deleted_at IS NULL AND s.sifat = 'menang'`, [kontakId]);
  return r.n > 0;
};

// ---------------------------------------------------------------- buat
/**
 * buat({ kontak, lead, minat[], anggota[], aktivitasAwal }, userId) dalam satu transaksi.
 * Mengembalikan { id, kode }.
 */
exports.buat = async (data, user) => {
  const conn = await promisePool.getConnection();
  try {
    await conn.beginTransaction();
    const k = data.kontak;
    let kontakId = k.id || null;
    if (!kontakId) {
      const [r] = await conn.query(
        `INSERT INTO crm_kontak (phone_e164, ig_handle, tiktok_handle, email, nama, kota, jenis_kelamin)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [k.phone_e164 || null, k.ig_handle || null, k.tiktok_handle || null, k.email || null, k.nama || null, k.kota || null, k.jenis_kelamin || null]
      );
      kontakId = r.insertId;
    } else {
      await conn.query(
        `UPDATE crm_kontak SET nama = COALESCE(?, nama), kota = COALESCE(?, kota), ig_handle = COALESCE(?, ig_handle),
                jenis_kelamin = COALESCE(?, jenis_kelamin) WHERE id = ?`,
        [k.nama || null, k.kota || null, k.ig_handle || null, k.jenis_kelamin || null, kontakId]
      );
    }
    const L = data.lead;
    const [[stage]] = await conn.query("SELECT id FROM crm_stage WHERE kode = 'baru'");
    const [ins] = await conn.query(
      `INSERT INTO crm_lead (kontak_id, tipe, owner_id, branch_id, created_by, stage_id, suhu, program, tipe_kamar,
         pax_dewasa, pax_anak, pax_bayi, kota_start, budget_min, budget_max, minat_belum_tahu, fleksibel,
         sumber, kanal, kampanye, organisasi, kontak_pertama_at, aktivitas_terakhir_at, catatan)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, NOW(), ?)`,
      [kontakId, L.tipe || 'individu', user.id, user.branch_id || null, user.id, stage.id, L.suhu || null,
        L.program || null, L.tipe_kamar || null, L.pax_dewasa || 1, L.pax_anak || 0, L.pax_bayi || 0,
        L.kota_start || null, L.budget_min || null, L.budget_max || null, L.minat_belum_tahu ? 1 : 0, L.fleksibel ? 1 : 0,
        L.sumber, L.kanal, L.kampanye || null, L.organisasi || null, L.kontak_pertama_at, L.catatan || null]
    );
    const id = ins.insertId;
    const d = new Date();
    const kode = `LD-${String(d.getFullYear()).slice(2)}${String(d.getMonth() + 1).padStart(2, '0')}-${String(id).padStart(5, '0')}`;
    await conn.query('UPDATE crm_lead SET kode = ? WHERE id = ?', [kode, id]);
    for (const p of data.minat || []) {
      await conn.query('INSERT IGNORE INTO crm_lead_minat_bulan (lead_id, periode) VALUES (?, ?)', [id, p]);
    }
    for (const a of data.anggota || []) {
      await conn.query('INSERT INTO crm_lead_anggota (lead_id, nama, hubungan, phone_e164) VALUES (?, ?, ?, ?)', [id, a.nama, a.hubungan || null, a.phone_e164 || null]);
    }
    await conn.query('INSERT INTO crm_lead_stage_log (lead_id, dari_stage_id, ke_stage_id, oleh) VALUES (?, NULL, ?, ?)', [id, stage.id, user.id]);
    await conn.query(
      "INSERT INTO crm_lead_owner_log (lead_id, dari_user_id, ke_user_id, sumber, alasan, oleh) VALUES (?, NULL, ?, 'manual', 'Pencatat pertama', ?)",
      [id, user.id, user.id]
    );
    if (data.aktivitasAwal) {
      const a = data.aktivitasAwal;
      await conn.query(
        `INSERT INTO crm_activity (lead_id, jenis, arah, hasil, isi, terjadi_at, sumber, created_by) VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
        [id, a.jenis, a.arah || 'masuk', a.hasil || null, a.isi || null, a.terjadi_at || L.kontak_pertama_at, a.sumber || 'manual', user.id]
      );
    }
    await conn.query(
      "INSERT INTO crm_activity (lead_id, jenis, arah, isi, terjadi_at, sumber, created_by) VALUES (?, 'sistem', '-', ?, NOW(), 'sistem', ?)",
      [id, `Lead dicatat oleh ${user.nama}`, user.id]
    );
    await conn.commit();
    return { id, kode };
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};

// ---------------------------------------------------------------- daftar
/** Saringan daftar. `dari` = sumber baris + gabungan seperlunya; paramsnya mendahului params `where`. */
function filterSql(user, f, tahap) {
  const lk = Lingkup.klausa(user, f.tab);
  const idTahap = (uji) => { const ids = tahap.filter(uji).map((s) => s.id); return ids.length ? ids : [0]; };
  const sifat = (...x) => idTahap((s) => x.includes(s.sifat));
  let k = false; let u = false;
  const where = ['l.deleted_at IS NULL', lk.sql];
  const params = [...lk.params];
  if (f.q) {
    k = true;
    const q = String(f.q).trim();
    const digit = q.replace(/\D/g, '');
    const ors = ['k.nama LIKE ?', 'l.kode LIKE ?', 'k.ig_handle LIKE ?'];
    params.push(`%${q}%`, `%${q}%`, `%${q}%`);
    if (digit.length >= 4) {
      ors.push('k.phone_e164 LIKE ?');
      params.push(`%${digit.replace(/^0/, '').replace(/^62/, '')}%`);
    }
    where.push('(' + ors.join(' OR ') + ')');
  }
  if (f.stage) { where.push('l.stage_id IN (?)'); params.push(idTahap((s) => s.kode === f.stage)); }
  if (f.sifat) { where.push('l.stage_id IN (?)'); params.push(sifat(f.sifat)); }
  if (f.suhu) { where.push('l.suhu = ?'); params.push(f.suhu); }
  if (f.sumber) { where.push('l.sumber = ?'); params.push(f.sumber); }
  if (f.kanal) { where.push('l.kanal = ?'); params.push(f.kanal); }
  if (f.program) { where.push('l.program = ?'); params.push(f.program); }
  if (f.owner) { where.push('l.owner_id = ?'); params.push(Number(f.owner)); }
  if (f.branch) { where.push('l.branch_id = ?'); params.push(Number(f.branch)); }
  if (f.kota_start) { where.push('l.kota_start = ?'); params.push(f.kota_start); }
  if (f.minat) {
    if (f.minat === 'belum_tahu') where.push('l.minat_belum_tahu = 1');
    else { where.push('EXISTS (SELECT 1 FROM crm_lead_minat_bulan m2 WHERE m2.lead_id = l.id AND m2.periode = ?)'); params.push(f.minat); }
  }
  if (f.dari) { where.push('l.kontak_pertama_at >= ?'); params.push(f.dari + ' 00:00:00'); }
  if (f.sampai) { where.push('l.kontak_pertama_at <= ?'); params.push(f.sampai + ' 23:59:59'); }
  if (f.khusus === 'tanpa_langkah') {
    where.push("l.stage_id IN (?) AND NOT EXISTS (SELECT 1 FROM crm_task t WHERE t.lead_id = l.id AND t.status = 'terbuka' AND t.utama = 1)");
    params.push(sifat('buka'));
  } else if (f.khusus === 'terlambat') {
    where.push("l.stage_id IN (?) AND EXISTS (SELECT 1 FROM crm_task t WHERE t.lead_id = l.id AND t.status = 'terbuka' AND t.utama = 1 AND t.jatuh_tempo_at < NOW())");
    params.push(sifat('buka'));
  } else if (f.khusus === 'bebas') {
    u = true;
    where.push('l.stage_id IN (?) AND (l.aktivitas_terakhir_at < NOW() - INTERVAL ? DAY OR u.aktif = 0)');
    params.push(sifat('buka'), Number(f.jendelaHari) || 14);
  } else if (f.khusus === 'terbuka' || (!f.stage && !f.sifat && !f.q && f.khusus !== 'semua')) {
    where.push('l.stage_id IN (?)'); params.push(sifat('buka', 'tunda'));
  }
  // "Pemilik ATAU pembantu" tidak bisa memakai indeks; mulai dari lead miliknya, bukan dari seluruh lead.
  const dari = (lk.milik
    ? `FROM (SELECT id FROM crm_lead WHERE owner_id = ? UNION SELECT lead_id FROM crm_lead_helper WHERE user_id = ?) milik
       STRAIGHT_JOIN crm_lead l ON l.id = milik.id` : 'FROM crm_lead l')
    + (k ? ' JOIN crm_kontak k ON k.id = l.kontak_id' : '') + (u ? ' LEFT JOIN crm_user u ON u.id = l.owner_id' : '');
  return { dari, where: where.join(' AND '), params: [...(lk.milik ? [lk.milik, lk.milik] : []), ...params] };
}

/** Pilih id-nya dulu (ringan), baru gabungkan kontak, pemilik, dan minat untuk baris yang tampil saja. */
async function ambilBaris(saring, urut, limit, offset, tambahan = '') {
  const [rows] = await promisePool.query(
    `SELECT ${KOLOM_DAFTAR}${tambahan}
       FROM (SELECT l.id ${saring.dari} WHERE ${saring.where} ORDER BY ${urut}, l.id DESC LIMIT ? OFFSET ?) pilih
       JOIN crm_lead l ON l.id = pilih.id ${GABUNG_DAFTAR} ORDER BY ${urut}, l.id DESC`,
    [...saring.params, limit, offset]);
  return rows;
}

const URUT = {
  lama: 'l.kontak_pertama_at ASC',
  tl: 'l.tindak_lanjut_berikut_at IS NULL, l.tindak_lanjut_berikut_at ASC',
  aktivitas: 'l.aktivitas_terakhir_at DESC',
};
const URUT_BAWAAN = 'l.kontak_pertama_at DESC';
const urutan = (f) => (Object.hasOwn(URUT, f.urut || '') ? URUT[f.urut] : URUT_BAWAAN);

exports.daftar = async (user, f, { limit, offset }) => {
  const saring = filterSql(user, f, await semuaTahap());
  const [[[{ total }]], rows] = await Promise.all([
    promisePool.query(`SELECT COUNT(*) total ${saring.dari} WHERE ${saring.where}`, saring.params),
    ambilBaris(saring, urutan(f), limit, offset),
  ]);
  return { total, rows };
};

/** Papan berkelompok: jumlah per tahap dari SELURUH lead yang cocok, baris hanya `limit` pertama per sifat. */
exports.papanKelompok = async (user, f, daftarSifat, limit) => {
  const tahap = await semuaTahap();
  const ff = { ...f, khusus: f.khusus || 'semua' };
  const { dari, where, params } = filterSql(user, ff, tahap);
  const [[hitung], ...isi] = await Promise.all([
    promisePool.query(
      `SELECT l.stage_id, COUNT(*) AS jumlah, SUM(l.pax_dewasa + l.pax_anak + l.pax_bayi) AS pax,
              SUM(l.tindak_lanjut_berikut_at < NOW()) AS terlambat
       ${dari} WHERE ${where} GROUP BY l.stage_id`, params),
    ...daftarSifat.map((sifat) => ambilBaris(filterSql(user, { ...ff, sifat }, tahap), urutan(f), limit, 0)),
  ]);
  const sifatTahap = new Map(tahap.map((s) => [s.id, s.sifat]));
  const perTahap = hitung.map((r) => {
    const sifat = sifatTahap.get(r.stage_id);
    return { ...r, sifat, terlambat: sifat === 'buka' ? r.terlambat : 0 };
  });
  return { perTahap, baris: Object.fromEntries(daftarSifat.map((s, i) => [s, isi[i]])) };
};

exports.semuaUntukEkspor = async (user, f) =>
  ambilBaris(filterSql(user, f, await semuaTahap()), URUT_BAWAAN, 20000, 0, ', l.budget_min, l.budget_max, l.catatan');

// ---------------------------------------------------------------- detail
exports.detail = async (id) => {
  const [[r]] = await promisePool.query(
    `SELECT l.*, k.nama, k.phone_e164, k.ig_handle, k.tiktok_handle, k.email, k.kota, k.jenis_kelamin,
            k.opt_out_at, k.opt_out_alasan, k.wa_optin_at,
            s.kode AS stage_kode, s.label AS stage_label, s.sifat, s.warna AS stage_warna,
            u.nama AS owner_nama, u.aktif AS owner_aktif, u.branch_kota AS owner_kota,
            ag.label AS alasan_label,
            (SELECT COUNT(*) FROM crm_lead_minat_bulan m WHERE m.lead_id = l.id) AS jumlah_minat
       FROM crm_lead l
       JOIN crm_kontak k ON k.id = l.kontak_id
       JOIN crm_stage s ON s.id = l.stage_id
       LEFT JOIN crm_user u ON u.id = l.owner_id
       LEFT JOIN crm_alasan_gagal ag ON ag.id = l.alasan_gagal_id
      WHERE l.id = ? AND l.deleted_at IS NULL`,
    [id]
  );
  return r || null;
};
exports.minat = async (leadId) => {
  const [rows] = await promisePool.query('SELECT periode FROM crm_lead_minat_bulan WHERE lead_id = ? ORDER BY periode', [leadId]);
  return rows.map((r) => r.periode);
};
exports.anggota = async (leadId) => {
  const [rows] = await promisePool.query('SELECT * FROM crm_lead_anggota WHERE lead_id = ? ORDER BY id', [leadId]);
  return rows;
};
exports.helpers = async (leadId) => {
  const [rows] = await promisePool.query(
    'SELECT h.user_id, h.alasan, h.created_at, u.nama FROM crm_lead_helper h LEFT JOIN crm_user u ON u.id = h.user_id WHERE h.lead_id = ?',
    [leadId]
  );
  return rows;
};
exports.ownerLog = async (leadId) => {
  const [rows] = await promisePool.query(
    `SELECT o.*, a.nama AS dari_nama, b.nama AS ke_nama, c.nama AS oleh_nama
       FROM crm_lead_owner_log o
       LEFT JOIN crm_user a ON a.id = o.dari_user_id LEFT JOIN crm_user b ON b.id = o.ke_user_id LEFT JOIN crm_user c ON c.id = o.oleh
      WHERE o.lead_id = ? ORDER BY o.id DESC`,
    [leadId]
  );
  return rows;
};
exports.leadLainKontak = async (kontakId, kecualiId) => {
  const [rows] = await promisePool.query(
    `SELECT l.id, l.kode, l.created_at, s.label AS stage_label, s.warna AS stage_warna, u.nama AS owner_nama
       FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id LEFT JOIN crm_user u ON u.id = l.owner_id
      WHERE l.kontak_id = ? AND l.id <> ? AND l.deleted_at IS NULL ORDER BY l.id DESC`,
    [kontakId, kecualiId]
  );
  return rows;
};

// ---------------------------------------------------------------- ubah
const BOLEH_UBAH = ['tipe', 'suhu', 'program', 'tipe_kamar', 'pax_dewasa', 'pax_anak', 'pax_bayi', 'kota_start',
  'budget_min', 'budget_max', 'minat_belum_tahu', 'fleksibel', 'sumber', 'kanal', 'kampanye', 'organisasi', 'catatan',
  'stage_id', 'alasan_gagal_id', 'alasan_gagal_teks', 'ditunda_sampai', 'respon_pertama_at', 'menang_at', 'gagal_at',
  'pmc_closing_id', 'pmc_closing_kode', 'pmc_status', 'pmc_prospek_id', 'owner_id', 'branch_id', 'tindak_lanjut_berikut_at', 'kontak_pertama_at'];

exports.ubah = async (id, data) => {
  const kol = Object.keys(data).filter((k) => BOLEH_UBAH.includes(k));
  if (!kol.length) return;
  await promisePool.query(
    `UPDATE crm_lead SET ${kol.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`,
    [...kol.map((k) => data[k]), id]
  );
};
exports.sentuh = (id) => promisePool.query('UPDATE crm_lead SET aktivitas_terakhir_at = NOW() WHERE id = ?', [id]);

exports.ubahKontak = async (kontakId, data) => {
  const BOLEH = ['nama', 'phone_e164', 'ig_handle', 'tiktok_handle', 'email', 'kota', 'jenis_kelamin', 'opt_out_at', 'opt_out_alasan', 'wa_optin_at'];
  const kol = Object.keys(data).filter((k) => BOLEH.includes(k));
  if (!kol.length) return;
  await promisePool.query(`UPDATE crm_kontak SET ${kol.map((k) => `${k} = ?`).join(', ')} WHERE id = ?`, [...kol.map((k) => data[k]), kontakId]);
};

exports.gantiMinat = async (leadId, periode) => {
  const conn = await promisePool.getConnection();
  try {
    await conn.beginTransaction();
    await conn.query('DELETE FROM crm_lead_minat_bulan WHERE lead_id = ?', [leadId]);
    for (const p of periode) await conn.query('INSERT IGNORE INTO crm_lead_minat_bulan (lead_id, periode) VALUES (?, ?)', [leadId, p]);
    await conn.commit();
  } catch (e) {
    await conn.rollback();
    throw e;
  } finally {
    conn.release();
  }
};

exports.tambahAnggota = (leadId, a) =>
  promisePool.query('INSERT INTO crm_lead_anggota (lead_id, nama, hubungan, phone_e164) VALUES (?, ?, ?, ?)', [leadId, a.nama, a.hubungan || null, a.phone_e164 || null]);
exports.hapusAnggota = (leadId, id) => promisePool.query('DELETE FROM crm_lead_anggota WHERE id = ? AND lead_id = ?', [id, leadId]);
exports.jumlahAnggota = async (leadId) => {
  const [[r]] = await promisePool.query('SELECT COUNT(*) n FROM crm_lead_anggota WHERE lead_id = ?', [leadId]);
  return r.n;
};

exports.tambahHelper = (leadId, userId, alasan) =>
  promisePool.query('INSERT IGNORE INTO crm_lead_helper (lead_id, user_id, alasan) VALUES (?, ?, ?)', [leadId, userId, alasan || null]);

exports.gantiPemilik = async (leadId, dari, ke, sumber, alasan, oleh) => {
  const target = await exports.userById(ke);
  await promisePool.query('UPDATE crm_lead SET owner_id = ?, branch_id = COALESCE(?, branch_id), aktivitas_terakhir_at = NOW() WHERE id = ?', [ke, target ? target.branch_id : null, leadId]);
  await promisePool.query('UPDATE crm_task SET owner_id = ? WHERE lead_id = ? AND status = \'terbuka\'', [ke, leadId]);
  await promisePool.query(
    'INSERT INTO crm_lead_owner_log (lead_id, dari_user_id, ke_user_id, sumber, alasan, oleh) VALUES (?, ?, ?, ?, ?, ?)',
    [leadId, dari, ke, sumber, alasan || null, oleh]
  );
};

exports.hapus = (id) => promisePool.query('UPDATE crm_lead SET deleted_at = NOW() WHERE id = ?', [id]);

exports.audit = (req, aksi, objek, objekId, detail) =>
  promisePool.query('INSERT INTO crm_audit (user_id, aksi, objek, objek_id, detail, ip) VALUES (?, ?, ?, ?, ?, ?)', [
    req.session.user ? req.session.user.id : null, aksi, objek, objekId || null, detail ? String(detail).slice(0, 500) : null, String(req.ip || '').slice(0, 64),
  ]).catch((e) => console.error('[audit]', e.message));

// ---------------------------------------------------------------- papan (kanban)
exports.papan = async (user, f) =>
  ambilBaris(filterSql(user, { ...f, sifat: 'buka' }, await semuaTahap()), URUT.aktivitas, 600, 0);
