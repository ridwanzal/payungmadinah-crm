'use strict';

const path = require('path');
const express = require('express');
const { checkLogin } = require('../middleware/auth');
const { bacaSaja } = require('../config/lingkup');
const homeController = require('../controllers/home.controller');
const leadController = require('../controllers/lead.controller');
const analisa = require('../controllers/analisa.controller');
const paket = require('../controllers/paket.controller');
const pengaturan = require('../controllers/pengaturan.controller');
const pmc = require('../controllers/pmc.controller');
const penawaran = require('../controllers/penawaran.controller');
const penawaranHandler = require('../controllers/penawaran.handler.controller');

const router = express.Router();

router.use('/auth', require('./auth.routes'));
router.use('/api/v1', require('./api.routes'));
router.get('/p/:token', penawaran.publik); // tautan penawaran untuk calon jamaah, tanpa login

// CEO & pimpinan luar Sales memantau: mutasi & form tambah lead ditutup di satu tempat, bukan per handler.
router.use((req, res, next) => {
  if (!bacaSaja(req.session && req.session.user)) return next();
  if (['GET', 'HEAD'].includes(req.method) && !['/lead/tambah', '/lead/duplikat', '/penawaran/baru'].includes(req.path.toLowerCase().replace(/\/+$/, ''))) return next();
  const message = 'Akun Anda hanya untuk memantau (baca saja).';
  if (String(req.headers.accept || '').includes('application/json')) return res.status(403).json({ success: false, message });
  return res.status(403).render('error', { title: 'Hanya memantau', message });
});

// Modul murni yang dipakai server & peramban (parser Tempel Chat, telepon, periode, template).
const BERBAGI = { 'telepon.js': 'telepon.js', 'periode.js': 'periode.js', 'tempelchat.js': 'tempelchat.js', 'template.js': 'template.js' };
router.get('/js/bersama/:f', (req, res) => {
  const f = BERBAGI[req.params.f];
  if (!f) return res.status(404).end();
  res.type('application/javascript');
  res.set('Cache-Control', 'public, max-age=300');
  return res.sendFile(path.join(__dirname, '..', 'config', f));
});

router.get('/', checkLogin, homeController.hariIni);
router.use('/lead', checkLogin, require('./lead.routes'));
router.get('/pipeline', checkLogin, leadController.pipeline);
router.get('/analisa/minat-bulan', checkLogin, analisa.minatBulan);
router.get('/analisa/kinerja', checkLogin, analisa.kinerja);
router.get('/analisa/tim', checkLogin, analisa.tim);
router.get('/analisa/laporan-harian', checkLogin, analisa.laporanHarian);
router.post('/sengketa/:id/putus', checkLogin, analisa.putusSengketa);

router.get('/pengaturan', checkLogin, pengaturan.cek, pengaturan.halaman);
router.post('/pengaturan/template', checkLogin, pengaturan.cek, pengaturan.simpanTemplate);
router.post('/pengaturan/kampanye', checkLogin, pengaturan.cek, pengaturan.simpanKampanye);
router.post('/pengaturan/aturan', checkLogin, pengaturan.cek, pengaturan.simpanAturan);
router.post('/pengaturan/email', checkLogin, pengaturan.cek, pengaturan.simpanEmail);
router.post('/pengaturan/email/uji', checkLogin, pengaturan.cek, pengaturan.ujiEmail);
router.post('/pengaturan/email/lanjutkan', checkLogin, pengaturan.cek, pengaturan.lanjutkanEmail);
router.post('/pengaturan/email/:id(\\d+)/ulang', checkLogin, pengaturan.cek, pengaturan.ulangEmail);

router.get('/paket', checkLogin, paket.daftar);
router.get('/paket/:id(\\d+)', checkLogin, paket.detail);

router.get('/jamaah-saya', checkLogin, pmc.jamaahSaya);

router.get('/penawaran', checkLogin, penawaran.daftar);
router.get('/penawaran/baru', checkLogin, penawaran.baru);
router.post('/penawaran', checkLogin, penawaranHandler.buat);
router.get('/penawaran/:id(\\d+)', checkLogin, penawaran.detail);
router.post('/penawaran/:id(\\d+)/kirim', checkLogin, penawaranHandler.kirim);
router.post('/penawaran/:id(\\d+)/terima', checkLogin, penawaranHandler.terima);

module.exports = router;
