'use strict';
/* global self */
// Bulan minat (YYYY-MM) dan label Indonesia. Berbagi server & peramban (UMD).
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CrmPeriode = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  const NAMA = ['Januari', 'Februari', 'Maret', 'April', 'Mei', 'Juni', 'Juli', 'Agustus', 'September', 'Oktober', 'November', 'Desember'];
  const PENDEK = ['Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun', 'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des'];
  const pad = (n) => String(n).padStart(2, '0');
  function dari(tahun, bulan1) {
    const t = tahun + Math.floor((bulan1 - 1) / 12);
    const b = ((bulan1 - 1) % 12 + 12) % 12 + 1;
    return t + '-' + pad(b);
  }
  function sekarang(ref) {
    const d = ref ? new Date(ref) : new Date();
    return dari(d.getFullYear(), d.getMonth() + 1);
  }
  function tambah(periode, n) {
    const [t, b] = periode.split('-').map(Number);
    return dari(t, b + n);
  }
  function daftar(mulai, jumlah) {
    const out = [];
    for (let i = 0; i < jumlah; i++) out.push(tambah(mulai, i));
    return out;
  }
  function label(periode, panjang) {
    if (!/^\d{4}-\d{2}$/.test(periode || '')) return periode || '';
    const [t, b] = periode.split('-').map(Number);
    return panjang ? NAMA[b - 1] + ' ' + t : PENDEK[b - 1] + ' ' + String(t).slice(2);
  }
  function sah(p) {
    return /^\d{4}-(0[1-9]|1[0-2])$/.test(String(p || ''));
  }
  return { NAMA, PENDEK, dari, sekarang, tambah, daftar, label, sah };
});
