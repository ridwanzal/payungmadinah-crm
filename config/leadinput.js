'use strict';
// Validasi & normalisasi isian lead dari form (Tambah Cepat / Tempel Chat / Lengkap). Murni.
const Tel = require('./telepon');
const Per = require('./periode');
const S = require('./sumber');

const arr = (v) => (Array.isArray(v) ? v : v === undefined || v === null || v === '' ? [] : [v]);
const teks = (v, max) => {
  const s = String(v == null ? '' : v).trim();
  return s ? s.slice(0, max || 255) : null;
};
const bulat = (v, min, max, bawaan) => {
  const n = parseInt(v, 10);
  if (!Number.isFinite(n)) return bawaan;
  return Math.min(Math.max(n, min), max);
};
/** "35.000.000" / "35jt" / "35" (juta) → rupiah. */
function rupiah(v) {
  const s = String(v == null ? '' : v).toLowerCase().replace(/\s/g, '');
  if (!s) return null;
  const jt = /jt|juta/.test(s);
  const n = Number(s.replace(/[^\d,]/g, '').replace(',', '.'));
  if (!Number.isFinite(n) || n <= 0) return null;
  if (jt || n < 1000) return Math.round(n * 1000000);
  return Math.round(n);
}
const handle = (v) => {
  const s = teks(v, 64);
  return s ? s.replace(/^@/, '').replace(/^https?:\/\/(www\.)?(instagram|tiktok)\.com\/@?/i, '').replace(/\/.*$/, '').toLowerCase() : null;
};

/** Bulan minat dari form: YYYY-MM, tidak lebih awal dari bulan ini, maks 24. */
function minatDari(body, ref) {
  const kini = Per.sekarang(ref);
  return Array.from(new Set(arr(body.minat_bulan).map(String).filter((p) => Per.sah(p) && p >= kini))).sort().slice(0, 24);
}

/**
 * baca(body, { ref }) → { galat: [..], kontak, lead, minat, anggota, aktivitasAwal }
 */
function baca(body, opsi) {
  const b = body || {};
  const o = opsi || {};
  const galat = [];
  const telMentah = teks(b.phone, 40);
  const phone = telMentah ? Tel.normal(telMentah) : null;
  const ig = handle(b.ig_handle);
  const tiktok = handle(b.tiktok_handle);
  if (telMentah && !phone) galat.push('Nomor WA belum valid.');
  if (!phone && !ig && !tiktok) galat.push('Isi nomor WA (atau handle Instagram/TikTok).');

  const sumber = teks(b.sumber, 16);
  const kanal = teks(b.kanal, 16);
  if (!sumber || !S.ada(S.SUMBER, sumber)) galat.push('Pilih sumber.');
  if (!kanal || !S.ada(S.KANAL, kanal)) galat.push('Pilih kanal.');

  const minat = minatDari(b, o.ref);
  const belumTahu = b.minat_belum_tahu === '1' || b.minat_belum_tahu === 'on' || b.minat_belum_tahu === true;

  const anggota = [];
  const an = arr(b.anggota_nama);
  const ah = arr(b.anggota_hubungan);
  an.forEach((n, i) => {
    const nama = teks(n, 128);
    if (nama) anggota.push({ nama, hubungan: S.HUBUNGAN.includes(ah[i]) ? ah[i] : null });
  });

  let tipe = S.TIPE.includes(b.tipe) ? b.tipe : null;
  if (!tipe) tipe = anggota.length ? 'keluarga' : 'individu';
  const paxDewasa = anggota.length ? Math.max(anggota.length, bulat(b.pax_dewasa, 1, 500, 1)) : bulat(b.pax_dewasa, 1, 500, 1);

  let kpa = null;
  if (/^\d{4}-\d{2}-\d{2}[ T]\d{2}:\d{2}/.test(b.kontak_pertama_at || '')) {
    kpa = String(b.kontak_pertama_at).replace('T', ' ').slice(0, 16) + ':00';
  }

  const bmin = rupiah(b.budget_min);
  const bmax = rupiah(b.budget_max);

  const lead = {
    tipe,
    suhu: S.SUHU.includes(b.suhu) ? b.suhu : null,
    program: S.ada(S.PROGRAM, b.program) ? b.program : null,
    tipe_kamar: S.KAMAR.includes(b.tipe_kamar) ? b.tipe_kamar : null,
    pax_dewasa: paxDewasa,
    pax_anak: bulat(b.pax_anak, 0, 100, 0),
    pax_bayi: bulat(b.pax_bayi, 0, 50, 0),
    kota_start: S.ada(S.KOTA_START, b.kota_start) ? b.kota_start : null,
    budget_min: bmin,
    budget_max: bmax && bmin && bmax < bmin ? bmin : bmax,
    minat_belum_tahu: !minat.length && belumTahu,
    fleksibel: b.fleksibel === '1' || b.fleksibel === 'on',
    sumber, kanal,
    kampanye: teks(b.kampanye, 32) ? teks(b.kampanye, 32).toUpperCase() : null,
    organisasi: teks(b.organisasi, 128),
    catatan: teks(b.catatan, 2000),
    kontak_pertama_at: kpa,
  };
  const jk = b.jenis_kelamin === 'L' || b.jenis_kelamin === 'P' ? b.jenis_kelamin : null;
  const kontak = { phone_e164: phone, ig_handle: ig, tiktok_handle: tiktok, nama: teks(b.nama, 128), kota: teks(b.kota, 64), email: teks(b.email, 128), jenis_kelamin: jk };

  const chat = teks(b.chat, 20000);
  let aktivitasAwal = null;
  if (chat) aktivitasAwal = { jenis: 'chat_wa', arah: 'masuk', isi: chat, sumber: 'tempel', terjadi_at: kpa };
  else if (kanal === 'visitor' && teks(b.hasil_kunjungan, 2000)) aktivitasAwal = { jenis: 'kunjungan', arah: 'masuk', isi: teks(b.hasil_kunjungan, 2000) };

  return { galat, kontak, lead, minat, anggota, aktivitasAwal };
}

module.exports = { baca, rupiah, minatDari, handle };
