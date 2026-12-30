'use strict';

// Paket = data Occupancy Trip PMC, baca saja (PRD 05 §2). Yang mengubah tetap Master Trip di PMC.
const PmcApi = require('../models/pmcapi.model');
const P = require('../config/paket');

const { asal: pmcAsal } = require('../config/pmcurl');
const belum = (res) => res.render('pages/menunggu', {
  title: 'Paket', judul: 'Paket', ikon: 'plane',
  ket: 'Kunci API PMC belum diisi. Minta IT menjalankan npm run crm:kunci di server PMC, lalu mengisi PMC_API_KEY di CRM.',
});

exports.daftar = async (req, res, next) => {
  if (!PmcApi.aktif()) return belum(res);
  try {
    const f = P.bacaFilter(req.query);
    let hasil = null;
    try { hasil = await PmcApi.paket(f.lingkup === 'semua'); } catch (e) { console.error('[paket]', e.message); }
    const semua = hasil ? hasil.data.map(P.hias) : [];
    const trips = P.saring(semua, f);
    return res.render('pages/paket/daftar', {
      title: 'Paket', galat: !hasil, basi: !!hasil && hasil.basi, per: hasil && new Date(hasil.at),
      f, adaFilter: Object.keys(f).some((k) => k !== 'lingkup'),
      opsi: P.opsi(semua), bulan: P.perBulan(trips), ringkas: P.ringkas(trips), pmcAsal: pmcAsal(),
    });
  } catch (e) { return next(e); }
};

exports.detail = async (req, res, next) => {
  if (!PmcApi.aktif()) return belum(res);
  try {
    const id = Number(req.params.id);
    const cari = async (semua) => (await PmcApi.paket(semua)).data.find((t) => t.id === id);
    let t;
    try {
      t = (await cari(false)) || (await cari(true));
    } catch (e) {
      console.error('[paket]', e.message);
      return res.status(503).render('error', { title: 'Paket', message: 'Data paket dari PMC belum bisa dimuat. Coba lagi sebentar.' });
    }
    if (!t) return res.status(404).render('404', { title: 'Paket tidak ditemukan' });
    let jamaah = null;
    try {
      jamaah = (await PmcApi.jamaahTrip(id, req.session.user.id)).map((j) => ({ ...j, ...(P.CLOSING[j.status] || { label: '–', badge: 'pm-badge-gray' }) }));
    } catch (e) { console.error('[paket jamaah]', e.message); }
    return res.render('pages/paket/detail', { title: t.nama, t: P.hias(t), jamaah, pmcAsal: pmcAsal() });
  } catch (e) { return next(e); }
};
