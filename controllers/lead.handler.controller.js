'use strict';

// Mutasi lead (POST). Setiap perubahan menulis timeline (PRD 04 PIPE-03/14).
const Lead = require('../models/lead.model');
const Kerja = require('../models/kerja.model');
const Kabar = require('../models/kabarpmc.model');
const PmcApi = require('../models/pmcapi.model');
const Lingkup = require('../config/lingkup');
const Kep = require('../config/kepemilikan');
const Input = require('../config/leadinput');
const L = require('../config/langkah');
const Tahap = require('../config/tahap');
const Tel = require('../config/telepon');
const Per = require('../config/periode');
const S = require('../config/sumber');
const TempelChat = require('../config/tempelchat');
const Respon = require('../config/responchat');
const Notif = require('../services/email.notifikasi');

const pesan = (req, jenis, teks) => { req.session.pesan = { jenis, teks }; };
const teks = (v, max) => { const s = String(v == null ? '' : v).trim(); return s ? s.slice(0, max || 255) : null; };
const json = (req) => (req.get('accept') || '').includes('application/json');

function kembali(req, res, id, extra) {
  return res.redirect(`/lead/${id}${extra || ''}`);
}

/** Muat lead + cek hak ubah. Mengembalikan null bila sudah dijawab. */
async function muat(req, res, { ubah = true } = {}) {
  const id = parseInt(req.params.id, 10);
  const lead = await Lead.detail(id);
  if (!lead) { res.status(404).render('404', { title: 'Lead tidak ditemukan' }); return null; }
  const user = req.session.user;
  if (ubah ? !Lingkup.bolehUbah(user, lead) : !Lingkup.bolehLihat(user, lead, (await Lead.helpers(id)).map((h) => h.user_id))) {
    if (json(req)) res.status(403).json({ success: false, message: 'Anda tidak berhak mengubah lead ini.' });
    else { pesan(req, 'galat', 'Anda tidak berhak mengubah lead ini.'); kembali(req, res, id); }
    return null;
  }
  return lead;
}

/** Baca langkah berikut dari body: langkah_pilihan, langkah_tanggal, langkah_jam, langkah_jenis, langkah_judul. */
function bacaLangkah(body) {
  const due = L.jatuhTempo(body.langkah_pilihan, { tanggal: body.langkah_tanggal, jam: body.langkah_jam });
  if (!due) return null;
  return { jenis: L.adaJenis(body.langkah_jenis) ? body.langkah_jenis : 'chat_wa', judul: teks(body.langkah_judul, 255), at: due.at, hanyaTanggal: due.hanyaTanggal };
}

// ---------------------------------------------------------------- buat
exports.buat = async (req, res, next) => {
  try {
    const user = req.session.user;
    if (!Lingkup.bukaLead(user)) return res.redirect('/');
    const d = Input.baca(req.body);
    if (d.galat.length) {
      pesan(req, 'galat', d.galat.join(' '));
      req.session.isianLead = req.body;
      return res.redirect('/lead/tambah' + (req.body.preset ? '?preset=' + encodeURIComponent(req.body.preset) : ''));
    }
    // Kampanye terdaftar menetapkan sumber/kanal (COMM-09/10).
    if (d.lead.kampanye) {
      const k = await Lead.kampanyeByKode(d.lead.kampanye);
      if (k) { d.lead.sumber = k.sumber; d.lead.kanal = k.kanal; }
    }
    if (!d.lead.kontak_pertama_at) d.lead.kontak_pertama_at = L.ymdhm(new Date());

    // Duplikat (LEAD-22).
    const kontak = d.kontak.phone_e164 ? await Lead.kontakByPhone(d.kontak.phone_e164) : await Lead.kontakByIg(d.kontak.ig_handle);
    if (kontak) {
      d.kontak.id = kontak.id;
      const terbuka = await Lead.leadTerbukaByKontak(kontak.id);
      const jendela = Number(await Lead.setting('jendela_milik_hari', 14));
      const kep = Kep.keputusanDuplikat(terbuka, user.id, { jendelaHari: jendela });
      if (kep === 'milik_saya') {
        const isi = ['Chat masuk lagi (dicatat ulang).', d.minat.length ? 'Minat: ' + d.minat.map((p) => Per.label(p)).join(', ') : '', d.lead.catatan || '', d.aktivitasAwal ? d.aktivitasAwal.isi : '']
          .filter(Boolean).join('\n');
        await Kerja.catat(terbuka.id, { jenis: d.aktivitasAwal ? d.aktivitasAwal.jenis : 'catatan', arah: 'masuk', isi, sumber: d.aktivitasAwal ? d.aktivitasAwal.sumber : 'manual' }, user.id);
        if (d.minat.length) {
          const lama = await Lead.minat(terbuka.id);
          await Lead.gantiMinat(terbuka.id, Array.from(new Set([...lama, ...d.minat])).sort());
        }
        await Lead.sentuh(terbuka.id);
        if (terbuka.sifat === 'tunda') {
          pesan(req, 'info', `Nomor ini lead Anda yang sedang Ditunda (${terbuka.kode}). Info baru ditambahkan ke timeline. Pindahkan tahapnya bila calon jamaah siap lanjut.`);
          return kembali(req, res, terbuka.id, '#tahap');
        }
        pesan(req, 'info', `Nomor ini sudah jadi lead Anda (${terbuka.kode}). Info baru ditambahkan ke timeline.`);
        return kembali(req, res, terbuka.id, '?langkah=1');
      }
      if (kep === 'dilindungi' || kep === 'bebas') {
        req.session.duplikat = { leadId: terbuka.id, keputusan: kep, owner: terbuka.owner_nama, terakhir: terbuka.aktivitas_terakhir_at, catatan: [d.lead.catatan, d.aktivitasAwal && d.aktivitasAwal.isi].filter(Boolean).join('\n').slice(0, 4000) };
        return res.redirect('/lead/duplikat');
      }
      if (await Lead.adaLeadLama(kontak.id) && d.lead.tipe === 'individu') d.lead.tipe = 'repeat';
    }

    const hasil = await Lead.buat(d, user);
    await Lead.audit(req, 'lead_buat', 'lead', hasil.id, hasil.kode);
    // Chat tempel yang sudah berisi balasan admin → respon pertama dari cap waktunya, tahap Dihubungi.
    if (d.aktivitasAwal && d.aktivitasAwal.sumber === 'tempel') {
      const r = Respon.hitung(TempelChat.bacaBaris(d.aktivitasAwal.isi), { namaAdmin: user.nama });
      if (r.pertamaMasuk && r.pertamaMasuk < String(d.lead.kontak_pertama_at || '9999')) await Lead.ubah(hasil.id, { kontak_pertama_at: r.pertamaMasuk });
      if (r.balasanPertama) {
        const baru = await Lead.stageByKode('baru');
        const st = await Lead.stageByKode('dihubungi');
        await Lead.ubah(hasil.id, { respon_pertama_at: r.balasanPertama, stage_id: st.id });
        await Kerja.catatTahap(hasil.id, baru.id, st.id, user.id);
        await Kerja.sistem(hasil.id, `Tahap: Baru → Dihubungi (dibalas ${r.menit} mnt setelah chat masuk, dari chat tempel)`, user.id);
      }
    }
    pesan(req, 'sukses', `Lead ${hasil.kode} tersimpan. Tentukan langkah berikutnya.`);
    return kembali(req, res, hasil.id, '?langkah=1');
  } catch (e) { next(e); }
};

/** Dari halaman duplikat: catat sebagai pembantu / minta alih / ambil alih (lead bebas). */
exports.duplikatAksi = async (req, res, next) => {
  try {
    const user = req.session.user;
    const d = req.session.duplikat;
    if (!d) return res.redirect('/lead');
    delete req.session.duplikat;
    const lead = await Lead.detail(d.leadId);
    if (!lead) return res.redirect('/lead');
    const aksi = req.body.aksi;
    if (aksi === 'pembantu') {
      await Lead.tambahHelper(lead.id, user.id, 'Melayani chat yang sama');
      await Kerja.catat(lead.id, { jenis: 'chat_wa', arah: 'masuk', isi: `${user.nama} juga melayani kontak ini (pembantu).${d.catatan ? '\n' + d.catatan : ''}` }, user.id);
      pesan(req, 'sukses', 'Anda tercatat sebagai pembantu di lead ini.');
      return kembali(req, res, lead.id);
    }
    if (aksi === 'minta_alih') {
      const alasan = teks(req.body.alasan, 255) || '(tanpa alasan)';
      await Kerja.sistem(lead.id, `MINTA ALIH dari ${user.nama}: ${alasan}`, user.id);
      await Lead.tambahHelper(lead.id, user.id, 'Minta alih: ' + alasan);
      const sengketaId = await Kerja.bukaSengketa(lead.id, user.id, alasan);
      Notif.alihDiminta(lead, sengketaId, user, alasan);
      await Lead.audit(req, 'minta_alih', 'lead', lead.id, alasan);
      pesan(req, 'info', 'Permintaan alih tercatat di timeline lead. Pemilik dan SPV dapat memutuskannya.');
      return kembali(req, res, lead.id);
    }
    if (aksi === 'ambil') {
      const jendela = Number(await Lead.setting('jendela_milik_hari', 14));
      if (!Kep.bebas(lead, { jendelaHari: jendela })) { pesan(req, 'galat', 'Lead ini masih dilindungi pemiliknya.'); return kembali(req, res, lead.id); }
      await Lead.gantiPemilik(lead.id, lead.owner_id, user.id, 'klaim', 'Lead bebas diambil alih', user.id);
      await Kerja.sistem(lead.id, `Diambil alih oleh ${user.nama} (lead bebas)${d.catatan ? '\n' + d.catatan : ''}`, user.id);
      pesan(req, 'sukses', 'Lead berhasil diambil alih.');
      return kembali(req, res, lead.id, '?langkah=1');
    }
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

// ---------------------------------------------------------------- log aktivitas + langkah
exports.log = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const user = req.session.user;
    const jenisDef = L.JENIS_AKTIVITAS.find((j) => j.key === req.body.jenis);
    if (!jenisDef) { pesan(req, 'galat', 'Pilih jenis aktivitas.'); return kembali(req, res, lead.id); }
    const hasil = L.HASIL.includes(req.body.hasil) ? req.body.hasil : null;
    const langkah = bacaLangkah(req.body);
    const tunda = req.body.langkah_pilihan === 'tunda';
    if (lead.sifat === 'buka' && !langkah && !tunda) {
      pesan(req, 'galat', 'Tentukan langkah berikutnya (atau pindahkan ke Ditunda/Gagal).');
      return kembali(req, res, lead.id);
    }
    // Tempel chat di log (mode manual): cap waktu WhatsApp dipakai untuk waktu aktivitas & respon pertama (G5).
    const chat = teks(req.body.chat, 20000);
    const pesanChat = chat ? TempelChat.bacaBaris(chat) : [];
    const r = Respon.hitung(pesanChat, { namaAdmin: user.nama });
    const isi = [teks(req.body.isi, 4000), chat].filter(Boolean).join('\n\n');
    await Kerja.catat(lead.id, { jenis: jenisDef.key, arah: jenisDef.keluar ? 'keluar' : (chat ? 'masuk' : '-'), hasil, isi, terjadi_at: r.terakhir || null, sumber: chat ? 'tempel' : 'manual' }, user.id);
    const ubah = {};
    if (S.SUHU.includes(req.body.suhu)) ubah.suhu = req.body.suhu;
    // PIPE-13: aktivitas keluar pertama → respon pertama + Dihubungi. Dari chat tempel: cap waktu balasan.
    const dibalas = jenisDef.keluar || !!r.balasanPertama;
    if (dibalas && !lead.respon_pertama_at) ubah.respon_pertama_at = r.balasanPertama || L.ymdhm(new Date());
    if (r.pertamaMasuk && r.pertamaMasuk < String(lead.kontak_pertama_at)) ubah.kontak_pertama_at = r.pertamaMasuk;
    // Balasan dari chat tempel tak boleh mendahului kontak pertama (data tak konsisten → pakai sekarang).
    if (ubah.respon_pertama_at && ubah.respon_pertama_at < (ubah.kontak_pertama_at || String(lead.kontak_pertama_at))) ubah.respon_pertama_at = L.ymdhm(new Date());
    if (dibalas && lead.stage_kode === 'baru') {
      const st = await Lead.stageByKode('dihubungi');
      ubah.stage_id = st.id;
      await Kerja.sistem(lead.id, 'Tahap: Baru → Dihubungi', user.id);
      await Kerja.catatTahap(lead.id, lead.stage_id, st.id, user.id);
    }
    await Lead.ubah(lead.id, ubah);
    await Lead.sentuh(lead.id);
    if (langkah) {
      await Kerja.tutupLangkahUtama(lead.id, 'selesai');
      await Kerja.tutupPengingat(lead.id);
      await Kerja.setLangkah(lead.id, lead.owner_id, langkah, user.id);
    }
    if (json(req)) return res.json({ success: true });
    pesan(req, 'sukses', 'Aktivitas tercatat.');
    if (tunda) return kembali(req, res, lead.id, '#tahap');
    return res.redirect(req.body.kembali === 'hariini' ? '/' : `/lead/${lead.id}`);
  } catch (e) { next(e); }
};

exports.langkah = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const langkah = bacaLangkah(req.body);
    if (!langkah) { pesan(req, 'galat', 'Tanggal langkah berikut belum valid.'); return kembali(req, res, lead.id); }
    const tugasId = parseInt(req.body.task_id, 10);
    if (tugasId && await Kerja.tundaPengingat(tugasId, lead.id, langkah, req.session.user.id)) {
      pesan(req, 'sukses', 'Pengingat ditunda.');
      return res.redirect(req.body.kembali === 'hariini' ? '/' : `/lead/${lead.id}`);
    }
    const lama = await Kerja.langkahUtama(lead.id);
    await Kerja.setLangkah(lead.id, lead.owner_id, langkah, req.session.user.id);
    if (lama && req.body.alasan === 'tunda') await Kerja.sistem(lead.id, `Tindak lanjut ditunda ke ${langkah.at.slice(0, 16)}`, req.session.user.id);
    pesan(req, 'sukses', 'Langkah berikut disimpan.');
    return res.redirect(req.body.kembali === 'hariini' ? '/' : `/lead/${lead.id}`);
  } catch (e) { next(e); }
};

// ---------------------------------------------------------------- tahap
exports.tahap = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const user = req.session.user;
    const stage = await Lead.stageByKode(String(req.body.stage || ''));
    const gagal = (m) => {
      if (json(req)) return res.status(422).json({ success: false, message: m, perluForm: true });
      pesan(req, 'galat', m); return kembali(req, res, lead.id, '#tahap');
    };
    if (!stage || !stage.aktif) return gagal('Tahap tidak dikenal.');
    if (stage.id === lead.stage_id) return json(req) ? res.json({ success: true }) : kembali(req, res, lead.id);
    const alasan = req.body.alasan_gagal_id ? await Lead.alasanById(parseInt(req.body.alasan_gagal_id, 10)) : null;
    const err = Tahap.validasiMasuk(stage, { ...req.body, alasan_gagal_id: alasan && alasan.id, alasan_butuh_teks: alasan && alasan.butuh_teks }, lead);
    if (err) return gagal(err);
    if (stage.sifat === 'menang') return gagal('Gunakan tombol "Daftarkan ke PMC" untuk menandai Terdaftar.');

    const ubah = { stage_id: stage.id };
    if (stage.sifat === 'tunda') ubah.ditunda_sampai = req.body.ditunda_sampai;
    if (stage.sifat === 'gagal') { ubah.alasan_gagal_id = alasan.id; ubah.alasan_gagal_teks = teks(req.body.alasan_gagal_teks, 255); ubah.gagal_at = L.ymdhm(new Date()); }
    if (stage.sifat === 'buka') { ubah.gagal_at = null; ubah.ditunda_sampai = null; ubah.alasan_gagal_id = null; ubah.alasan_gagal_teks = null; }
    if (stage.sifat === 'buka' && lead.sifat === 'menang') { ubah.menang_at = null; ubah.pmc_status = null; ubah.pmc_closing_id = null; }
    await Lead.ubah(lead.id, ubah);
    const ket = stage.sifat === 'gagal' ? ` (${alasan.label}${ubah.alasan_gagal_teks ? ': ' + ubah.alasan_gagal_teks : ''})`
      : stage.sifat === 'tunda' ? ` sampai ${ubah.ditunda_sampai}` : '';
    await Kerja.sistem(lead.id, `Tahap: ${lead.stage_label} → ${stage.label}${ket}`, user.id);
    await Kerja.catatTahap(lead.id, lead.stage_id, stage.id, user.id);
    await Lead.sentuh(lead.id);

    if (stage.sifat !== 'buka') {
      await Kerja.tutupLangkahUtama(lead.id, 'dibatalkan');
      await Kerja.tutupPengingat(lead.id, 'dibatalkan');
      if (stage.sifat === 'tunda') {
        // Tugas reaktivasi: 30 hari sebelum tanggal tunda (minimal besok).
        const t = new Date(ubah.ditunda_sampai + 'T00:00:00');
        t.setDate(t.getDate() - 30);
        const besok = new Date(); besok.setDate(besok.getDate() + 1);
        const tgl = L.ymd(t < besok ? besok : t);
        await Kerja.setLangkah(lead.id, lead.owner_id, { jenis: 'chat_wa', judul: 'Reaktivasi lead ditunda', at: tgl + ' 23:59:00', hanyaTanggal: true }, user.id);
      }
    } else {
      // Langkah berikut: dari form, atau aturan bawaan tahap bila tidak ada tugas terbuka (papan).
      const langkah = bacaLangkah(req.body);
      if (langkah) {
        await Kerja.tutupLangkahUtama(lead.id, 'selesai');
        await Kerja.setLangkah(lead.id, lead.owner_id, langkah, user.id);
      } else if (!(await Kerja.langkahUtama(lead.id)) && stage.langkah_hari !== null) {
        const d = new Date(); d.setDate(d.getDate() + Number(stage.langkah_hari));
        await Kerja.setLangkah(lead.id, lead.owner_id, { jenis: 'chat_wa', judul: `Tindak lanjut (${stage.label})`, at: L.ymd(d) + ' 23:59:00', hanyaTanggal: true }, user.id);
      }
      if (lead.sifat !== 'buka') await Kerja.sistem(lead.id, 'Lead dibuka kembali', user.id);
    }
    if (json(req)) return res.json({ success: true });
    pesan(req, 'sukses', `Tahap diubah ke ${stage.label}.`);
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

/** Daftarkan ke PMC (mode manual, D-04/D-08): tandai Terdaftar + kode closing PMC. */
exports.daftarPmc = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const user = req.session.user;
    const kode = teks(req.body.pmc_closing_kode, 64);
    if (!kode) { pesan(req, 'galat', 'Isi kode/nomor closing dari PMC setelah Tambah Closing selesai.'); return kembali(req, res, lead.id, '#pmc'); }
    // Kode dicocokkan ke PMC: status & jamaahnya langsung ikut. PMC tak terjangkau → dicatat manual.
    if (PmcApi.aktif()) {
      try {
        const c = await Kabar.tautkanKode(lead, kode, user.id);
        if (!c) { pesan(req, 'galat', `Kode closing ${kode} tidak ditemukan di PMC. Periksa lagi kodenya.`); return kembali(req, res, lead.id, '#pmc'); }
        if (c.tolak) { pesan(req, 'galat', c.tolak); return kembali(req, res, lead.id, '#pmc'); }
        await Lead.audit(req, 'daftar_pmc', 'lead', lead.id, kode);
        pesan(req, 'sukses', `Closing ${kode} tertaut. Statusnya mengikuti PMC.`);
        return kembali(req, res, lead.id);
      } catch (e) { console.error('[daftar pmc]', e.message); }
    }
    const dipakai = await Kabar.pemakaiClosing(lead.id, { kode });
    if (dipakai && Number(dipakai.owner_id) !== Number(lead.owner_id)) {
      pesan(req, 'galat', `Closing ${kode} sudah dipakai lead ${dipakai.kode} milik sales lain.`);
      return kembali(req, res, lead.id, '#pmc');
    }
    const st = await Lead.stageByKode('terdaftar');
    await Lead.ubah(lead.id, { stage_id: st.id, pmc_closing_kode: kode, pmc_status: 'menunggu_acc', menang_at: L.ymdhm(new Date()), gagal_at: null });
    await Kerja.tutupLangkahUtama(lead.id, 'selesai');
    await Kerja.tutupPengingat(lead.id);
    await Kerja.sistem(lead.id, `Didaftarkan ke PMC · closing ${kode} · Menunggu ACC`, user.id);
    await Kerja.catatTahap(lead.id, lead.stage_id, st.id, user.id);
    await Lead.sentuh(lead.id);
    await Lead.audit(req, 'daftar_pmc', 'lead', lead.id, kode);
    pesan(req, 'sukses', 'Lead ditandai Terdaftar (Menunggu ACC).');
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

/** Status closing diisi manual hanya bila closingnya belum tertaut ke PMC. */
exports.statusPmc = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const user = req.session.user;
    const status = ['menunggu_acc', 'acc', 'ditolak'].includes(req.body.pmc_status) ? req.body.pmc_status : null;
    if (!status || lead.sifat !== 'menang' || lead.pmc_closing_id) return kembali(req, res, lead.id); // tertaut = status dari PMC
    if (status === 'ditolak') {
      const st = await Lead.stageByKode('siap_daftar');
      await Lead.ubah(lead.id, { stage_id: st.id, pmc_status: 'ditolak', menang_at: null });
      await Kerja.sistem(lead.id, `Closing ${lead.pmc_closing_kode || ''} DITOLAK di PMC — kembali ke Siap Daftar`, user.id);
      await Kerja.catatTahap(lead.id, lead.stage_id, st.id, user.id);
      const d = new Date();
      await Kerja.setLangkah(lead.id, lead.owner_id, { jenis: 'lainnya', judul: 'Perbaiki closing yang ditolak', at: L.ymd(d) + ' 23:59:00', hanyaTanggal: true }, user.id);
      Notif.closingDitolak(lead, 'ditolak', user.id);
    } else {
      await Lead.ubah(lead.id, { pmc_status: status });
      await Kerja.sistem(lead.id, `Status PMC: ${status === 'acc' ? 'ACC' : 'Menunggu ACC'}`, user.id);
    }
    await Lead.sentuh(lead.id);
    pesan(req, 'sukses', 'Status PMC diperbarui.');
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

// ---------------------------------------------------------------- ubah data
exports.ubah = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const user = req.session.user;
    const b = req.body;
    const kontak = {};
    if (b.nama !== undefined) kontak.nama = teks(b.nama, 128);
    if (b.kota !== undefined) kontak.kota = teks(b.kota, 64);
    if (b.email !== undefined) kontak.email = teks(b.email, 128);
    if (b.jenis_kelamin !== undefined) kontak.jenis_kelamin = ['L', 'P'].includes(b.jenis_kelamin) ? b.jenis_kelamin : null;
    if (b.ig_handle !== undefined) kontak.ig_handle = Input.handle(b.ig_handle);
    if (b.phone !== undefined && teks(b.phone)) {
      const p = Tel.normal(b.phone);
      if (!p) { pesan(req, 'galat', 'Nomor WA belum valid.'); return kembali(req, res, lead.id); }
      if (p !== lead.phone_e164) {
        const lain = await Lead.kontakByPhone(p);
        if (lain && lain.id !== lead.kontak_id) { pesan(req, 'galat', 'Nomor itu sudah dipakai kontak lain. Minta SPV menggabungkan.'); return kembali(req, res, lead.id); }
        kontak.phone_e164 = p;
      }
    }
    await Lead.ubahKontak(lead.kontak_id, kontak);

    const u = {};
    if (S.TIPE.includes(b.tipe)) u.tipe = b.tipe;
    if (b.program !== undefined) u.program = S.ada(S.PROGRAM, b.program) ? b.program : null;
    if (b.tipe_kamar !== undefined) u.tipe_kamar = S.KAMAR.includes(b.tipe_kamar) ? b.tipe_kamar : null;
    if (b.kota_start !== undefined) u.kota_start = S.ada(S.KOTA_START, b.kota_start) ? b.kota_start : null;
    for (const k of ['pax_dewasa', 'pax_anak', 'pax_bayi']) {
      if (b[k] !== undefined) { const n = parseInt(b[k], 10); if (Number.isFinite(n) && n >= 0 && n <= 500) u[k] = k === 'pax_dewasa' ? Math.max(1, n) : n; }
    }
    if (b.budget_min !== undefined) u.budget_min = Input.rupiah(b.budget_min);
    if (b.budget_max !== undefined) u.budget_max = Input.rupiah(b.budget_max);
    if (b.sumber && S.ada(S.SUMBER, b.sumber)) u.sumber = b.sumber;
    if (b.kanal && S.ada(S.KANAL, b.kanal)) u.kanal = b.kanal;
    if (b.organisasi !== undefined) u.organisasi = teks(b.organisasi, 128);
    if (b.catatan !== undefined) u.catatan = teks(b.catatan, 2000);
    if (b.form_minat === '1') {
      const minat = Input.minatDari(b);
      u.minat_belum_tahu = !minat.length && (b.minat_belum_tahu === '1' || b.minat_belum_tahu === 'on') ? 1 : 0;
      u.fleksibel = b.fleksibel === '1' || b.fleksibel === 'on' ? 1 : 0;
      await Lead.gantiMinat(lead.id, minat);
    }
    await Lead.ubah(lead.id, u);
    await Kerja.sistem(lead.id, 'Data lead diperbarui', user.id);
    pesan(req, 'sukses', 'Perubahan disimpan.');
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

exports.suhu = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const suhu = S.SUHU.includes(req.body.suhu) ? req.body.suhu : null;
    await Lead.ubah(lead.id, { suhu });
    await Kerja.sistem(lead.id, `Suhu: ${suhu || '–'}`, req.session.user.id);
    if (json(req)) return res.json({ success: true });
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

exports.anggotaTambah = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const nama = teks(req.body.nama, 128);
    if (!nama) return kembali(req, res, lead.id);
    await Lead.tambahAnggota(lead.id, { nama, hubungan: S.HUBUNGAN.includes(req.body.hubungan) ? req.body.hubungan : null, phone_e164: Tel.normal(req.body.phone) });
    const n = await Lead.jumlahAnggota(lead.id);
    const u = {};
    if (n > Number(lead.pax_dewasa) + Number(lead.pax_anak) + Number(lead.pax_bayi)) u.pax_dewasa = n - Number(lead.pax_anak) - Number(lead.pax_bayi);
    if (lead.tipe === 'individu') u.tipe = 'keluarga';
    await Lead.ubah(lead.id, u);
    return kembali(req, res, lead.id, '#anggota');
  } catch (e) { next(e); }
};
exports.anggotaHapus = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    await Lead.hapusAnggota(lead.id, parseInt(req.params.aid, 10));
    return kembali(req, res, lead.id, '#anggota');
  } catch (e) { next(e); }
};

// ---------------------------------------------------------------- kepemilikan
exports.ambil = async (req, res, next) => {
  try {
    const lead = await Lead.detail(parseInt(req.params.id, 10));
    if (!lead) return res.redirect('/lead');
    const user = req.session.user;
    const jendela = Number(await Lead.setting('jendela_milik_hari', 14));
    if (!Lingkup.bukaLead(user) || !Kep.bebas(lead, { jendelaHari: jendela })) {
      pesan(req, 'galat', 'Lead ini masih dilindungi pemiliknya.');
      return kembali(req, res, lead.id);
    }
    await Lead.gantiPemilik(lead.id, lead.owner_id, user.id, 'klaim', 'Lead bebas diambil alih', user.id);
    await Kerja.sistem(lead.id, `Diambil alih oleh ${user.nama} (lead bebas, sebelumnya ${lead.owner_nama || '-'})`, user.id);
    pesan(req, 'sukses', 'Lead berhasil diambil alih.');
    return kembali(req, res, lead.id, '?langkah=1');
  } catch (e) { next(e); }
};

exports.alih = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const user = req.session.user;
    const ke = parseInt(req.body.ke, 10);
    const target = ke ? await Lead.userById(ke) : null;
    if (!target || !target.aktif) { pesan(req, 'galat', 'Pilih admin tujuan.'); return kembali(req, res, lead.id); }
    if (target.id === lead.owner_id) return kembali(req, res, lead.id);
    const alasan = teks(req.body.alasan, 255);
    const sumber = Number(lead.owner_id) === Number(user.id) ? 'manual' : 'penugasan';
    await Lead.gantiPemilik(lead.id, lead.owner_id, target.id, sumber, alasan, user.id);
    if (req.body.jadikan_pembantu === '1' && lead.owner_id) await Lead.tambahHelper(lead.id, lead.owner_id, 'Pemilik sebelumnya');
    await Kerja.sistem(lead.id, `Pemilik: ${lead.owner_nama || '-'} → ${target.nama}${alasan ? ' (' + alasan + ')' : ''}`, user.id);
    await Lead.audit(req, 'lead_alih', 'lead', lead.id, `${lead.owner_id}→${target.id}`);
    Notif.leadDialihkan(lead, target, user, alasan);
    pesan(req, 'sukses', `Lead dialihkan ke ${target.nama}.`);
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

exports.mintaAlih = async (req, res, next) => {
  try {
    const lead = await Lead.detail(parseInt(req.params.id, 10));
    if (!lead) return res.redirect('/lead');
    const user = req.session.user;
    const alasan = teks(req.body.alasan, 255) || '(tanpa alasan)';
    if (Number(lead.owner_id) === Number(user.id)) return kembali(req, res, lead.id);
    await Lead.tambahHelper(lead.id, user.id, 'Minta alih: ' + alasan);
    const sengketaId = await Kerja.bukaSengketa(lead.id, user.id, alasan);
    Notif.alihDiminta(lead, sengketaId, user, alasan);
    await Kerja.sistem(lead.id, `MINTA ALIH dari ${user.nama}: ${alasan}`, user.id);
    pesan(req, 'info', 'Permintaan alih masuk antrean sengketa. SPV/CSO yang memutuskan di Papan Tim.');
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

// ---------------------------------------------------------------- WA & privasi
/** Catat pemakaian template (dipanggil saat tombol WhatsApp dibuka). */
exports.waPakai = async (req, res, next) => {
  try {
    const lead = await muat(req, res, { ubah: false });
    if (!lead) return;
    const tid = parseInt(req.body.template_id, 10);
    if (tid) await Kerja.pakaiTemplate(tid);
    if (lead.opt_out_at) await Lead.audit(req, 'wa_optout_override', 'lead', lead.id, teks(req.body.alasan, 255));
    return res.json({ success: true });
  } catch (e) { next(e); }
};

exports.optout = async (req, res, next) => {
  try {
    const lead = await muat(req, res);
    if (!lead) return;
    const aktif = req.body.aktif === '1';
    await Lead.ubahKontak(lead.kontak_id, aktif ? { opt_out_at: L.ymdhm(new Date()), opt_out_alasan: teks(req.body.alasan, 255) } : { opt_out_at: null, opt_out_alasan: null });
    await Kerja.sistem(lead.id, aktif ? 'Kontak minta tidak dihubungi (opt-out)' : 'Opt-out dicabut', req.session.user.id);
    return kembali(req, res, lead.id);
  } catch (e) { next(e); }
};

exports.hapus = async (req, res, next) => {
  try {
    const user = req.session.user;
    const lead = await Lead.detail(parseInt(req.params.id, 10));
    if (!lead) return res.redirect('/lead');
    if (!['cso', 'manager', 'admin'].includes(user.peran)) { pesan(req, 'galat', 'Hanya Manager/CSO yang bisa menghapus lead.'); return kembali(req, res, lead.id); }
    await Lead.hapus(lead.id);
    await Lead.audit(req, 'lead_hapus', 'lead', lead.id, lead.kode);
    pesan(req, 'sukses', `Lead ${lead.kode} dihapus.`);
    return res.redirect('/lead');
  } catch (e) { next(e); }
};
