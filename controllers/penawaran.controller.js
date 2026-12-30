'use strict';

// Penawaran (PRD 05 §4): daftar, form, detail, dan halaman publik /p/:token.
const PmcApi = require('../models/pmcapi.model');
const Penawaran = require('../models/penawaran.model');
const Lead = require('../models/lead.model');
const Kerja = require('../models/kerja.model');
const Lingkup = require('../config/lingkup');
const Def = require('../config/definisi');
const Tel = require('../config/telepon');
const Tpl = require('../config/template');
const S = require('../config/sumber');
const P = require('../config/penawaran');

const hariIni = () => Def.ymd(new Date());
const tautan = (p) => `${(process.env.APP_URL || '').replace(/\/+$/, '')}/p/${p.token}`;
const hias = (p) => {
  const kunci = P.statusKini(p, hariIni());
  return { ...p, statusKunci: kunci, status_: P.STATUS[kunci], hidup: P.HIDUP.includes(kunci), pax: p.pax_dewasa + p.pax_anak + p.pax_bayi, mulai: Math.min(...p.opsi.map((o) => o.total)) };
};

/** Lead beserta hak akses; null = sudah dijawab. */
async function leadBoleh(req, res, id, ubah) {
  const lead = await Lead.detail(Number(id));
  const u = req.session.user;
  const boleh = lead && (ubah ? Lingkup.bolehUbah(u, lead) : Lingkup.bolehLihat(u, lead, (await Lead.helpers(lead.id)).map((h) => h.user_id)));
  if (!boleh) { res.status(404).render('404', { title: 'Tidak ditemukan' }); return null; }
  return lead;
}
exports.leadBoleh = leadBoleh;

exports.daftar = async (req, res, next) => {
  try {
    const user = req.session.user;
    const tab = Lingkup.pemimpin(user) && (req.query.tab || Lingkup.tabBawaan(user)) === 'tim' ? 'tim' : 'saya';
    const semua = (await Penawaran.daftar(user, tab)).map(hias);
    const status = Object.hasOwn(P.STATUS, String(req.query.status)) ? req.query.status : '';
    return res.render('pages/penawaran/daftar', {
      title: 'Penawaran', tab, status, baris: status ? semua.filter((p) => p.statusKunci === status) : semua,
      pilihan: Object.entries(P.STATUS).filter(([k]) => k !== 'diganti').map(([key, v]) => ({ key, label: v.label, n: semua.filter((p) => p.statusKunci === key).length })),
    });
  } catch (e) { return next(e); }
};

exports.baru = async (req, res, next) => {
  try {
    const lead = await leadBoleh(req, res, req.query.lead, true);
    if (!lead) return undefined;
    let trips = null;
    if (PmcApi.aktif()) trips = await PmcApi.tripJual().catch((e) => { console.error('[penawaran]', e.message); return null; });
    const [minat, hari, lama] = await Promise.all([Lead.minat(lead.id), Lead.setting('penawaran_hari', 3), Penawaran.byLead(lead.id)]);
    const urut = trips && P.urutkan(trips, minat, lead.kota_start).map((t) => ({ ...t, harga: t.harga.filter((h) => h.tier !== 'infant').map((h) => ({ ...h, tierLabel: P.labelTier(h.tier) })) })).filter((t) => t.harga.length);
    return res.render('pages/penawaran/form', {
      title: 'Penawaran baru', lead, galat: !trips, trips: urut || [], versi: lama.length + 1, hariIni: hariIni(),
      klien: { trips: urut || [], pax: { dewasa: lead.pax_dewasa, anak: lead.pax_anak, bayi: lead.pax_bayi }, kamar: lead.tipe_kamar },
      berlaku: P.tambahHari(hariIni(), Number(hari) || 3), sapaan: Tpl.sapaan(lead.nama, lead.jenis_kelamin), maks: [1, 2, 3], kamar: S.KAMAR,
    });
  } catch (e) { return next(e); }
};

exports.detail = async (req, res, next) => {
  try {
    const p = await Penawaran.byId(Number(req.params.id));
    const lead = await leadBoleh(req, res, p && p.lead_id);
    if (!lead) return undefined;
    const tpl = (await Kerja.templates()).find((t) => t.kode === 'penawaran');
    const teks = Tpl.isi(tpl ? tpl.isi : 'Assalamualaikum {sapaan}, berikut penawaran paket umroh: {link_penawaran}', {
      sapaan: Tpl.sapaan(lead.nama, lead.jenis_kelamin), nama_admin: req.session.user.nama, link_penawaran: tautan(p), trip: p.opsi.map((o) => o.trip.nama).join(', '),
    }).teks;
    return res.render('pages/penawaran/detail', {
      title: `Penawaran ${p.lead_nama || p.lead_kode}`, p: hias(p), lead, tautan: tautan(p), bolehUbah: Lingkup.bolehUbah(req.session.user, lead),
      klien: { id: p.id, wa: Tel.waDigits(lead.phone_e164), teks: teks.includes(tautan(p)) ? teks : `${teks}\n${tautan(p)}`, tautan: tautan(p) },
      versi: (await Penawaran.byLead(lead.id)).map(hias),
    });
  } catch (e) { return next(e); }
};

/** Halaman publik: tanpa login, tanpa data pribadi selain sapaan. */
exports.publik = async (req, res, next) => {
  try {
    res.set({ 'X-Robots-Tag': 'noindex, nofollow', 'Referrer-Policy': 'no-referrer', 'Cache-Control': 'private, no-store' });
    const p = await Penawaran.byToken(req.params.token);
    if (!p || P.tautanMati(p, hariIni())) return res.status(404).render('pages/penawaran/publik', { layout: false, kosong: true });
    // Admin yang mengecek & pratinjau tautan WhatsApp tidak dihitung sebagai dibuka jamaah.
    if (req.method === 'GET' && !(req.session && req.session.user) && !P.perayap(req.get('user-agent')) && p.status !== 'diganti') {
      await Penawaran.lihat(p).catch((e) => console.error('[penawaran] lihat:', e.message));
    }
    const h = hias(p);
    const baru = p.status === 'diganti' ? (await Penawaran.byLead(p.lead_id)).find((x) => x.status !== 'diganti' && x.status !== 'draf') : null;
    return res.render('pages/penawaran/publik', {
      layout: false, p: { ...h, syarat: String(p.syarat || '').split('\n').map((s) => s.trim()).filter(Boolean) }, lewat: h.statusKunci === 'kedaluwarsa',
      diganti: p.status === 'diganti', baru: baru ? `/p/${baru.token}` : null, wa: p.owner_phone ? Tel.waDigits(Tel.normal(p.owner_phone) || '') : null,
    });
  } catch (e) { return next(e); }
};
