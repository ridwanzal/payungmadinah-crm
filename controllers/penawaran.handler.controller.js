'use strict';

// Mutasi penawaran (PRD 05 §4). Harga selalu diambil ulang dari PMC di server.
const PmcApi = require('../models/pmcapi.model');
const Penawaran = require('../models/penawaran.model');
const Lead = require('../models/lead.model');
const Kerja = require('../models/kerja.model');
const Def = require('../config/definisi');
const L = require('../config/langkah');
const Tpl = require('../config/template');
const P = require('../config/penawaran');
const { leadBoleh } = require('./penawaran.controller');

const jumlah = (v, min) => { const n = parseInt(v, 10); return Number.isFinite(n) ? Math.min(Math.max(n, min), 60) : min; };

exports.buat = async (req, res, next) => {
  try {
    const lead = await leadBoleh(req, res, req.body.lead_id, true);
    if (!lead) return undefined;
    const gagal = (teks) => { req.session.pesan = { jenis: 'galat', teks }; return res.redirect(`/penawaran/baru?lead=${lead.id}`); };
    const pilihan = P.bacaPilihan(req.body);
    if (!pilihan.length) return gagal('Pilih minimal satu paket beserta tipe kamarnya.');
    const kini = Def.ymd(new Date());
    const berlaku = String(req.body.berlaku_sampai || '');
    if (!/^\d{4}-\d{2}-\d{2}$/.test(berlaku) || Number.isNaN(Date.parse(berlaku)) || berlaku < kini || berlaku > P.tambahHari(kini, 30)) return gagal('Masa berlaku paling lama 30 hari dari hari ini.');
    const pax = { dewasa: jumlah(req.body.pax_dewasa, 1), anak: jumlah(req.body.pax_anak, 0), bayi: jumlah(req.body.pax_bayi, 0) };
    const opsi = [];
    for (const x of pilihan) {
      let trip;
      try { trip = await PmcApi.tripJualSatu(x.tripId); } catch (e) {
        console.error('[penawaran]', e.message);
        return gagal(e.pesanPmc || 'PMC sedang tidak bisa dihubungi. Coba lagi sebentar.');
      }
      const h = P.susunOpsi(trip, x, pax);
      if (h.galat) return gagal(h.galat);
      opsi.push(h.opsi);
    }
    const sapaan = String(req.body.sapaan || '').trim().slice(0, 140) || Tpl.sapaan(lead.nama, lead.jenis_kelamin);
    const { id, versi } = await Penawaran.buat({ leadId: lead.id, sapaan, pax, opsi, syarat: await Lead.setting('penawaran_syarat', ''), berlaku, oleh: req.session.user.id });
    await Kerja.sistem(lead.id, `Penawaran v${versi} dibuat: ${opsi.map((o) => o.trip.nama).join(', ')}`, req.session.user.id);
    await Lead.audit(req, 'penawaran_buat', 'penawaran', id, lead.kode);
    return res.redirect(`/penawaran/${id}`);
  } catch (e) { return next(e); }
};

/** Pindahkan lead ke tahap `kode` bila masih di belakangnya. */
async function majukan(lead, kode, user) {
  const st = await Lead.stageByKode(kode);
  const kini = await Lead.stageById(lead.stage_id);
  if (!['buka', 'tunda'].includes(lead.sifat) || (lead.sifat === 'buka' && kini.urutan >= st.urutan)) return;
  await Lead.ubah(lead.id, { stage_id: st.id, ditunda_sampai: null });
  await Kerja.catatTahap(lead.id, lead.stage_id, st.id, user.id);
  await Kerja.sistem(lead.id, `Tahap: ${lead.stage_label} → ${st.label}`, user.id);
  if (!(await Kerja.langkahUtama(lead.id)) && st.langkah_hari !== null) {
    const d = new Date(); d.setDate(d.getDate() + Number(st.langkah_hari));
    await Kerja.setLangkah(lead.id, lead.owner_id, { jenis: 'chat_wa', judul: `Tindak lanjut (${st.label})`, at: `${L.ymd(d)} 23:59:00`, hanyaTanggal: true }, user.id);
  }
}

async function muat(req, res) {
  const p = await Penawaran.byId(Number(req.params.id));
  const lead = await leadBoleh(req, res, p && p.lead_id, true);
  return lead ? { p, lead } : null;
}

/** Dipanggil saat tombol WhatsApp dibuka. */
exports.kirim = async (req, res, next) => {
  try {
    const m = await muat(req, res);
    if (!m) return undefined;
    const { p, lead } = m;
    if (P.statusKini(p, Def.ymd(new Date())) === 'kedaluwarsa' || p.status === 'diganti') return res.status(409).json({ success: false, message: 'Penawaran ini sudah tidak berlaku. Buat versi baru.' });
    await Penawaran.kirim(p.id);
    await Kerja.catat(lead.id, { jenis: 'penawaran', arah: 'keluar', isi: `Penawaran v${p.versi} dikirim: ${p.opsi.map((o) => o.trip.nama).join(', ')}` }, req.session.user.id);
    if (!lead.respon_pertama_at) await Lead.ubah(lead.id, { respon_pertama_at: L.ymdhm(new Date()) });
    await majukan(lead, 'penawaran', req.session.user);
    await Lead.sentuh(lead.id);
    return res.json({ success: true });
  } catch (e) { return next(e); }
};

exports.terima = async (req, res, next) => {
  try {
    const m = await muat(req, res);
    if (!m) return undefined;
    const { p, lead } = m;
    const i = Number(req.body.opsi);
    const pesan = (jenis, teks) => { req.session.pesan = { jenis, teks }; return res.redirect(`/penawaran/${p.id}`); };
    if (!p.opsi[i]) return pesan('galat', 'Pilih opsi yang disetujui jamaah.');
    if (P.statusKini(p, Def.ymd(new Date())) === 'kedaluwarsa' || !(await Penawaran.terima(p.id, i))) return pesan('galat', 'Penawaran ini sudah tidak berlaku. Buat versi baru.');
    await Kerja.sistem(lead.id, `Penawaran v${p.versi} diterima: ${p.opsi[i].trip.nama} · ${p.opsi[i].tierLabel} · ${p.opsi[i].kamar}`, req.session.user.id);
    await majukan(lead, 'siap_daftar', req.session.user);
    return pesan('sukses', 'Penawaran diterima. Lanjutkan dengan mendaftarkan jamaah ke PMC dari halaman lead.');
  } catch (e) { return next(e); }
};
