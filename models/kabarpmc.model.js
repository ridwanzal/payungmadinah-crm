'use strict';

// Menerapkan keadaan closing PMC ke lead (PRD 02 §5–6). Kabar webhook hanya penunjuk: keadaannya
// selalu ditarik ulang dari API, jadi urutan kedatangan & kiriman ganda tidak berpengaruh.
const { promisePool } = require('../config/db');
const K = require('../config/kabarpmc');
const { ymd } = require('../config/langkah');
const PmcApi = require('./pmcapi.model');
const Lead = require('./lead.model');
const Kerja = require('./kerja.model');
const Penawaran = require('./penawaran.model');
const StatusAkun = require('./statusakun.model');
const Notif = require('../services/email.notifikasi');

const LABEL = { menunggu_acc: 'Menunggu ACC', acc: 'ACC', ditolak: 'Ditolak' };

// Satu antrean dalam proses: webhook & rekonsiliasi bersamaan tak boleh menulis timeline dua kali.
let antrean = Promise.resolve();
const bergilir = (fn) => { const j = antrean.then(fn); antrean = j.catch(() => {}); return j; };

async function kandidat(sql, params) {
  const [rows] = await promisePool.query(
    `SELECT l.id FROM crm_lead l JOIN crm_kontak k ON k.id = l.kontak_id WHERE l.deleted_at IS NULL AND ${sql} ORDER BY l.id DESC LIMIT 20`, params);
  return Promise.all(rows.map((r) => Lead.detail(r.id)));
}

/** Lead yang terkait closing ini, beserta cara mengenalinya. */
async function cari(c) {
  const ref = K.refClosing(c);
  if (ref.length) {
    const l = await kandidat('l.kode IN (?)', [ref]);
    if (l.length) return { leads: l, lewat: 'serah terima' };
  }
  const terikat = await kandidat('(l.pmc_closing_id = ? OR (l.pmc_closing_id IS NULL AND l.pmc_closing_kode = ?))', [c.id, c.kode || '']);
  if (terikat.length) return { leads: terikat, lewat: 'kode closing' };
  const nomor = K.teleponClosing(c);
  if (!nomor.length || c.status === 'ditolak' || c.batal) return { leads: [] };
  const l = K.pilihLewatNomor(c, await kandidat('k.phone_e164 IN (?)', [nomor]));
  return { leads: l ? [l] : [], lewat: 'nomor telepon' };
}

async function pindah(lead, kode, oleh) {
  const st = await Lead.stageByKode(kode);
  await Kerja.catatTahap(lead.id, lead.stage_id, st.id, oleh);
  return st.id;
}

async function terapkanKeLead(lead, c, lewat, oleh) {
  const aksi = K.tindakan(lead, c);
  if (!aksi) return null;
  if (aksi === 'gagal') {
    const ket = !c ? 'dihapus' : c.batal ? 'dibatalkan' : 'DITOLAK';
    await Lead.ubah(lead.id, { stage_id: await pindah(lead, 'siap_daftar', oleh), pmc_status: 'ditolak', menang_at: null, ...(c ? { pmc_closing_id: c.id } : {}) });
    await Kerja.sistem(lead.id, `Closing ${lead.pmc_closing_kode || ''} ${ket} di PMC — kembali ke Siap Daftar`, oleh);
    await Kerja.setLangkah(lead.id, lead.owner_id, { jenis: 'lainnya', judul: `Perbaiki closing yang ${ket.toLowerCase()}`, at: `${ymd(new Date())} 23:59:00`, hanyaTanggal: true }, oleh || lead.owner_id);
    Notif.closingDitolak(lead, ket.toLowerCase(), oleh);
    return aksi;
  }
  const isi = { pmc_closing_id: c.id, pmc_closing_kode: c.kode, pmc_status: c.status };
  if (aksi === 'menang') {
    Object.assign(isi, { stage_id: await pindah(lead, 'terdaftar', oleh), menang_at: c.dibuat_at, gagal_at: null, ditunda_sampai: null, alasan_gagal_id: null, alasan_gagal_teks: null });
    await Kerja.tutupLangkahUtama(lead.id, 'selesai');
  }
  await Lead.ubah(lead.id, isi);
  await promisePool.query('UPDATE crm_handover SET selesai_at = NOW() WHERE lead_id = ? AND selesai_at IS NULL', [lead.id]);
  await Kerja.tutupPengingat(lead.id);
  await Kerja.sistem(lead.id, aksi === 'menang'
    ? `Terdaftar di PMC: closing ${c.kode} · ${LABEL[c.status]} (dikenali dari ${lewat})`
    : `Status PMC closing ${c.kode}: ${LABEL[c.status]}`, oleh);
  if (K.perluSengketa(lead, c, lewat)) {
    const pemohon = await Lead.userById(c.marketing_id);
    if (!pemohon) return aksi;
    const alasan = `Closing ${c.kode} dicatat di PMC atas nama sales lain`;
    const sengketaId = await Kerja.bukaSengketa(lead.id, c.marketing_id, alasan, 'closing_pmc');
    Notif.alihDiminta(lead, sengketaId, pemohon, alasan);
    await Kerja.sistem(lead.id, 'Closing di PMC atas nama sales lain: masuk antrean sengketa untuk diputus SPV/CSO', oleh);
  }
  return aksi;
}

/** Terapkan satu keadaan closing (bentuk API PMC). → jumlah lead yang berubah. */
exports.terapkan = (c, oleh = null) => bergilir(async () => {
  const { leads, lewat } = await cari(c);
  let n = 0;
  for (const l of leads) if (await terapkanKeLead(l, c, lewat, oleh)) n += 1;
  return n;
});

const terapkanHapus = (closingId) => bergilir(async () => {
  let n = 0;
  for (const l of await kandidat('l.pmc_closing_id = ?', [closingId])) if (await terapkanKeLead(l, null, null, null)) n += 1;
  return n;
});

async function segarkan(closingId) {
  const c = await PmcApi.closing(closingId);
  return c ? exports.terapkan(c) : terapkanHapus(closingId);
}

/** Sesi CRM yang lahir dari satu sesi PMC (sid) atau seluruh sesi pengguna itu. */
async function akhiriSesi({ user_id: userId, sid }) {
  StatusAkun.lupakan(userId);
  const [r] = await promisePool.query(
    `DELETE FROM sessions WHERE JSON_VALID(data) AND CAST(JSON_UNQUOTE(JSON_EXTRACT(data, '$.user.id')) AS CHAR) = ?
      ${sid ? "AND JSON_UNQUOTE(JSON_EXTRACT(data, '$.pmcSid')) = ?" : ''}`, sid ? [String(userId), sid] : [String(userId)]);
  return r.affectedRows;
}

/** Satu kabar webhook. Idempoten per event_id; galat = PMC mencoba lagi. */
exports.terima = async ({ event_id: id, peristiwa, data }) => {
  await promisePool.query('INSERT IGNORE INTO crm_pmc_event (event_id, peristiwa, data) VALUES (?, ?, ?)', [id, peristiwa, JSON.stringify(data)]);
  const [[e]] = await promisePool.query('SELECT diproses_at FROM crm_pmc_event WHERE event_id = ?', [id]);
  if (e.diproses_at) return;
  try {
    if (peristiwa.startsWith('closing.')) await segarkan(Number(data.closing_id));
    else if (peristiwa === 'user.logout') await akhiriSesi(data);
    await promisePool.query('UPDATE crm_pmc_event SET diproses_at = NOW(), galat = NULL WHERE event_id = ?', [id]);
  } catch (err) {
    await promisePool.query('UPDATE crm_pmc_event SET galat = ? WHERE event_id = ?', [String(err.message).slice(0, 255), id]);
    throw err;
  }
};

/** Lead lain yang sudah memakai closing ini. */
exports.pemakaiClosing = async (leadId, { id = null, kode }) => {
  const [[r]] = await promisePool.query(
    `SELECT l.kode, l.owner_id FROM crm_lead l JOIN crm_stage s ON s.id = l.stage_id
      WHERE l.id <> ? AND l.deleted_at IS NULL AND s.sifat = 'menang' AND (l.pmc_closing_id = ? OR l.pmc_closing_kode = ?) ORDER BY l.id LIMIT 1`, [leadId, id, kode]);
  return r || null;
};

/** Kode closing yang diketik admin: diperiksa ke PMC lalu ditautkan. null = tak ada di PMC; `tolak` = pesan penolakan. */
exports.tautkanKode = async (lead, kode, oleh) => {
  const [c] = (await PmcApi.closings({ kode })).closing;
  if (!c) return null;
  if (c.status === 'ditolak' || c.batal) return { tolak: `Closing ${kode} sudah ditolak atau dibatalkan di PMC.` };
  return bergilir(async () => {
    const kini = await Lead.detail(lead.id);
    const tolak = K.tolakTautan(kini, c, { leadLain: await exports.pemakaiClosing(lead.id, c) });
    if (tolak) return { tolak };
    await terapkanKeLead(kini, c, 'kode yang diisi', oleh);
    return c;
  });
};

// ---- Rekonsiliasi: menutup kabar yang hilang ----
async function tarikPerubahan() {
  const simpan = JSON.parse((await Lead.setting('pmc_closing_kursor', 'null')) || 'null');
  const awal = new Date(Date.now() - 45 * 86400e3);
  let kursor = simpan || { sejak: `${ymd(awal)} 00:00:00`, setelah: 0 };
  for (let i = 0; i < 50; i += 1) {
    const h = await PmcApi.closings(kursor);
    for (const c of h.closing) await exports.terapkan(c);
    const akhir = h.closing[h.closing.length - 1];
    // Mundur 5 menit: transaksi PMC yang baru commit bisa membawa cap waktu sebelum bacaan ini.
    kursor = h.lanjut ? { sejak: akhir.diubah_at, setelah: akhir.id } : { sejak: mundur(h.waktu, 5), setelah: 0 };
    await Lead.simpanSetting('pmc_closing_kursor', JSON.stringify(kursor));
    if (!h.lanjut) break;
  }
}
function mundur(waktu, menit) {
  const d = new Date(`${waktu.replace(' ', 'T')}Z`);
  return new Date(d.getTime() - menit * 60000).toISOString().slice(0, 19).replace('T', ' ');
}

/** Closing yang dihapus tak muncul di daftar perubahan, jadi yang masih menunggu ACC ditanya satu per satu. */
async function periksaTerhapus() {
  const [rows] = await promisePool.query(
    "SELECT DISTINCT pmc_closing_id AS id FROM crm_lead WHERE pmc_status = 'menunggu_acc' AND pmc_closing_id IS NOT NULL AND deleted_at IS NULL ORDER BY RAND() LIMIT 30");
  for (const r of rows) await segarkan(r.id);
}

/** Draf serah terima yang 24 jam tidak diselesaikan → tugas untuk pemilik lead (HO-05), di samping rencananya sendiri. */
exports.ingatkanHandover = ingatkanHandover;
async function ingatkanHandover() {
  const [rows] = await promisePool.query(
    `SELECT h.id, h.lead_id, l.owner_id, l.kode FROM crm_handover h JOIN crm_lead l ON l.id = h.lead_id AND l.deleted_at IS NULL JOIN crm_stage s ON s.id = l.stage_id
      WHERE h.selesai_at IS NULL AND h.diingatkan_at IS NULL AND h.created_at < NOW() - INTERVAL 24 HOUR AND s.sifat = 'buka'`);
  for (const r of rows) {
    await Kerja.ingatkan(r.lead_id, r.owner_id, { jenis: 'lainnya', judul: 'Selesaikan closing di PMC', at: `${ymd(new Date())} 23:59:00`, hanyaTanggal: true }, r.owner_id);
    await promisePool.query('UPDATE crm_handover SET diingatkan_at = NOW() WHERE id = ?', [r.id]);
  }
}

exports.putaran = async () => {
  const langkah = [ingatkanHandover];
  if (PmcApi.aktif()) langkah.push(tarikPerubahan, periksaTerhapus, Penawaran.periksaHarga);
  for (const fn of langkah) await fn().catch((e) => console.error(`[kabarpmc] ${fn.name}:`, e.code || e.message));
  await promisePool.query('DELETE FROM crm_pmc_event WHERE diproses_at < NOW() - INTERVAL 30 DAY');
};

/** Saat server mulai lalu tiap 5 menit; putaran yang belum selesai tidak ditumpuk. */
exports.mulai = () => {
  let jalan = false;
  const tik = async () => {
    if (jalan) return;
    jalan = true;
    try { await exports.putaran(); } catch (e) { console.error('[kabarpmc]', e.code || e.message); } finally { jalan = false; }
  };
  tik();
  setInterval(tik, 5 * 60000).unref();
};
