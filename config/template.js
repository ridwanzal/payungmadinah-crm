'use strict';
/* global self */
// Isi template WA (PRD 07 COMM-02). Variabel kosong tidak pernah terkirim mentah.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CrmTemplate = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const SAPA_AWAL = /^(bu|ibu|pak|bapak|kak|mas|mbak|teh|bang|ustadz|ustadzah|hajjah|haji|h\.|hj\.)\b/i;
  function sapaan(nama, jk) {
    const n = String(nama || '').trim();
    if (!n) return 'Bapak/Ibu';
    if (SAPA_AWAL.test(n)) return n;
    const depan = n.split(/\s+/)[0];
    if (jk === 'L') return 'Bapak ' + depan;
    if (jk === 'P') return 'Ibu ' + depan;
    return 'Kak ' + depan;
  }
  /** isi(teks, vars) → { teks, kurang: [nama variabel tanpa nilai] } */
  function isi(teks, vars) {
    const v = vars || {};
    const kurang = [];
    const hasil = String(teks || '').replace(/\{([a-z_]+)\}/g, (m, k) => {
      const nilai = v[k];
      if (nilai === undefined || nilai === null || nilai === '') { kurang.push(k); return m; }
      return String(nilai);
    });
    return { teks: hasil, kurang: Array.from(new Set(kurang)) };
  }
  return { sapaan, isi };
});
