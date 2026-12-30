'use strict';
// Helper khusus CRM. Dipisah dari utils/hbsutils.js (salinan PMC) supaya salinan itu tidak bercabang.
const hbs = require('hbs');
const Per = require('../config/periode');

const tgl = (v) => (v ? (v instanceof Date ? v : new Date(String(v).replace(' ', 'T'))) : null);
const BLN = Per.PENDEK;

hbs.registerHelper('sama', (a, b) => String(a) === String(b));
hbs.registerHelper('atau', (...a) => a.slice(0, -1).some(Boolean));
hbs.registerHelper('dan', (...a) => a.slice(0, -1).every(Boolean));
hbs.registerHelper('bukan', (a) => !a);
hbs.registerHelper('berisi', (arr, v) => Array.isArray(arr) && arr.map(String).includes(String(v)));
hbs.registerHelper('tambah', (a, b) => Number(a) + Number(b));
hbs.registerHelper('periodeLabel', (p) => Per.label(p));

/** "21 Des 10:15" */
hbs.registerHelper('tglJam', (v) => {
  const d = tgl(v);
  if (!d || isNaN(d)) return '–';
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getDate()} ${BLN[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : ''} ${p(d.getHours())}:${p(d.getMinutes())}`;
});
hbs.registerHelper('tglPendek', (v) => {
  const d = tgl(v);
  if (!d || isNaN(d)) return '–';
  return `${d.getDate()} ${BLN[d.getMonth()]}${d.getFullYear() !== new Date().getFullYear() ? ' ' + String(d.getFullYear()).slice(2) : ''}`;
});
/** "5 mnt lalu" / "3 jam lalu" / "2 hari lalu" / "besok" */
hbs.registerHelper('relatif', (v) => {
  const d = tgl(v);
  if (!d || isNaN(d)) return '–';
  const m = Math.round((Date.now() - d) / 60000);
  const abs = Math.abs(m);
  const s = abs < 1 ? 'baru saja' : abs < 60 ? `${abs} mnt` : abs < 1440 ? `${Math.round(abs / 60)} jam` : `${Math.round(abs / 1440)} hari`;
  if (abs < 1) return s;
  return m >= 0 ? `${s} lalu` : `${s} lagi`;
});
/** Rupiah ringkas: 35000000 → "35 jt" */
hbs.registerHelper('jt', (v) => {
  const n = Number(v);
  if (!v || !Number.isFinite(n)) return '';
  return n >= 1000000 ? (Math.round(n / 100000) / 10).toString().replace('.', ',') + ' jt' : n.toLocaleString('id-ID');
});
hbs.registerHelper('warnaSuhu', (s) => ({ panas: 'red', hangat: 'amber', dingin: 'blue' }[s] || 'gray'));
/** Rupiah lengkap: 35000000 → "35.000.000" */
hbs.registerHelper('ribu', (v) => Math.round(Number(v || 0)).toLocaleString('id-ID'));
