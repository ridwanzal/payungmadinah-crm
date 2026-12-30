'use strict';

// "Hari Ini" — layar pertama (PRD 04 §5).
const Kerja = require('../models/kerja.model');
const Analisa = require('../models/analisa.model');
const Lingkup = require('../config/lingkup');
const Tel = require('../config/telepon');
const Per = require('../config/periode');
const Def = require('../config/definisi');
const L = require('../config/langkah');

function hias(r) {
  const minat = r.minat ? r.minat.split(',') : [];
  return {
    ...r,
    minatLabel: minat.length ? minat.map((p) => Per.label(p)).join(', ') : (r.minat_belum_tahu ? 'Belum tahu' : ''),
    pax: Def.pax(r),
    telTampil: Tel.tampil(r.phone_e164),
    jenisLabel: r.jenis ? L.labelJenis(r.jenis) : '',
    jam: r.jatuh_tempo_at && !r.hanya_tanggal ? String(r.jatuh_tempo_at).slice(11, 16) : '',
    tanggal: r.jatuh_tempo_at ? String(r.jatuh_tempo_at).slice(0, 10) : '',
  };
}

exports.hariIni = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.bukaLead(user)) return res.redirect('/analisa/minat-bulan');
    if (Lingkup.bacaSaja(user)) return res.redirect('/analisa/tim');
    const tim = req.query.tim === '1' && Lingkup.pemimpin(user);
    const ids = tim ? await Analisa.idTim(user) : [user.id];
    const now = new Date();
    const hariIni = Def.ymd(now);
    const [tugas, baru, tanpa, tunda] = await Promise.all([
      Kerja.tugasTerbuka(ids, hariIni + ' 23:59:59'),
      Kerja.perluDibalas(ids),
      Kerja.tanpaLangkah(ids),
      Kerja.ditundaJatuh(ids),
    ]);
    const terlambat = [];
    const hari = [];
    for (const t of tugas) {
      const due = String(t.jatuh_tempo_at);
      const lewat = t.hanya_tanggal ? due.slice(0, 10) < hariIni : new Date(due.replace(' ', 'T')) < now;
      (lewat ? terlambat : hari).push(hias({ ...t, lewat }));
    }
    const periode = Def.periodeTarget(now);
    res.render('pages/hari-ini', {
      title: 'Hari Ini',
      tim,
      pemimpin: Lingkup.pemimpin(user),
      sapa: (user.nama || '').split(' ')[0],
      baru: baru.map(hias),
      terlambat,
      hari,
      tanpa,
      tunda,
      hitung: { baru: baru.length, terlambat: terlambat.length, hari: hari.length, tanpa: tanpa.length },
      periode,
      opsi: { pilihanLangkah: L.PILIHAN, jenisLangkah: L.JENIS, jenisAktivitas: L.JENIS_AKTIVITAS, hasil: L.HASIL },
    });
  } catch (e) { next(e); }
};
