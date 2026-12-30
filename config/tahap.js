'use strict';
// Aturan masuk stage (PRD 04 §2). Kode membaca SIFAT, bukan kode stage, kecuali kode bawaan
// yang punya syarat khusus. validasiMasuk mengembalikan pesan galat atau null.
function validasiMasuk(stage, data, lead) {
  if (!stage) return 'Tahap tidak dikenal.';
  const d = data || {};
  if (stage.sifat === 'tunda') {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.ditunda_sampai || '')) return 'Isi tanggal "ditunda sampai".';
  }
  if (stage.sifat === 'gagal') {
    if (!d.alasan_gagal_id) return 'Pilih alasan gagal.';
    if (d.alasan_butuh_teks && !String(d.alasan_gagal_teks || '').trim()) return 'Tuliskan keterangan alasan.';
  }
  if (stage.kode === 'konsultasi' && lead) {
    if (!lead.jumlah_minat && !lead.minat_belum_tahu) return 'Isi minat bulan (atau "Belum tahu") dulu.';
  }
  return null;
}

/** Tahap yang tidak butuh langkah berikut. */
function tanpaLangkah(stage) {
  return !!stage && stage.sifat !== 'buka';
}

module.exports = { validasiMasuk, tanpaLangkah };
