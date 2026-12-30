'use strict';

const express = require('express');
const c = require('../controllers/lead.controller');
const h = require('../controllers/lead.handler.controller');
const pmc = require('../controllers/pmc.controller');

const router = express.Router();

router.get('/', c.daftar);
router.get('/ekspor', c.ekspor);
router.get('/tambah', c.tambah);
router.post('/', h.buat);
router.get('/duplikat', c.duplikat);
router.post('/duplikat', h.duplikatAksi);
router.get('/:id(\\d+)', c.detail);
router.post('/:id(\\d+)/log', h.log);
router.post('/:id(\\d+)/langkah', h.langkah);
router.post('/:id(\\d+)/tahap', h.tahap);
router.post('/:id(\\d+)/suhu', h.suhu);
router.post('/:id(\\d+)/ubah', h.ubah);
router.post('/:id(\\d+)/anggota', h.anggotaTambah);
router.post('/:id(\\d+)/anggota/:aid(\\d+)/hapus', h.anggotaHapus);
router.post('/:id(\\d+)/ambil', h.ambil);
router.post('/:id(\\d+)/alih', h.alih);
router.post('/:id(\\d+)/minta-alih', h.mintaAlih);
router.post('/:id(\\d+)/daftar-pmc', h.daftarPmc);
router.post('/:id(\\d+)/status-pmc', h.statusPmc);
router.get('/:id(\\d+)/panel-pmc', pmc.panelLead);
router.post('/:id(\\d+)/serah-terima', pmc.serahTerima);
router.post('/:id(\\d+)/wa', h.waPakai);
router.post('/:id(\\d+)/optout', h.optout);
router.post('/:id(\\d+)/hapus', h.hapus);

module.exports = router;
