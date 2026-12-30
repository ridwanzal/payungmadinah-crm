'use strict';

// Akun yang dinonaktifkan atau berubah jabatan di PMC kehilangan sesi CRM paling lama 60 detik
// kemudian. PMC tak terjangkau = sesi tetap jalan sampai batas 12 jam (PRD 01 AUTH-22/23).
const { alasanAkhir } = require('../config/sesiulang');
const { idContoh } = require('../config/logincontoh');
const StatusAkun = require('../models/statusakun.model');

async function sesiUlang(req, res, next) {
  const user = req.session && req.session.user;
  // User contoh & login dev tidak punya akun di PMC.
  if (!user || user.dev || idContoh(user.id) || req.path.startsWith('/auth/') || !StatusAkun.tersedia()) return next();
  try {
    const h = await StatusAkun.ambil(Number(user.id));
    const alasan = h.ok ? alasanAkhir(user, req.session.loginAt, h.status) : null;
    if (!alasan) return next();
    return req.session.regenerate((err) => {
      if (err) return next(err);
      req.session.pesanMasuk = alasan;
      return req.session.save((e) => {
        if (e) return next(e);
        if (req.path.startsWith('/api/') || String(req.headers.accept || '').includes('application/json')) {
          return res.status(401).json({ success: false, message: alasan });
        }
        const lanjut = req.method === 'GET' ? '?next=' + encodeURIComponent(req.originalUrl) : '';
        return res.redirect(303, '/auth/masuk' + lanjut);
      });
    });
  } catch (e) { return next(e); }
}

module.exports = sesiUlang;
