'use strict';
/* global self */
// Normalisasi nomor telepon → E.164 (+62…). Berbagi server & peramban (UMD), PRD 03 LEAD-01.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else root.CrmTelepon = factory();
})(typeof self !== 'undefined' ? self : this, function () {
  function normal(input) {
    const s = String(input == null ? '' : input).trim();
    if (!s) return null;
    let d = s.replace(/\D/g, '');
    if (!d) return null;
    if (s.startsWith('+') && !d.startsWith('62')) {
      return d.length >= 8 && d.length <= 15 ? '+' + d : null;
    }
    if (d.startsWith('62')) d = d.slice(2);
    else if (d.startsWith('0')) d = d.slice(1);
    if (!/^8\d{8,11}$/.test(d)) return null;
    return '+62' + d;
  }
  function tampil(e164) {
    if (!e164) return '';
    if (!e164.startsWith('+62')) return e164;
    const d = e164.slice(3);
    return '+62 ' + d.slice(0, 3) + '-' + d.slice(3, 7) + (d.length > 7 ? '-' + d.slice(7) : '');
  }
  function samar(e164) {
    if (!e164) return '';
    if (!e164.startsWith('+62')) return e164.slice(0, 4) + '****' + e164.slice(-3);
    const d = e164.slice(3);
    return '+62 ' + d.slice(0, 3) + '-****-' + d.slice(-3);
  }
  function waDigits(e164) {
    return e164 ? e164.replace(/\D/g, '') : '';
  }
  return { normal, tampil, samar, waDigits };
});
