'use strict';

// Kabar dari PMC (PRD 02 §5). Dipasang di app.js SEBELUM parser JSON & sesi: tanda tangannya
// dihitung atas byte mentah, dan pengirimnya server.
const express = require('express');
const { tandaSah } = require('../config/kabarpmc');
const Kabar = require('../models/kabarpmc.model');

const router = express.Router();

router.post('/pmc', express.raw({ type: () => true, limit: '64kb' }), async (req, res) => {
  const badan = Buffer.isBuffer(req.body) ? req.body.toString('utf8') : '';
  if (!process.env.PMC_WEBHOOK_SECRET) return res.status(503).json({ success: false, message: 'Webhook belum disetel.' });
  if (!tandaSah(process.env.PMC_WEBHOOK_SECRET, req.get('X-PMC-Signature'), badan)) return res.status(401).json({ success: false, message: 'Tanda tangan tidak sah.' });
  let k;
  try { k = JSON.parse(badan); } catch (e) { k = null; }
  if (!k || !/^[0-9a-f-]{36}$/.test(k.event_id) || typeof k.peristiwa !== 'string' || k.peristiwa.length > 40 || !k.data) {
    return res.status(400).json({ success: false, message: 'Muatan tidak dikenal.' });
  }
  try {
    await Kabar.terima(k);
    return res.json({ success: true });
  } catch (e) {
    console.error('[hooks/pmc]', k.peristiwa, e.code || e.message);
    return res.status(500).json({ success: false, message: 'Belum bisa diproses.' }); // PMC mencoba lagi
  }
});

module.exports = router;
