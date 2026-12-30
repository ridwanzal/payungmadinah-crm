'use strict';

// Analisa Minat Bulan, Kinerja, Papan Tim (PRD 08 §3–5, 04 §8).
const Analisa = require('../models/analisa.model');
const Lead = require('../models/lead.model');
const Kerja = require('../models/kerja.model');
const PmcApi = require('../models/pmcapi.model');
const CrmUser = require('../models/crmuser.model');
const Lingkup = require('../config/lingkup');
const Per = require('../config/periode');
const Def = require('../config/definisi');
const S = require('../config/sumber');
const Laporan = require('../models/laporan.model');
const Sasaran = require('../config/sasaran');

/** Pilihan filter sales: pemimpin → timnya, staff → diri sendiri, viewer → tidak ada (agregat saja). */
async function pilihanSales(user) {
  if (Lingkup.pemimpin(user)) return Analisa.anggotaTim(user);
  return Lingkup.bukaLead(user) ? [{ id: user.id, nama: user.nama }] : [];
}

exports.minatBulan = async (req, res, next) => {
  try {
    const q = req.query;
    const sales = await pilihanSales(req.session.user);
    // Id di luar lingkup diabaikan, bukan dipakai menyaring.
    const dipilih = sales.find((p) => String(p.id) === String(q.owner || ''));
    const f = {
      owner: dipilih ? String(dipilih.id) : '',
      jendela: ['7', '30', '90', 'semua'].includes(q.jendela) ? q.jendela : 'semua',
      branch: q.branch || '', kota_start: q.kota_start || '', program: q.program || '',
      sumber: q.sumber || '', kanal: q.kanal || '', suhu: q.suhu || '',
    };
    if (f.jendela !== 'semua') {
      const d = new Date();
      d.setDate(d.getDate() - Number(f.jendela));
      f.dari = Def.ymd(d);
    }
    const mulai = q.mundur === '1' ? Per.tambah(Per.sekarang(), -6) : Per.sekarang();
    const periode = Per.daftar(mulai, q.mundur === '1' ? 24 : 18);
    const [{ rows, belumTahu }, cabang] = await Promise.all([Analisa.minatBulan(periode, f), Analisa.cabang()]);
    const peta = Object.fromEntries(rows.map((r) => [r.periode, r]));
    const kolom = periode.map((p) => {
      const r = peta[p] || {};
      const n = (k) => Number(r[k] || 0);
      return { periode: p, label: Per.label(p), lead: n('lead'), pax: n('pax'), panas: n('panas'), pax_panas: n('pax_panas'), penawaran: n('penawaran'), siap_daftar: n('siap_daftar'), pax_siap: n('pax_siap'), terdaftar: n('terdaftar'), acc: n('acc'), ditunda: n('ditunda') };
    });
    const maks = Math.max(1, ...kolom.map((k) => k.pax));
    kolom.forEach((k) => { k.tinggi = Math.round((k.pax / maks) * 100); });
    // Salin Ringkasan (COMM-07): bulan yang ada minatnya saja.
    const tgl = new Date();
    const ringkasan = `Rekap minat ${tgl.getDate()}/${tgl.getMonth() + 1}${dipilih ? ` (${dipilih.nama})` : ''}: ` + (kolom.filter((k) => k.lead).map((k) => `${k.label} · ${k.lead} lead (${k.pax} pax${k.panas ? ', ' + k.panas + ' panas' : ''})`).join(' · ') || 'belum ada lead');
    const terisi = Object.entries(f).filter(([, v]) => v);
    const qs = new URLSearchParams(terisi.filter(([k]) => k !== 'dari')).toString();
    // Tautan sel membawa semua saringan supaya jumlah di daftar Lead sama dengan selnya (RPT-04).
    const qsLead = new URLSearchParams([['tab', 'tim'], ...terisi.filter(([k]) => k !== 'jendela')]).toString();
    res.render('pages/analisa/minat-bulan', {
      title: 'Analisa Minat Bulan',
      kolom, belumTahu, f, cabang, sales, dipilih, qs, qsLead,
      bukaLead: Lingkup.bukaLead(req.session.user),
      ringkasan: ringkasan + (Number(belumTahu.lead) ? ` · Belum tahu · ${belumTahu.lead} lead (${belumTahu.pax} pax)` : ''),
      opsi: { sumber: S.SUMBER, kanal: S.KANAL, program: S.PROGRAM, kotaStart: S.KOTA_START, suhu: S.SUHU },
      mundur: q.mundur === '1',
    });
  } catch (e) { next(e); }
};

function rentang(q) {
  const p = Def.periodeTarget();
  const sah = (s) => /^\d{4}-\d{2}-\d{2}$/.test(s || '');
  const dari = sah(q.dari) ? q.dari : p.dari;
  const sampai = sah(q.sampai) ? q.sampai : p.sampai;
  return { dari, sampai, periode: p };
}

exports.kinerja = async (req, res, next) => {
  try {
    const user = req.session.user;
    const { dari, sampai, periode } = rentang(req.query);
    const pemimpin = Lingkup.pemimpin(user) || user.peran === 'viewer';
    const ids = pemimpin ? await Analisa.idTim(user) : [user.id];
    const owner = Lingkup.lihatSemua(user) || user.peran === 'viewer' ? null : ids;
    const [rows, respon, funnel, alasan, sk, sasaranMentah] = await Promise.all([
      Analisa.kinerja(dari + ' 00:00:00', sampai + ' 23:59:59', ids),
      Analisa.respon(dari + ' 00:00:00', sampai + ' 23:59:59', ids),
      Analisa.funnel(dari + ' 00:00:00', sampai + ' 23:59:59', owner),
      Analisa.alasanGagal(dari + ' 00:00:00', sampai + ' 23:59:59', owner),
      Analisa.sumberKanal(dari + ' 00:00:00', sampai + ' 23:59:59', owner),
      Laporan.sasaran(owner, dari, sampai),
    ]);
    const sasaran = Sasaran.indikator(sasaranMentah);
    const per = {};
    respon.forEach((r) => { (per[r.owner_id] = per[r.owner_id] || []).push(Number(r.menit)); });
    const baris = rows.map((r) => ({
      ...r,
      respon: Def.durasi(Def.median(per[r.id] || [])),
      tepat: r.tugas_selesai ? Math.round((r.tugas_tepat / r.tugas_selesai) * 100) + '%' : '–',
      saya: Number(r.id) === Number(user.id),
    }));
    const total = baris.reduce((a, r) => { for (const k of ['lead_baru', 'terbuka', 'tanpa_langkah', 'terlambat', 'terlambat2', 'aktivitas', 'terdaftar', 'acc', 'gagal']) a[k] = (a[k] || 0) + Number(r[k]); return a; }, {});
    const funnelBuka = funnel.rows.filter((s) => s.sifat === 'buka' || s.sifat === 'menang');
    // Funnel kumulatif: lead yang kini di tahap ≥ x (ditunda/gagal tak dihitung maju).
    let kum = 0;
    const tahapKum = [...funnelBuka].reverse().map((s) => { kum += Number(s.n); return { ...s, kum }; }).reverse();
    const awal = tahapKum.length ? tahapKum[0].kum : 0;
    tahapKum.forEach((s) => { s.persen = awal ? Math.round((s.kum / awal) * 100) : 0; });
    const maksAlasan = Math.max(1, ...alasan.map((a) => a.n));
    res.render('pages/analisa/kinerja', {
      title: 'Kinerja',
      sasaran,
      baris, total, dari, sampai, periode,
      pemimpin,
      funnel: tahapKum, accFunnel: funnel.acc,
      gagalTotal: funnel.rows.filter((s) => s.sifat === 'gagal').reduce((a, s) => a + Number(s.n), 0),
      tundaTotal: funnel.rows.filter((s) => s.sifat === 'tunda').reduce((a, s) => a + Number(s.n), 0),
      alasan: alasan.map((a) => ({ ...a, lebar: Math.round((a.n / maksAlasan) * 100) })),
      sumberKanal: sk.map((r) => ({ ...r, sumberLabel: S.label(S.SUMBER, r.sumber), kanalLabel: S.label(S.KANAL, r.kanal) })),
    });
  } catch (e) { next(e); }
};

/** Papan Tim + Lead terbengkalai (PIPE-50/51). */
exports.tim = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.pemimpin(user)) return res.redirect('/analisa/kinerja');
    const ids = await Analisa.idTim(user);
    const { dari, sampai } = rentang({});
    const dua = new Date(); dua.setDate(dua.getDate() - 2);
    // Closing resmi dari PMC. PMC tak terjangkau = kolomnya tidak tampil, papan tetap jalan.
    const kinerjaPmc = PmcApi.aktif()
      ? PmcApi.kinerjaTim(user.id).catch((e) => { console.error('[papan tim]', e.message); return null; })
      : undefined;
    const [tanpa, pengguna, jendela, tugas, baru, semua, sengketa, k] = await Promise.all([
      Kerja.tanpaLangkah(ids), Lead.penggunaSales(user), Lead.setting('jendela_milik_hari', 14),
      Kerja.tugasTerbuka(ids, Def.ymd(new Date()) + ' 23:59:59'), Kerja.perluDibalas(ids),
      Analisa.kinerja(dari + ' 00:00:00', sampai + ' 23:59:59', ids),
      Kerja.sengketaTerbuka(Lingkup.lihatSemua(user) ? null : ids), kinerjaPmc,
    ]);
    const terbengkalai = tugas.filter((t) => new Date(String(t.jatuh_tempo_at).replace(' ', 'T')) < dua);
    const basi = baru.filter((b) => (Date.now() - new Date(String(b.kontak_pertama_at).replace(' ', 'T'))) > 60 * 60000);
    // CSO memantau tim; barisnya hanya tampil bila ia memegang lead sendiri.
    const kin = semua.filter((r) => r.peran !== 'cso' || Number(r.terbuka) || Number(r.lead_baru))
      .sort((a, b) => String(a.branch_kota || '').localeCompare(String(b.branch_kota || '')) || (a.level_order ?? 99) - (b.level_order ?? 99) || a.nama.localeCompare(b.nama));
    const ringkas = { anggota: kin.length };
    for (const k of ['terbuka', 'lead_baru', 'terlambat', 'tanpa_langkah']) ringkas[k] = kin.reduce((a, r) => a + Number(r[k]), 0);
    let pmc = null;
    if (k) {
      const per = new Map(k.anggota.map((a) => [a.user_id, a]));
      kin.forEach((r) => { r.pmc = per.get(Number(r.id)) || null; });
      pmc = { periode: k.periode, jamaah: k.anggota.reduce((a, r) => a + r.jamaah_acc, 0) };
    } else if (k === null) pmc = { galat: true };
    res.render('pages/analisa/tim', {
      title: 'Papan Tim',
      sengketa,
      kin, ringkas, pmc,
      sinkronAt: await CrmUser.sinkronTerakhir(),
      tanpa, basi,
      // Dua daftar lain sudah dibatasi 100 di kueri; ribuan baris di sini membuat gulir tersendat.
      terbengkalai: terbengkalai.slice(0, 100), jumlahTerbengkalai: terbengkalai.length, sisaTerbengkalai: Math.max(0, terbengkalai.length - 100),
      pengguna: pengguna.filter((p) => ids.includes(p.id)),
      jendela,
    });
  } catch (e) { next(e); }
};

/** Draf Laporan Harian (PRD 08 §6, G6): admin menyalin angka ini ke laporan harian PMC. */
exports.laporanHarian = async (req, res, next) => {
  try {
    const user = req.session.user;
    const tgl = /^\d{4}-\d{2}-\d{2}$/.test(req.query.tgl || '') ? req.query.tgl : Def.ymd(new Date());
    let pilihan = [];
    let adminId = user.id;
    if (Lingkup.pemimpin(user)) {
      pilihan = await Analisa.anggotaTim(user);
      const minta = Number(req.query.admin);
      if (minta && pilihan.some((p) => p.id === minta)) adminId = minta;
      else if (Lingkup.bacaSaja(user) && pilihan.length) adminId = pilihan[0].id; // CEO tak punya laporan sendiri
    }
    const admin = adminId === user.id ? user : await Lead.userById(adminId);
    const h = await Laporan.harian(adminId, tgl);
    const lbl = (sb, kn) => `${S.label(S.SUMBER, sb)} · ${S.label(S.KANAL, kn)}`;
    h.asal = h.asal.map((r) => ({ ...r, label: lbl(r.sumber, r.kanal) }));
    res.render('pages/analisa/laporan-harian', {
      title: 'Laporan Harian',
      tgl, h, pilihan, adminId, admin,
      teks: Sasaran.teksLaporan(admin ? admin.nama : '', tgl, h, lbl),
    });
  } catch (e) { next(e); }
};

/** Putus sengketa minta-alih (OWN-20): tetap / alih / pemilik + pembantu. */
exports.putusSengketa = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.pemimpin(user)) return res.status(403).render('error', { message: 'Hanya SPV/Manager/CSO.' });
    const g = await Kerja.sengketaById(Number(req.params.id));
    const keputusan = ['tetap', 'alih', 'pemilik_plus_pembantu'].includes(req.body.keputusan) ? req.body.keputusan : null;
    if (!g || g.status !== 'terbuka' || !keputusan) { req.session.pesan = { jenis: 'galat', teks: 'Sengketa tidak ditemukan atau keputusan tidak sah.' }; return res.redirect('/analisa/tim'); }
    const lead = await Lead.detail(g.lead_id);
    if (!lead || !Lingkup.bolehAlihkan(user, lead)) return res.status(403).render('error', { message: 'Di luar lingkup Anda.' });
    const catatan = String(req.body.catatan || '').trim().slice(0, 255);
    await Kerja.putusSengketa(g.id, keputusan, user.id, catatan);
    const pemohon = await Lead.userById(g.pemohon_id);
    const nama = pemohon ? pemohon.nama : 'pemohon';
    if (keputusan === 'alih') {
      await Lead.gantiPemilik(lead.id, lead.owner_id, g.pemohon_id, 'sengketa', catatan || g.alasan, user.id);
      await Kerja.sistem(lead.id, `Sengketa diputus ${user.nama}: lead dialihkan ke ${nama}`, user.id);
    } else if (keputusan === 'pemilik_plus_pembantu') {
      await Lead.tambahHelper(lead.id, g.pemohon_id, 'Pembantu (putusan sengketa)');
      await Kerja.sistem(lead.id, `Sengketa diputus ${user.nama}: pemilik tetap, ${nama} jadi pembantu`, user.id);
    } else {
      await Kerja.sistem(lead.id, `Sengketa diputus ${user.nama}: pemilik tetap`, user.id);
    }
    await Lead.audit(req, 'sengketa_putus', 'lead', lead.id, keputusan);
    require('../services/email.notifikasi').alihDiputus(lead, g, keputusan, user, catatan);
    req.session.pesan = { jenis: 'sukses', teks: `Sengketa ${lead.kode} diputus.` };
    return res.redirect('/analisa/tim');
  } catch (e) { next(e); }
};
