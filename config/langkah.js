'use strict';
// Langkah berikut wajib (PRD 04 PIPE-10/11).
const JENIS = [
  { key: 'chat_wa', label: 'Chat WA' }, { key: 'telepon', label: 'Telepon' },
  { key: 'penawaran', label: 'Kirim penawaran' }, { key: 'kunjungan', label: 'Kunjungan' },
  { key: 'lainnya', label: 'Lainnya' },
];
const PILIHAN = [
  { key: 'nanti', label: 'Hari ini nanti' }, { key: 'besok', label: 'Besok' },
  { key: '3hari', label: '3 hari' }, { key: 'minggu', label: 'Minggu depan' },
  { key: 'tanggal', label: 'Pilih tanggal' },
];
const JENIS_AKTIVITAS = [
  { key: 'chat_wa', label: 'Chat WA', keluar: true }, { key: 'telepon', label: 'Telepon', keluar: true },
  { key: 'kunjungan', label: 'Kunjungan kantor', keluar: true }, { key: 'penawaran', label: 'Kirim penawaran', keluar: true },
  { key: 'brosur', label: 'Kirim brosur/flyer', keluar: true }, { key: 'video_call', label: 'Video call', keluar: true },
  { key: 'catatan', label: 'Catatan', keluar: false },
];
const HASIL = ['Dibalas', 'Tidak dibalas', 'Minta dihubungi lagi', 'Tertarik', 'Belum tertarik', 'Minta penawaran', 'Mau DP'];

const pad = (n) => String(n).padStart(2, '0');
function ymd(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}
function ymdhm(d) {
  return `${ymd(d)} ${pad(d.getHours())}:${pad(d.getMinutes())}:00`;
}

/**
 * jatuhTempo('besok', { tanggal, jam, ref }) → { at: 'YYYY-MM-DD HH:MM:SS', hanyaTanggal } | null
 * Tanggal saja disimpan pukul 23:59 supaya "terlambat" baru berlaku setelah harinya lewat.
 */
function jatuhTempo(pilihan, opsi) {
  const o = opsi || {};
  const ref = o.ref ? new Date(o.ref) : new Date();
  const d = new Date(ref);
  const jam = /^\d{2}:\d{2}$/.test(o.jam || '') ? o.jam : null;
  if (pilihan === 'nanti') {
    if (jam) { const [h, m] = jam.split(':').map(Number); d.setHours(h, m, 0, 0); }
    else d.setHours(Math.min(ref.getHours() + 2, 23), ref.getHours() >= 22 ? 59 : ref.getMinutes(), 0, 0);
    return { at: ymdhm(d), hanyaTanggal: false };
  }
  if (pilihan === 'besok') d.setDate(d.getDate() + 1);
  else if (pilihan === '3hari') d.setDate(d.getDate() + 3);
  else if (pilihan === 'minggu') d.setDate(d.getDate() + 7);
  else if (pilihan === 'tanggal') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(o.tanggal || '')) return null;
    const [y, m, dd] = o.tanggal.split('-').map(Number);
    d.setFullYear(y, m - 1, dd);
    if (ymd(d) < ymd(ref)) return null;
  } else return null;
  if (jam) { const [h, m] = jam.split(':').map(Number); d.setHours(h, m, 0, 0); return { at: ymdhm(d), hanyaTanggal: false }; }
  d.setHours(23, 59, 0, 0);
  return { at: ymdhm(d), hanyaTanggal: true };
}

const adaJenis = (k) => JENIS.some((j) => j.key === k);
const labelJenis = (k) => ([...JENIS, ...JENIS_AKTIVITAS].find((j) => j.key === k) || {}).label || k;

module.exports = { JENIS, PILIHAN, JENIS_AKTIVITAS, HASIL, jatuhTempo, adaJenis, labelJenis, ymd, ymdhm };
