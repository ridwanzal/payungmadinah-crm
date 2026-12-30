'use strict';

// Kebijakan email CRM: kategori, setelan, penerima. Murni, diuji.
// Hanya untuk pegawai dan hanya per kejadian: tak ada email ke jamaah, tak ada rekap massal (PRD 07 §6, 04 PIPE-30).
const { idContoh } = require('./logincontoh');

const KATEGORI = [
  { key: 'lead_dialihkan', label: 'Lead dialihkan', ket: 'Ke admin yang menerima lead dari orang lain.' },
  { key: 'alih_diminta', label: 'Permintaan alih lead', ket: 'Ke pemilik lead dan SPV cabangnya (atau CSO/Manager bila cabang tanpa SPV).' },
  { key: 'alih_diputus', label: 'Putusan permintaan alih', ket: 'Ke pemohon dan pemilik lead.' },
  { key: 'closing_ditolak', label: 'Closing ditolak', ket: 'Ke pemilik lead saat closing ditolak, dibatalkan, atau dihapus di PMC.' },
];
const adaKategori = (k) => KATEGORI.some((x) => x.key === k);

const angka = (v, bawaan) => { const n = parseInt(v, 10); return n > 0 ? n : bawaan; };

/** Setelan dari .env. siap=false: email tidak diantre sama sekali, supaya tak ada tumpukan basi yang terkirim belakangan. */
function setelan(env = process.env) {
  const produksi = env.NODE_ENV === 'production';
  const izin = String(env.MAIL_ALLOWLIST || '').split(',').map((s) => s.trim().toLowerCase()).filter(Boolean);
  let alasan = null;
  if (String(env.MAIL_ENABLED || 'true').trim().toLowerCase() === 'false') alasan = 'Dimatikan lewat MAIL_ENABLED.';
  else if (!env.MAIL_HOST || !env.MAIL_USER || !env.MAIL_PASS) alasan = 'MAIL_HOST, MAIL_USER, atau MAIL_PASS belum diisi.';
  // Database dev berisi alamat pegawai asli.
  else if (!produksi && !izin.length) alasan = 'Di luar produksi, MAIL_ALLOWLIST wajib diisi.';
  const port = angka(env.MAIL_PORT, 465);
  return {
    siap: !alasan, alasan, izin,
    host: env.MAIL_HOST, port, secure: env.MAIL_SECURE ? env.MAIL_SECURE === 'true' : port === 465,
    user: env.MAIL_USER, pass: env.MAIL_PASS,
    dariNama: env.MAIL_FROM_NAME || 'CRM Payung Madinah',
    dari: env.MAIL_FROM_ADDRESS || env.MAIL_USER,
    balas: env.MAIL_REPLY_TO || env.MAIL_FROM_ADDRESS || env.MAIL_USER,
    perMenit: angka(env.MAIL_RATE_PER_MIN, 6),
    perJam: angka(env.MAIL_MAX_PER_HOUR, 30),
    jedaTolakMenit: angka(env.MAIL_CIRCUIT_COOLDOWN_MIN, 60),
  };
}

/** Pengguna yang layak dikirimi: aktif, beralamat, bukan akun contoh, bukan pelakunya sendiri; tiap alamat sekali. */
function saringPenerima(users, pelakuId) {
  const sudah = new Set();
  return users.filter((u) => {
    const e = String((u && u.email) || '').trim().toLowerCase();
    if (!e || !Number(u.aktif) || idContoh(u.id) || Number(u.id) === Number(pelakuId) || sudah.has(e)) return false;
    sudah.add(e);
    return true;
  });
}

/** Percobaan ke-n gagal → tunggu 2, 4, 8 … menit (maks 30). */
const jedaUlang = (n) => Math.min(30, 2 ** n);

module.exports = { KATEGORI, adaKategori, setelan, saringPenerima, jedaUlang };
