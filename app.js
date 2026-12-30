'use strict';

const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });

const express = require('express');
const hbs = require('hbs');
const session = require('express-session');
const MySQLStore = require('express-mysql-session')(session);
const cookieParser = require('cookie-parser');
const compression = require('compression');
const logger = require('morgan');

const { pool } = require('./config/db');

// PRD 09 SEC-02: tidak ada rahasia cadangan di kode.
if (!process.env.SESSION_SECRET) {
  console.error('SESSION_SECRET belum diisi di .env — CRM tidak dijalankan.');
  process.exit(1);
}

const app = express();
const PRODUKSI = process.env.NODE_ENV === 'production';

// Hanya Apache di mesin yang sama yang dipercaya; X-Forwarded-For kiriman klien tak bisa mengakali batas login per IP.
app.set('trust proxy', 'loopback');
app.disable('x-powered-by');

app.set('views', path.join(__dirname, 'views'));
app.set('view engine', 'hbs');
app.set('view options', { layout: 'layout' });
hbs.registerPartials(path.join(__dirname, 'views', 'partials'));
require('./utils/hbsutils');
require('./utils/hbscrm');

app.use(compression());
app.use(logger(PRODUKSI ? 'combined' : 'dev'));
app.use('/hooks', require('./routes/hooks.routes'));
app.use(express.json({ limit: '1mb' }));
app.use(express.urlencoded({ extended: false, limit: '1mb' }));
app.use(cookieParser());

app.use((req, res, next) => {
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  if (PRODUKSI) res.setHeader('Strict-Transport-Security', 'max-age=31536000');
  next();
});

// Font, vendor & gambar jarang berubah: simpan 7 hari. CSS, sw.js, manifest: selalu divalidasi ulang.
app.use(express.static(path.join(__dirname, 'public'), {
  setHeaders(res, berkas) {
    if (/[\\/]public[\\/](fonts|assets|images)[\\/]/.test(berkas)) res.setHeader('Cache-Control', 'public, max-age=604800');
  },
}));

// Batas sesi absolut 12 jam (rolling: false), jadi masa berlakunya tak perlu ditulis ulang tiap permintaan.
const sessionStore = new MySQLStore({ createDatabaseTable: true, clearExpired: true, disableTouch: true }, pool.promise());
app.use(
  session({
    name: 'crm.sid',
    secret: process.env.SESSION_SECRET,
    store: sessionStore,
    resave: false,
    saveUninitialized: false,
    rolling: false,
    cookie: {
      httpOnly: true,
      sameSite: 'lax',
      secure: PRODUKSI,
      maxAge: 12 * 60 * 60 * 1000, // PRD 01 AUTH-18: absolut 12 jam
    },
  })
);

app.use(require('./middleware/sesiulang'));

app.use((req, res, next) => {
  res.locals.user = req.session && req.session.user;
  res.locals.appName = 'CRM Payung Madinah';
  res.locals.currentPath = req.path;
  res.locals.pmcUrl = process.env.PMC_URL || 'https://app.payungmadinah.id/dashboard';
  // Pesan satu kali (pola flash PMC): dibaca lalu dihapus.
  if (req.session && req.session.pesan) {
    res.locals.flash = req.session.pesan;
    delete req.session.pesan;
  }
  const u = req.session && req.session.user;
  res.locals.pemimpin = !!u && ['spv', 'manager', 'cso', 'ceo', 'qa', 'admin'].includes(u.peran);
  res.locals.labelJamaah = res.locals.pemimpin ? 'Jamaah Tim' : 'Jamaah Saya';
  res.locals.bacaSaja = !!u && u.peran === 'ceo';
  res.locals.pemantau = !!u && ['ceo', 'cso'].includes(u.peran);
  res.locals.pengatur = !!u && ['manager', 'cso', 'admin'].includes(u.peran);
  next();
});

// Lonceng topbar (G2/G5): hanya halaman GET biasa, gagal diam-diam.
app.use(async (req, res, next) => {
  const u = req.session && req.session.user;
  if (!u || req.method !== 'GET' || req.path.startsWith('/js/') || req.path.startsWith('/api/') || req.path.includes('.')) return next();
  try { res.locals.lonceng = await require('./models/kerja.model').lonceng(u.id); } catch (e) { /* abaikan */ }
  next();
});

app.use('/', require('./routes'));

app.use((req, res) => res.status(404).render('404', { title: 'Halaman tidak ditemukan' }));

// eslint-disable-next-line no-unused-vars
app.use((err, req, res, next) => {
  console.error(err);
  res.status(err.status || 500).render('error', {
    title: 'Terjadi kesalahan',
    message: PRODUKSI ? 'Maaf, terjadi kesalahan. Coba lagi sebentar.' : err.message,
  });
});

module.exports = app;
