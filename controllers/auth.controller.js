'use strict';

const dbpmc = require('../config/dbpmc');
const Sso = require('../config/sso');

function nextAman(n) {
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.includes(':') && !n.includes('\\') ? n : '/';
}

// Login dev: hanya bila NODE_ENV & APP_ENV development, DEV_LOGIN_USER_ID diisi,
// dan login akun PMC (sementara) BELUM dikonfigurasi.
function devLoginAktif() {
  return process.env.NODE_ENV === 'development' && process.env.APP_ENV === 'development'
    && !!process.env.DEV_LOGIN_USER_ID && !dbpmc.aktif();
}

const tujuanSso = (next) => '/auth/sso' + (next !== '/' ? '?next=' + encodeURIComponent(next) : '');

exports.masuk = (req, res) => {
  const next = nextAman(req.query.next);
  if (req.session.user) return res.redirect(next);
  // SSO aktif: langsung ke PMC, kecuali ada yang perlu dibaca (baru keluar, ditolak, sesi diakhiri).
  const keluar = req.query.keluar === '1';
  if (Sso.aktif() && !keluar && !req.session.pesanMasuk) return res.redirect(tujuanSso(next));
  if (devLoginAktif()) {
    const { peranDari, beranda } = require('../config/peran');
    const lo = process.env.DEV_LOGIN_LEVEL_ORDER ? Number(process.env.DEV_LOGIN_LEVEL_ORDER) : 5;
    const user = { id: Number(process.env.DEV_LOGIN_USER_ID), nama: process.env.DEV_LOGIN_NAMA || 'Pengguna Dev', department_id: 9, level_order: lo, branch_id: Number(process.env.DEV_LOGIN_BRANCH_ID) || null, branch_city: 'Dev', dev: true };
    user.peran = peranDari(user);
    return require('../models/crmuser.model').simpanDariPmc({ ...user, nama_lengkap: user.nama, level_name: 'Dev' }, user.peran).then(() => req.session.regenerate((err) => {
      if (err) return res.status(500).send('Gagal membuat sesi');
      req.session.user = user;
      req.session.save(() => res.redirect(next === '/' ? beranda(user.peran) : next));
    }));
  }
  const pesan = req.session.pesanMasuk;
  delete req.session.pesanMasuk;
  return res.render('pages/auth/masuk', {
    title: 'Masuk',
    next,
    pesan,
    keluar,
    ssoUrl: Sso.aktif() ? tujuanSso(next) : null,
    formAktif: dbpmc.aktif() || require('../config/logincontoh').aktif(),
    credential: req.session.credMasuk || '',
  });
};

exports.keluar = (req, res) => {
  // Masuk lewat SSO = keluar juga dari PMC; tanpa itu "Masuk" berikutnya langsung tersambung lagi.
  const lewatSso = !!req.session.pmcSid && Sso.aktif();
  req.session.destroy(() => {
    res.clearCookie('crm.sid');
    res.redirect(lewatSso ? `${Sso.setelan().issuer}/logout?client_id=${encodeURIComponent(Sso.setelan().id)}` : '/auth/masuk?keluar=1');
  });
};
