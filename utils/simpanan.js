'use strict';
// Simpanan pendek di memori untuk data master yang jarang berubah. Aman karena CRM berjalan satu proses (ecosystem.config.js).
// Permintaan bersamaan berbagi satu pemuatan; galat tidak disimpan.

/**
 * simpanan(muat, ms) → fungsi async(kunci) dengan `.lupa()` untuk dipanggil setelah data diubah.
 * ms = 0: tidak menyimpan, hanya menyatukan permintaan yang datang selagi pemuatan berjalan.
 */
function simpanan(muat, ms, kini = Date.now) {
  let peta = new Map();
  const ambil = (kunci) => {
    const ada = peta.get(kunci);
    if (ada && ada.sampai > kini()) return ada.janji;
    const isi = { janji: Promise.resolve().then(() => muat(kunci)), sampai: Infinity };
    // `asal`: pemuatan yang dimulai sebelum lupa() tidak boleh menghidupkan lagi data lama.
    const asal = peta;
    asal.set(kunci, isi);
    const buang = () => { if (asal.get(kunci) === isi) asal.delete(kunci); };
    isi.janji.then(() => { if (ms > 0) isi.sampai = kini() + ms; else buang(); }, buang);
    return isi.janji;
  };
  ambil.lupa = () => { peta = new Map(); };
  return ambil;
}

module.exports = simpanan;
