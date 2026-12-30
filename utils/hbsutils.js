// Helper Handlebars — disalin dari PMC utils/hbsutils.js (nama & perilaku SAMA, supaya
// template bisa dipindah antar-aplikasi). Tambah helper baru dengan menyalin dari PMC dulu.
const hbs = require('hbs');

hbs.registerHelper('dateShort', function (date) {
   if (!date) return '-';
   const d = new Date(date);
   if (isNaN(d)) return '-';
   return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
});

hbs.registerHelper('json', function (context) {
   const s = JSON.stringify(context === undefined ? null : context)
      .replace(/</g, '\\u003c')
      .replace(/>/g, '\\u003e')
      .replace(/&/g, '\\u0026')
      .replace(/\u2028/g, '\\u2028')
      .replace(/\u2029/g, '\\u2029');
   return new hbs.SafeString(s);
});

hbs.registerHelper('waLink', function (no) {
   if (!no) return '';
   let s = String(no).replace(/[^0-9]/g, '');
   if (!s) return '';
   if (s.startsWith('0')) s = '62' + s.slice(1);
   else if (!s.startsWith('62')) s = '62' + s;
   return 'https://wa.me/' + s;
});

hbs.registerHelper('rowNum', (offset, index) => (parseInt(offset, 10) || 0) + (parseInt(index, 10) || 0) + 1);

hbs.registerHelper('ifCond', function (v1, operator, v2, options) {
   switch (operator) {
      case '==':
         return (v1 == v2) ? options.fn(this) : options.inverse(this);
      case '===':
         return (v1 === v2) ? options.fn(this) : options.inverse(this);
      case '!=':
         return (v1 != v2) ? options.fn(this) : options.inverse(this);
      case '!==':
         return (v1 !== v2) ? options.fn(this) : options.inverse(this);
      case '<':
         return (v1 < v2) ? options.fn(this) : options.inverse(this);
      case '<=':
         return (v1 <= v2) ? options.fn(this) : options.inverse(this);
      case '>':
         return (v1 > v2) ? options.fn(this) : options.inverse(this);
      case '>=':
         return (v1 >= v2) ? options.fn(this) : options.inverse(this);
      case '&&':
         return (v1 && v2) ? options.fn(this) : options.inverse(this);
      case '||':
         return (v1 || v2) ? options.fn(this) : options.inverse(this);
      default:
         return options.inverse(this);
   }
});

hbs.registerHelper('formatCurrency', value =>
  new Intl.NumberFormat('id-ID', { style: 'currency', currency: 'IDR' }).format(value)
);

hbs.registerHelper('startsWith', (str, prefix) => {
  if (!str) return false;
  return str.startsWith(prefix);
});

hbs.registerHelper('eq', (a, b) => a === b);

hbs.registerHelper('gt', (a, b) => a > b);

hbs.registerHelper('lt', (a, b) => a < b);

hbs.registerHelper('formatDateID', function(date) {
  return new Intl.DateTimeFormat('id-ID', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric'
  }).format(new Date(date));
});

hbs.registerHelper('ymd', function (date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d)) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
});

hbs.registerHelper('ymdhm', function (date) {
  if (!date) return '';
  const d = new Date(date);
  if (isNaN(d)) return '';
  const pad = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
});

hbs.registerHelper('tahun', () => new Date().getFullYear());
// Inisial nama untuk avatar topbar ("Rina Sari" → "RS").
hbs.registerHelper('inisial', (nama) =>
  String(nama || '?').trim().split(/\s+/).slice(0, 2).map((s) => s[0]).join('').toUpperCase()
);
