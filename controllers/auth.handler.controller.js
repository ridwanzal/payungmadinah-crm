'use strict';

// POST /auth/masuk — login SEMENTARA memakai akun PMC (sebelum SSO, PRD 01).
// Sandi dicocokkan ke hash di tabel users PMC lewat koneksi read-only; CRM tidak
// pernah menyimpan sandi. Hapus berkas ini (dan config/dbpmc.js) saat SSO aktif.
const bcrypt = require('bcrypt');
const dbpmc = require('../config/dbpmc');
const Laju = require('../config/loginlaju');
const { beranda } = require('../config/peran');
const PmcAkun = require('../models/pmcakun.model');
const CrmUser = require('../models/crmuser.model');
const AksesKhusus = require('../models/akseskhusus.model');
const StatusAkun = require('../models/statusakun.model');
const Contoh = require('../config/logincontoh');

/** Baris users PMC → req.session.user. Dipakai login akun PMC & SSO. */
const sesiDari = (u, peran) => ({
  id: u.id,
  nama: u.nama_lengkap || u.credential,
  credential: u.credential,
  department_id: u.department_id,
  level_id: u.level_id,
  level_name: u.level_name,
  level_order: u.level_order,
  branch_id: u.branch_id,
  branch_city: u.branch_city,
  peran,
});
exports.sesiDari = sesiDari;

const MAKS_GAGAL_IP = 20;
const SALAH = 'Akun atau kata sandi salah.';

function nextAman(n) {
  return typeof n === 'string' && n.startsWith('/') && !n.startsWith('//') && !n.includes(':') && !n.includes('\\') ? n : '/';
}

exports.masuk = async (req, res) => {
  const next = nextAman(req.body.next);
  const credential = String(req.body.credential || '').trim();
  const sandi = String(req.body.password || '');
  const ip = String(req.ip || '').slice(0, 64);
  const identitas = Laju.kunciIdentitas(credential);

  const gagal = (pesan) => {
    req.session.pesanMasuk = pesan;
    req.session.credMasuk = credential.slice(0, 128);
    req.session.save(() => res.redirect('/auth/masuk' + (next !== '/' ? '?next=' + encodeURIComponent(next) : '')));
  };

  // DEV: user contoh hasil seed (npm run seed:user), tanpa PMC.
  if (Contoh.aktif() && Contoh.idDari(credential)) {
    try {
      const n = await CrmUser.jumlahGagal(identitas, ip, Laju.JENDELA_MENIT);
      if (Laju.terkunci(n.per_akun) || n.per_ip >= MAKS_GAGAL_IP) return gagal(`Terlalu banyak percobaan gagal. Coba lagi ${Laju.JENDELA_MENIT} menit lagi.`);
      const c = await CrmUser.byId(Contoh.idDari(credential));
      if (!c || !c.aktif || !c.peran || !(await Contoh.sandiCocokUntuk(c.id, sandi))) { await CrmUser.catatGagal(identitas, ip); return gagal(SALAH); }
      await CrmUser.bersihkanGagal(identitas);
      const user = { id: c.id, nama: c.nama, credential: c.email || 'contoh' + c.id, department_id: c.department_id, level_name: c.level_nama, level_order: c.level_order, branch_id: c.branch_id, branch_city: c.branch_kota, peran: c.peran };
      return req.session.regenerate((err) => {
        if (err) return res.status(500).send('Gagal membuat sesi');
        req.session.user = user;
        req.session.loginAt = Date.now();
        req.session.save(() => res.redirect(next === '/' ? beranda(user.peran) : next));
      });
    } catch (err) {
      console.error('[auth.contoh]', err.code || err.message);
      return gagal('Gagal menghubungi database CRM. Coba lagi sebentar.');
    }
  }

  if (!dbpmc.aktif()) return gagal('Login akun PMC belum dikonfigurasi. Hubungi IT.');
  if (!credential || !sandi) return gagal('Isi akun dan kata sandi.');

  try {
    const n = await CrmUser.jumlahGagal(identitas, ip, Laju.JENDELA_MENIT);
    if (Laju.terkunci(n.per_akun) || n.per_ip >= MAKS_GAGAL_IP) {
      return gagal(`Terlalu banyak percobaan gagal. Coba lagi ${Laju.JENDELA_MENIT} menit lagi.`);
    }

    const u = await PmcAkun.cariUntukLogin(credential);
    const cocok = u && u.password ? await bcrypt.compare(sandi, u.password.replace(/^\$2y\$/, '$2b$')) : false;
    if (!cocok) {
      await CrmUser.catatGagal(identitas, ip);
      return gagal(SALAH);
    }
    if (Number(u.status) !== 1 || Number(u.is_resigning) === 1) {
      return gagal('Akun PMC Anda nonaktif. Hubungi HR/IT.');
    }
    const peran = await AksesKhusus.peranLogin(u);
    if (!peran) return gagal('Akun Anda tidak punya akses CRM (khusus tim Sales dan pimpinan).');

    await CrmUser.bersihkanGagal(identitas);
    await CrmUser.simpanDariPmc(u, peran);

    const user = sesiDari(u, peran);
    StatusAkun.lupakan(u.id);
    // Anti session fixation: ID sesi baru setelah login.
    req.session.regenerate((err) => {
      if (err) return res.status(500).send('Gagal membuat sesi');
      req.session.user = user;
      req.session.loginAt = Date.now();
      req.session.save(() => res.redirect(next === '/' ? beranda(user.peran) : next));
    });
  } catch (err) {
    console.error('[auth.masuk]', err.code || err.message);
    return gagal('Gagal menghubungi data akun PMC. Coba lagi sebentar.');
  }
};
