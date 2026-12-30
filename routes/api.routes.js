'use strict';

const express = require('express');
const { promisePool } = require('../config/db');
const pkg = require('../package.json');

const router = express.Router();

// C-05 (PRD 02): dipakai monitoring.
router.get('/health', async (req, res) => {
  let db = false;
  try {
    await promisePool.query('SELECT 1');
    db = true;
  } catch (e) {
    console.error('[health] db:', e.code || e.message);
  }
  res.status(db ? 200 : 503).json({ success: db, data: { versi: pkg.version, db } });
});

// Angka lonceng topbar (dipoll tiap 60 dtk agar "real-time" tanpa muat ulang).
router.get('/lonceng', async (req, res) => {
  const u = req.session && req.session.user;
  if (!u) return res.status(401).json({ success: false, message: 'Sesi berakhir.' });
  try {
    const data = await require('../models/kerja.model').lonceng(u.id);
    res.set('Cache-Control', 'no-store');
    return res.json({ success: true, data });
  } catch (e) {
    return res.status(503).json({ success: false, message: 'Gagal memuat.' });
  }
});

module.exports = router;
