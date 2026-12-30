'use strict';

// Halaman Jamaah Saya: saringan & tampilan atas pendaftaran PMC (PRD 06 AFT-01..03). Murni, diuji.
// Posisi tagihan, sisa, dan data kurang dipakai apa adanya dari PMC.
const Per = require('./periode');
const Tel = require('./telepon');

const BATAS = 300;
const PER_HALAMAN = 50; // tampilan pimpinan (Jamaah Tim)
const HARI_DEKAT = 30;
const BADGE = { lunas: 'pm-badge-green', verifikasi: 'pm-badge-blue', cicilan: 'pm-badge-amber', belum_bayar: 'pm-badge-red', tanpa_tagihan: 'pm-badge-gray' };
const SARING = [
  { key: '', label: 'Semua' }, { key: 'belum_lunas', label: 'Belum lunas' },
  { key: 'kurang', label: 'Data kurang' }, { key: 'dekat', label: `Berangkat ≤ ${HARI_DEKAT} hari` },
];

const belumLunas = (r) => r.tagihan.sisa > 0 || r.tagihan.tanpa_harga;
const dekat = (r) => r.trip.hari_lagi !== null && r.trip.hari_lagi >= 0 && r.trip.hari_lagi <= HARI_DEKAT;
const UJI = { belum_lunas: belumLunas, kurang: (r) => r.kurang.length > 0, dekat };

const hias = (r, asalPmc = '') => ({
  ...r, badge: BADGE[r.tagihan.posisi] || 'pm-badge-gray', wa: Tel.waDigits(r.phone), telTampil: Tel.tampil(r.phone),
  pmcUrl: r.no_pendaftaran ? `${asalPmc}/sales/track-tagihan?q=${encodeURIComponent(r.no_pendaftaran)}&periode=semua` : null,
});

const bacaFilter = (q = {}) => ({
  q: String(q.q || '').trim().slice(0, 80), saring: Object.hasOwn(UJI, String(q.saring)) ? q.saring : '', periode: q.periode === 'semua' ? 'semua' : 'mendatang',
});

const angkaId = (v) => (/^\d{1,10}$/.test(String(v ?? '')) ? Number(v) : null);
/** Saringan pimpinan. cabang/sales 0 = tidak diketahui; null = tidak disaring. */
const bacaFilterTim = (q = {}) => ({ ...bacaFilter(q), cabang: angkaId(q.cabang), sales: angkaId(q.sales) });

function saring(baris, f) {
  const kata = f.q.toLowerCase().split(/\s+/).filter(Boolean);
  return baris.filter((r) => {
    if (f.saring && !UJI[f.saring](r)) return false;
    const isi = [r.nama, r.no_pendaftaran, r.closing.kode, r.trip.nama, r.sales.nama].join(' ').toLowerCase();
    return kata.every((k) => isi.includes(k));
  });
}

const ringkas = (baris) => ({ total: baris.length, belumLunas: baris.filter(belumLunas).length, kurang: baris.filter(UJI.kurang).length, dekat: baris.filter(dekat).length });

/** Lengkapi cabang dari sales pemegang pendaftaran. peta: Map(user id → { id, kota }). */
const denganCabang = (baris, peta) => baris.map((r) => {
  const c = peta.get(Number(r.sales.id));
  return { ...r, cabang: c && c.id ? { id: Number(c.id), nama: c.kota || 'Cabang tanpa nama' } : { id: 0, nama: 'Tanpa cabang' } };
});
const kelompok = {
  cabang: (r) => r.cabang,
  sales: (r) => ({ id: Number(r.sales.id) || 0, nama: r.sales.nama || 'Tanpa sales' }),
};
const saringTim = (baris, f) => baris.filter((r) => (f.cabang === null || r.cabang.id === f.cabang) && (f.sales === null || kelompok.sales(r).id === f.sales));

/** Ringkasan per cabang atau per sales, jamaah terbanyak dulu. Sisa = jumlah sisa dari PMC. */
function rekap(baris, menurut) {
  const peta = new Map();
  for (const r of baris) {
    const k = kelompok[menurut](r);
    if (!peta.has(k.id)) peta.set(k.id, { ...k, baris: [] });
    peta.get(k.id).baris.push(r);
  }
  return [...peta.values()]
    .map((g) => ({ id: g.id, nama: g.nama, ...ringkas(g.baris), sisa: g.baris.reduce((n, r) => n + (Number(r.tagihan.sisa) || 0), 0) }))
    .sort((a, b) => b.total - a.total || a.nama.localeCompare(b.nama, 'id'));
}

/** Query string dari saringan; nilai kosong dibuang. */
function kueri(f, ganti = {}) {
  const g = { ...f, ...ganti };
  if (g.periode !== 'semua') g.periode = '';
  return Object.fromEntries(Object.entries(g).filter(([, v]) => v !== '' && v !== null && v !== undefined));
}
const tautan = (f, ganti) => { const s = new URLSearchParams(kueri(f, ganti)).toString(); return `/jamaah-saya${s ? `?${s}` : ''}`; };

/** semua: seluruh hasil saringan, supaya jumlah per bulan benar walau bulannya terpotong halaman. */
function perBulan(baris, semua = baris) {
  const kunci = (r) => (r.trip.berangkat ? r.trip.berangkat.slice(0, 7) : '');
  const jumlah = new Map();
  for (const r of semua) jumlah.set(kunci(r), (jumlah.get(kunci(r)) || 0) + 1);
  const peta = new Map();
  for (const r of baris) {
    const k = kunci(r);
    if (!peta.has(k)) peta.set(k, { label: k ? Per.label(k, true) : 'Tanggal belum diatur', jumlah: jumlah.get(k), baris: [] });
    peta.get(k).baris.push(r);
  }
  return [...peta.values()];
}

module.exports = { PER_HALAMAN, bacaFilterTim, denganCabang, saringTim, rekap, kueri, tautan, BATAS, SARING, hias, bacaFilter, saring, ringkas, perBulan };
