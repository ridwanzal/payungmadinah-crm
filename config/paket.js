'use strict';
// Halaman Paket: saringan & ringkasan atas data Occupancy Trip PMC. Murni, diuji.
// Angka kursi/okupansi dipakai apa adanya dari PMC, tidak dihitung ulang.
const Per = require('./periode');

// Kelas ditulis literal supaya Tailwind (@source config/**) membangkitkannya.
const KEADAAN = {
  penuh: { label: 'Penuh', badge: 'pm-badge-green', bar: 'bg-emerald-500' },
  hampir: { label: 'Hampir penuh', badge: 'pm-badge-blue', bar: 'bg-sky-500' },
  ramai: { label: 'Terisi baik', badge: 'pm-badge-amber', bar: 'bg-amber-500' },
  dorong: { label: 'Perlu didorong', badge: 'pm-badge-red', bar: 'bg-rose-500' },
  tanpa: { label: 'Kursi belum diatur', badge: 'pm-badge-gray', bar: 'bg-ink-300' },
};
const STATUS_BADGE = {
  dipadatkan: 'pm-badge-amber', aktif: 'pm-badge-green', fullseat: 'pm-badge-blue',
  batal: 'pm-badge-red', tiket_dijual: 'pm-badge-purple', hangus: 'pm-badge-gray',
};
const CLOSING = {
  acc: { label: 'ACC', badge: 'pm-badge-green' },
  menunggu: { label: 'Menunggu', badge: 'pm-badge-amber' },
  ditolak: { label: 'Ditolak', badge: 'pm-badge-red' },
};

function hias(t) {
  const k = KEADAAN[t.kursi.keadaan.kunci] || KEADAAN.tanpa;
  const harga = t.harga.map((h) => h.min).filter((n) => n > 0);
  return {
    ...t,
    status_trip: { ...t.status_trip, label: t.status_trip.kunci ? t.status_trip.label : 'Status belum diisi' },
    keadaanBadge: k.badge,
    bar: k.bar,
    statusBadge: STATUS_BADGE[t.status_trip.kunci] || 'pm-badge-gray',
    hargaMulai: harga.length ? Math.min(...harga) : null,
  };
}

const FILTER = ['q', 'bulan', 'tujuan', 'maskapai', 'kota', 'status', 'keadaan', 'pax', 'lingkup'];
function bacaFilter(q = {}) {
  const f = {};
  for (const k of FILTER) if (typeof q[k] === 'string' && q[k].trim()) f[k] = q[k].trim().slice(0, 80);
  if (f.bulan && !Per.sah(f.bulan)) delete f.bulan;
  if (f.pax && !(Number(f.pax) > 0)) delete f.pax;
  if (f.lingkup !== 'semua') delete f.lingkup;
  return f;
}

function saring(trips, f) {
  const kata = (f.q || '').toLowerCase().split(/\s+/).filter(Boolean);
  return trips.filter((t) => {
    if (f.bulan && !(t.berangkat || '').startsWith(f.bulan)) return false;
    if (f.tujuan && t.destinasi !== f.tujuan) return false;
    if (f.maskapai && t.maskapai !== f.maskapai) return false;
    if (f.kota && (t.kota_start || {}).kunci !== f.kota) return false;
    if (f.status && (t.status_trip.kunci || 'kosong') !== f.status) return false;
    if (f.keadaan && t.kursi.keadaan.kunci !== f.keadaan) return false;
    if (f.pax && t.kursi.sisa < Number(f.pax)) return false;
    const isi = [t.nama, t.kode, t.program, t.destinasi, t.maskapai, t.rute, t.pnr && t.pnr.kode].join(' ').toLowerCase();
    return kata.every((k) => isi.includes(k));
  });
}

function perBulan(trips) {
  const peta = new Map();
  for (const t of trips) {
    const k = t.berangkat ? t.berangkat.slice(0, 7) : '';
    if (!peta.has(k)) peta.set(k, { label: k ? Per.label(k, true) : 'Tanggal belum diatur', trips: [], sisa: 0 });
    const g = peta.get(k);
    g.trips.push(t);
    g.sisa += t.kursi.sisa;
  }
  return [...peta.values()];
}

function ringkas(trips) {
  const r = { trip: trips.length, kapasitas: 0, terisi: 0, sisa: 0 };
  for (const t of trips) { r.kapasitas += t.kursi.kapasitas; r.terisi += t.kursi.terisi; r.sisa += t.kursi.sisa; }
  r.persen = r.kapasitas ? Math.round((r.terisi / r.kapasitas) * 100) : 0;
  return r;
}

/** Pilihan saringan yang benar-benar ada di data. */
function opsi(trips) {
  const unik = (fn) => [...new Set(trips.map(fn).filter(Boolean))].sort();
  const pasang = (fn) => [...new Map(trips.map(fn).filter(Boolean)).entries()].map(([key, label]) => ({ key, label }));
  return {
    bulan: unik((t) => t.berangkat && t.berangkat.slice(0, 7)).map((key) => ({ key, label: Per.label(key, true) })),
    tujuan: unik((t) => t.destinasi),
    maskapai: unik((t) => t.maskapai),
    kota: pasang((t) => t.kota_start && [t.kota_start.kunci, t.kota_start.label]),
    status: pasang((t) => [t.status_trip.kunci || 'kosong', t.status_trip.label]),
    keadaan: Object.entries(KEADAAN).map(([key, v]) => ({ key, label: v.label })),
  };
}

module.exports = { KEADAAN, CLOSING, hias, bacaFilter, saring, perBulan, ringkas, opsi };
