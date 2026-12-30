'use strict';
// Definisi laporan tunggal (PRD 08 §2). Murni & diuji.
const pad = (n) => String(n).padStart(2, '0');
const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;

/** Periode target PMC: tanggal 29 bulan lalu s.d. 28 bulan ini (tgl ≥ 29 → periode berikutnya). */
function periodeTarget(ref) {
  const d = ref ? new Date(ref) : new Date();
  const y = d.getFullYear();
  let m = d.getMonth(); // 0-based; periode berakhir di bulan m
  if (d.getDate() >= 29) m += 1;
  const akhir = new Date(y, m, 28);
  const awal = new Date(y, m - 1, 29);
  // Februari tanpa tgl 29: new Date(y,1,29) bergulir ke 1 Mar — tetap benar sebagai "setelah 28 Feb".
  return { dari: ymd(awal), sampai: ymd(akhir), label: `${awal.getDate()}/${awal.getMonth() + 1} – 28/${akhir.getMonth() + 1}/${akhir.getFullYear()}` };
}

function median(arr) {
  const a = arr.filter((x) => Number.isFinite(x)).sort((x, y) => x - y);
  if (!a.length) return null;
  const t = Math.floor(a.length / 2);
  return a.length % 2 ? a[t] : (a[t - 1] + a[t]) / 2;
}

/** Durasi menit → "12 mnt" / "3 jam 5 mnt" / "2 hari". */
function durasi(menit) {
  if (menit == null) return '–';
  const m = Math.round(menit);
  if (m < 60) return `${m} mnt`;
  if (m < 1440) return `${Math.floor(m / 60)} jam${m % 60 ? ' ' + (m % 60) + ' mnt' : ''}`;
  return `${Math.round(m / 1440)} hari`;
}

const pax = (r) => (Number(r.pax_dewasa) || 0) + (Number(r.pax_anak) || 0) + (Number(r.pax_bayi) || 0);

module.exports = { periodeTarget, median, durasi, pax, ymd };
