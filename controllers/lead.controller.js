'use strict';

// Halaman baca lead: daftar, tambah, detail, papan pipeline, ekspor (PRD 03 §8, 04 §2).
const Lead = require('../models/lead.model');
const Kerja = require('../models/kerja.model');
const Analisa = require('../models/analisa.model');
const Lingkup = require('../config/lingkup');
const Kep = require('../config/kepemilikan');
const Tel = require('../config/telepon');
const Per = require('../config/periode');
const S = require('../config/sumber');
const L = require('../config/langkah');
const Def = require('../config/definisi');
const Papan = require('../config/papanlead');
const paginate = require('../utils/pagination');

const PmcUrl = require('../config/pmcurl');
const Pen = require('../config/penawaran');
const Penawaran = require('../models/penawaran.model');
const PmcApi = require('../models/pmcapi.model');

function opsiMinat() {
  return Per.daftar(Per.sekarang(), 18).map((p) => ({ v: p, label: Per.label(p) }));
}

function hiasBaris(r, user) {
  const minat = r.minat ? r.minat.split(',') : [];
  return {
    ...r,
    minatLabel: minat.length ? minat.map((p) => Per.label(p)).join(', ') : (r.minat_belum_tahu ? 'Belum tahu' : '–'),
    pax: Def.pax(r),
    telTampil: r.phone_e164 ? (user && user.peran === 'viewer' ? Tel.samar(r.phone_e164) : Tel.tampil(r.phone_e164)) : (r.ig_handle ? '@' + r.ig_handle : ''),
    wa: r.phone_e164 ? Tel.waDigits(r.phone_e164) : null,
    sumberLabel: S.label(S.SUMBER, r.sumber),
    kanalLabel: S.label(S.KANAL, r.kanal),
    berjalan: Math.max(0, Math.floor(Kep.hariSejak(r.kontak_pertama_at))),
    terlambat: r.tindak_lanjut_berikut_at && new Date(String(r.tindak_lanjut_berikut_at).replace(' ', 'T')) < new Date(),
    bebas: Kep.bebas(r, { jendelaHari: r._jendela }),
    milikSaya: user && Number(r.owner_id) === Number(user.id),
  };
}

function filterDari(q) {
  const f = {};
  for (const k of ['tab', 'q', 'stage', 'suhu', 'sumber', 'kanal', 'program', 'owner', 'branch', 'kota_start', 'minat', 'khusus', 'sifat', 'dari', 'sampai', 'urut']) {
    if (q[k] !== undefined && q[k] !== '') f[k] = String(q[k]).slice(0, 64);
  }
  return f;
}

const BARIS_PAPAN = 25;
async function dataPapan(user, f, stages) {
  const dipilih = Papan.KELOMPOK.filter((k) => !f.sifat || k.sifat === f.sifat);
  const { perTahap, baris } = await Lead.papanKelompok(user, f, dipilih.map((k) => k.sifat), BARIS_PAPAN);
  const ringkas = Papan.rangkum(perTahap, stages);
  const perId = new Map(stages.map((s) => [s.id, s]));
  const query = Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'jendelaHari'));
  const menyaring = Object.keys(query).some((k) => !['tab', 'urut'].includes(k));
  const kelompok = dipilih.map((k) => {
    const r = ringkas[k.sifat] || { jumlah: 0, pax: 0, terlambat: 0, progres: null };
    return {
      ...k, ...r,
      adaProgres: r.progres !== null,
      sisa: r.jumlah > BARIS_PAPAN,
      qsSemua: new URLSearchParams({ ...query, sifat: k.sifat, tampil: 'tabel' }).toString(),
      bolehTambah: k.sifat === 'buka' && !Lingkup.bacaSaja(user),
      rows: baris[k.sifat].map((b) => {
        const p = Papan.progres(perId.get(b.stage_id), stages);
        return {
          ...hiasBaris({ ...b, _jendela: f.jendelaHari }, user),
          progres: p, adaProgres: p !== null,
          bisaUbah: !Lingkup.bacaSaja(user) && Lingkup.bolehUbah(user, b),
          kelasTahap: Papan.sel(b.stage_warna), kelasSuhu: Papan.selSuhu(b.suhu), pmc: Papan.selPmc(b.pmc_status),
        };
      }),
    };
  // Kelompok kosong disembunyikan; "Lead aktif" tetap ada tanpa saringan karena memuat tombol tambah.
  }).filter((k) => k.jumlah || (k.sifat === 'buka' && !menyaring));
  return { kelompok, total: Object.values(ringkas).reduce((a, r) => a + r.jumlah, 0) };
}

exports.daftar = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.bukaLead(user)) return res.redirect('/analisa/minat-bulan');
    const f = filterDari(req.query);
    if (!f.tab) f.tab = Lingkup.tabBawaan(user);
    if (f.tab !== 'saya' && !Lingkup.pemimpin(user)) f.tab = 'saya';
    f.jendelaHari = Number(await Lead.setting('jendela_milik_hari', 14));
    // Hanya tombol Papan/Tabel (ingat=1) yang mengubah bawaan sesi; tautan "Lihat semua" tidak.
    const minta = ['papan', 'tabel'].includes(req.query.tampil) ? req.query.tampil : null;
    if (minta && req.query.ingat === '1') req.session.tampilLead = minta;
    const papan = (minta || req.session.tampilLead) !== 'tabel';
    const limit = 25;
    const page = Math.max(1, parseInt(req.query.page, 10) || 1);
    const offset = (page - 1) * limit;
    const stages = await Lead.stages();
    const [{ total, rows = [], kelompok }, pengguna, cabang] = await Promise.all([
      papan ? dataPapan(user, f, stages) : Lead.daftar(user, f, { limit, offset }),
      Lingkup.pemimpin(user) ? Lead.penggunaSales(user) : [], Analisa.cabang(),
    ]);
    rows.forEach((r) => { r._jendela = f.jendelaHari; });
    const query = Object.fromEntries(Object.entries(f).filter(([k]) => k !== 'jendelaHari'));
    const qs = new URLSearchParams(query).toString();
    res.render('pages/lead/daftar', {
      title: 'Lead',
      rows: rows.map((r) => hiasBaris(r, user)),
      total,
      papan, kelompok,
      f,
      qs,
      // Papan tanpa saringan memuat semua kelompok; ekspornya harus sama isinya.
      qsEkspor: new URLSearchParams(papan && !f.khusus ? { ...query, khusus: 'semua' } : query).toString(),
      pagination: paginate({ page, perPage: limit, total, query: { ...query, tampil: 'tabel' } }),
      stages, pengguna, cabang,
      pemimpin: Lingkup.pemimpin(user),
      opsi: { sumber: S.SUMBER, kanal: S.KANAL, program: S.PROGRAM, suhu: S.SUHU, kotaStart: S.KOTA_START, minat: opsiMinat() },
      offset,
    });
  } catch (e) { next(e); }
};

exports.ekspor = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.bukaLead(user)) return res.status(403).send('Tidak diizinkan');
    const f = filterDari(req.query);
    if (f.tab !== 'saya' && !Lingkup.pemimpin(user)) f.tab = 'saya';
    const rows = await Lead.semuaUntukEkspor(user, f);
    const kolom = ['Kode', 'Nama', 'WA', 'Instagram', 'Kota', 'Minat bulan', 'Pax', 'Program', 'Kota start', 'Sumber', 'Kanal', 'Kampanye', 'Suhu', 'Tahap', 'Kontak pertama', 'Aktivitas terakhir', 'Langkah berikut', 'Pemilik', 'Status PMC'];
    const esc = (v) => {
      const s = v === null || v === undefined ? '' : String(v);
      const aman = /^[=+\-@]/.test(s) ? "'" + s : s; // cegah formula injection di Excel
      return /[",\n;]/.test(aman) ? '"' + aman.replace(/"/g, '""') + '"' : aman;
    };
    const baris = rows.map((r) => [r.kode, r.nama, r.phone_e164, r.ig_handle, r.kota,
      (r.minat || '').split(',').filter(Boolean).map((p) => Per.label(p)).join(' / ') || (r.minat_belum_tahu ? 'Belum tahu' : ''),
      Def.pax(r), S.label(S.PROGRAM, r.program), r.kota_start, S.label(S.SUMBER, r.sumber), S.label(S.KANAL, r.kanal), r.kampanye,
      r.suhu, r.stage_label, r.kontak_pertama_at, r.aktivitas_terakhir_at, r.tindak_lanjut_berikut_at, r.owner_nama, r.pmc_status].map(esc).join(','));
    await Lead.audit(req, 'ekspor_lead', 'lead', null, `${rows.length} baris; filter ${JSON.stringify(f)}`);
    res.setHeader('Content-Type', 'text/csv; charset=utf-8');
    res.setHeader('Content-Disposition', `attachment; filename="lead-${Def.ymd(new Date())}.csv"`);
    res.send('\uFEFF' + [kolom.join(','), ...baris].join('\n'));
  } catch (e) { next(e); }
};

exports.tambah = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.bukaLead(user)) return res.redirect('/');
    const kampanye = await Lead.kampanyeAktif();
    const lama = req.session.isianLead || {};
    delete req.session.isianLead;
    res.render('pages/lead/tambah', {
      title: 'Tambah Lead',
      preset: req.query.preset === 'visitor' ? 'visitor' : (req.query.mode === 'tempel' ? 'tempel' : 'cepat'),
      opsi: { sumber: S.SUMBER, kanal: S.KANAL, program: S.PROGRAM, kotaStart: S.KOTA_START, minat: opsiMinat(), hubungan: S.HUBUNGAN, kamar: S.KAMAR },
      kampanye,
      isian: lama,
      namaAdmin: user.nama,
    });
  } catch (e) { next(e); }
};

/** Halaman konflik duplikat (LEAD-22). Data disiapkan handler di sesi. */
exports.duplikat = async (req, res, next) => {
  try {
    const d = req.session.duplikat;
    if (!d) return res.redirect('/lead/tambah');
    const lead = await Lead.detail(d.leadId);
    if (!lead) return res.redirect('/lead/tambah');
    res.render('pages/lead/duplikat', {
      title: 'Lead sudah ada',
      d,
      lead: { ...lead, telTampil: Tel.tampil(lead.phone_e164) },
    });
  } catch (e) { next(e); }
};

/** Tautan penawaran yang masih berlaku untuk {link_penawaran}; tanpa itu variabelnya disorot, tidak terkirim. */
function linkPenawaran(daftar, hariIni) {
  const p = daftar.find((x) => Pen.HIDUP.includes(Pen.statusKini(x, hariIni)));
  return p ? `${(process.env.APP_URL || '').replace(/\/+$/, '')}/p/${p.token}` : null;
}

exports.detail = async (req, res, next) => {
  try {
    const user = req.session.user;
    const id = parseInt(req.params.id, 10);
    const lead = await Lead.detail(id);
    if (!lead) return res.status(404).render('404', { title: 'Lead tidak ditemukan' });
    const helpers = await Lead.helpers(id);
    if (!Lingkup.bolehLihat(user, lead, helpers.map((h) => h.user_id))) {
      return res.status(403).render('error', { title: 'Tidak diizinkan', message: 'Lead ini di luar lingkup Anda.' });
    }
    const [minat, anggota, timeline, langkah, stages, alasan, templates, ownerLog, leadLain, pengguna, jendela] = await Promise.all([
      Lead.minat(id), Lead.anggota(id), Kerja.timeline(id), Kerja.langkahUtama(id), Lead.stages(), Lead.alasanGagal(),
      Kerja.templates(), Lead.ownerLog(id), Lead.leadLainKontak(lead.kontak_id, id),
      Lingkup.bolehAlihkan(user, lead) ? Lead.penggunaSales(user) : [], Lead.setting('jendela_milik_hari', 14),
    ]);
    const bolehUbah = Lingkup.bolehUbah(user, lead);
    const bebas = Kep.bebas(lead, { jendelaHari: Number(jendela) });
    const penawaran = await Penawaran.byLead(id);
    const pengingat = await Kerja.pengingat(id);
    const terpilih = penawaran.find((p) => p.status === 'diterima');
    const tripId = terpilih ? terpilih.opsi[terpilih.opsi_dipilih || 0].trip.id : null;
    let tripPmc = [];
    if (bolehUbah && lead.sifat === 'buka' && PmcApi.aktif()) {
      const h = await PmcApi.paket(false).catch((e) => { console.error('[lead] paket:', e.message); return { data: [] }; });
      tripPmc = h.data.filter((t) => !t.sudah_berangkat && t.berangkat && (t.kursi.sisa > 0 || t.id === tripId)).map((t) => ({ id: t.id, nama: t.nama, berangkat: t.berangkat, sisa: t.kursi.sisa, dipilih: t.id === tripId }));
    }
    const now = new Date();
    res.render('pages/lead/detail', {
      title: lead.nama || lead.kode,
      lead: {
        ...lead,
        telTampil: Tel.tampil(lead.phone_e164),
        wa: lead.phone_e164 ? Tel.waDigits(lead.phone_e164) : null,
        pax: Def.pax(lead),
        sumberLabel: S.label(S.SUMBER, lead.sumber),
        kanalLabel: S.label(S.KANAL, lead.kanal),
        programLabel: S.label(S.PROGRAM, lead.program),
        minatLabel: minat.map((p) => Per.label(p, true)),
      },
      minat,
      anggota,
      helpers,
      timeline: timeline.map((a) => ({ ...a, jenisLabel: a.jenis === 'sistem' ? 'Sistem' : L.labelJenis(a.jenis) })),
      pengingat,
      langkah: langkah ? { ...langkah, jenisLabel: L.labelJenis(langkah.jenis), terlambat: new Date(String(langkah.jatuh_tempo_at).replace(' ', 'T')) < now } : null,
      stages, alasan, ownerLog, leadLain, pengguna,
      bolehUbah,
      bolehAlihkan: Lingkup.bolehAlihkan(user, lead),
      bebas,
      milikSaya: Number(lead.owner_id) === Number(user.id),
      adalahPembantu: helpers.some((h) => Number(h.user_id) === Number(user.id)),
      mintaLangkah: req.query.langkah === '1' && bolehUbah && lead.sifat === 'buka',
      opsi: { sumber: S.SUMBER, kanal: S.KANAL, program: S.PROGRAM, kotaStart: S.KOTA_START, minat: opsiMinat(), hubungan: S.HUBUNGAN, kamar: S.KAMAR, tipe: S.TIPE, suhu: S.SUHU, jenisLangkah: L.JENIS, pilihanLangkah: L.PILIHAN, jenisAktivitas: L.JENIS_AKTIVITAS, hasil: L.HASIL },
      klien: ({
        id: lead.id, nama: lead.nama, jk: lead.jenis_kelamin, wa: lead.phone_e164 ? Tel.waDigits(lead.phone_e164) : null,
        optOut: !!lead.opt_out_at, namaAdmin: user.nama,
        linkPenawaran: linkPenawaran(penawaran, Def.ymd(now)),
        templates: templates.map((t) => ({ id: t.id, nama: t.nama, tujuan: t.tujuan, isi: t.isi })),
        stage: lead.stage_kode,
      }),
      pmcClosingUrl: PmcUrl.closing(),
      pmcAktif: PmcApi.aktif(),
      tripPmc,
      penawaran: penawaran.map((p) => ({ ...p, status_: Pen.STATUS[Pen.statusKini(p, Def.ymd(now))], trip: p.opsi.map((o) => o.trip.nama).join(', ') })),
      hariIni: Def.ymd(now),
    });
  } catch (e) { next(e); }
};

// Kartu per kolom, dari aktivitas terbaru. Ratusan kartu sekaligus membuat gulir & seret tersendat.
const KARTU_KOLOM = 50;
exports.pipeline = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.bukaLead(user)) return res.redirect('/');
    const f = filterDari(req.query);
    if (!f.tab) f.tab = Lingkup.tabBawaan(user);
    if (f.tab !== 'saya' && !Lingkup.pemimpin(user)) f.tab = 'saya';
    const [stages, rows] = await Promise.all([Lead.stages(), Lead.papan(user, f)]);
    const kolom = stages.filter((s) => s.sifat === 'buka').map((s) => ({
      ...s,
      leads: rows.filter((r) => r.stage_id === s.id).map((r) => hiasBaris(r, user)),
    }));
    kolom.forEach((k) => {
      k.jumlah = k.leads.length;
      k.pax = k.leads.reduce((a, r) => a + r.pax, 0);
      k.terpotong = k.jumlah > KARTU_KOLOM;
      k.leads = k.leads.slice(0, KARTU_KOLOM);
    });
    res.render('pages/pipeline', {
      title: 'Pipeline',
      kolom,
      tujuanLain: stages.filter((s) => s.sifat !== 'buka'),
      f,
      pemimpin: Lingkup.pemimpin(user),
    });
  } catch (e) { next(e); }
};
