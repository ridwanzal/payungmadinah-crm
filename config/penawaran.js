'use strict';

// Aturan penawaran (PRD 05 §4). Murni, diuji. Harga tidak pernah diketik: selalu harga publish PMC.
const Per = require('./periode');

const MAKS_OPSI = 3;
const TUTUP_HARI = 30; // tautan mati sekian hari setelah masa berlaku

const STATUS = {
  draf: { label: 'Draf', badge: 'pm-badge-gray' },
  terkirim: { label: 'Terkirim', badge: 'pm-badge-blue' },
  dilihat: { label: 'Dilihat', badge: 'pm-badge-purple' },
  diterima: { label: 'Diterima', badge: 'pm-badge-green' },
  diganti: { label: 'Diganti versi baru', badge: 'pm-badge-gray' },
  kedaluwarsa: { label: 'Kedaluwarsa', badge: 'pm-badge-red' },
};
const HIDUP = ['draf', 'terkirim', 'dilihat'];

const labelTier = (t) => String(t || '').split('_').map((k) => (k === 'vip' ? 'VIP' : k.charAt(0).toUpperCase() + k.slice(1))).join(' ');

/** Kedaluwarsa diturunkan dari tanggal, tidak disimpan. */
const statusKini = (p, hariIni) => (HIDUP.includes(p.status) && String(p.berlaku_sampai) < hariIni ? 'kedaluwarsa' : p.status);

function tambahHari(ymd, n) {
  const d = new Date(`${ymd}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}
const tautanMati = (p, hariIni) => tambahHari(String(p.berlaku_sampai), TUTUP_HARI) < hariIni;

const cariHarga = (trip, tier, kamar) => { const h = trip.harga.find((x) => x.tier === tier && x.kamar === kamar); return h ? h.harga : null; };

/**
 * Satu opsi: salinan trip + rincian harga. Anak dihitung harga dewasa; bayi memakai harga
 * infant PMC bila ada, bila tidak ditandai menyusul dan tidak masuk total.
 */
function susunOpsi(trip, pilih, pax) {
  const harga = cariHarga(trip, pilih.tier, pilih.kamar);
  if (!harga) return { galat: `Harga ${labelTier(pilih.tier)} · ${pilih.kamar} belum ada di PMC untuk ${trip.nama}.` };
  const kursi = pax.dewasa + pax.anak;
  if (trip.sisa_kursi < kursi) return { galat: `${trip.nama} tersisa ${trip.sisa_kursi} kursi, kurang untuk ${kursi} orang.` };
  const infant = (trip.harga.find((h) => h.tier === 'infant') || {}).harga || null;
  const { harga: _semua, sisa_kursi: _sisa, ...salinan } = trip;
  return {
    opsi: {
      trip: salinan, tier: pilih.tier, tierLabel: labelTier(pilih.tier), kamar: pilih.kamar, harga,
      hargaBayi: pax.bayi ? infant : null, bayiMenyusul: pax.bayi > 0 && !infant,
      total: harga * kursi + (pax.bayi && infant ? infant * pax.bayi : 0),
    },
  };
}

/** Baca pilihan form: trip_1/paket_1 ("tier|kamar") … 3; baris kosong dilewati. */
function bacaPilihan(b = {}) {
  const out = [];
  for (let i = 1; i <= MAKS_OPSI; i += 1) {
    const id = Number(b[`trip_${i}`]);
    const [tier, kamar] = String(b[`paket_${i}`] || '').split('|');
    if (id > 0 && tier && kamar) out.push({ tripId: id, tier, kamar });
  }
  return out;
}

/** Trip dijual berubah atau hilang dibanding opsi yang ditawarkan? */
const berubah = (opsi, trips) => opsi.some((o) => {
  const t = trips.find((x) => x.id === o.trip.id);
  return !t || cariHarga(t, o.tier, o.kamar) !== o.harga;
});

/** Trip cocok dengan minat bulan lead lebih dulu (PKG-10), sisanya menurut tanggal. */
function urutkan(trips, minat = [], kota = null) {
  const nilai = (t) => (minat.includes(String(t.berangkat || '').slice(0, 7)) ? 0 : 2) + (kota && t.kota_start === kota ? 0 : 1);
  return trips.map((t) => ({ ...t, cocok: nilai(t) < 2, bulan: Per.label(String(t.berangkat || '').slice(0, 7)) }))
    .sort((a, b) => nilai(a) - nilai(b) || String(a.berangkat).localeCompare(String(b.berangkat)));
}

/** Pratinjau tautan oleh aplikasi chat bukan calon jamaah yang membuka. */
const perayap = (ua) => !ua || /whatsapp|facebookexternalhit|telegrambot|bot\b|crawler|spider|preview/i.test(ua);

module.exports = { MAKS_OPSI, STATUS, HIDUP, labelTier, statusKini, tautanMati, tambahHari, susunOpsi, bacaPilihan, berubah, urutkan, perayap };
