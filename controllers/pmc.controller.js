'use strict';

// Data PMC di CRM: panel Closing PMC pada lead, serah terima ke Tambah Closing, Jamaah Saya (PRD 05 §5, 06).
const { promisePool } = require('../config/db');
const PmcApi = require('../models/pmcapi.model');
const Lead = require('../models/lead.model');
const Kerja = require('../models/kerja.model');
const Penawaran = require('../models/penawaran.model');
const Lingkup = require('../config/lingkup');
const PmcUrl = require('../config/pmcurl');
const { asalClosing } = require('../config/kabarpmc');
const J = require('../config/jamaahsaya');
const Analisa = require('../models/analisa.model');
const paginate = require('../utils/pagination');

const catatGalat = (di) => (e) => { console.error(`[${di}]`, e.message); return null; };

/** Potongan HTML panel, dimuat menyusul supaya halaman lead tidak menunggu PMC. */
exports.panelLead = async (req, res, next) => {
  try {
    const user = req.session.user;
    const lead = await Lead.detail(Number(req.params.id));
    if (!lead || !Lingkup.bolehLihat(user, lead, (await Lead.helpers(lead.id)).map((h) => h.user_id))) return res.status(404).end();
    if (!PmcApi.aktif()) return res.status(204).end();
    const [riwayat, daftar] = await Promise.all([
      lead.phone_e164 && !lead.pmc_closing_id ? PmcApi.cekJamaah(lead.phone_e164).catch(catatGalat('cek jamaah')) : null,
      lead.pmc_closing_id ? PmcApi.pendaftaran(user.id, { closing_id: lead.pmc_closing_id }).catch(catatGalat('pendaftaran')) : [],
    ]);
    return res.render('pages/lead/panel-pmc', {
      layout: false, riwayat: riwayat && riwayat.ada ? riwayat : null, daftar: (daftar || []).map((r) => J.hias(r, PmcUrl.asal())), galat: !daftar,
    });
  } catch (e) { return next(e); }
};

/** Buat draf Tambah Closing di PMC lalu buka formnya. Closing tetap lahir hanya di PMC. */
exports.serahTerima = async (req, res, next) => {
  try {
    const user = req.session.user;
    const lead = await Lead.detail(Number(req.params.id));
    if (!lead) return res.status(404).render('404', { title: 'Lead tidak ditemukan' });
    const gagal = (teks) => { req.session.pesan = { jenis: 'galat', teks }; return res.redirect(`/lead/${lead.id}#pmc`); };
    if (Number(lead.owner_id) !== Number(user.id)) return gagal('Hanya pemilik lead yang bisa mendaftarkan, karena closing tercatat atas nama yang membukanya di PMC.');
    if (lead.sifat !== 'buka') return gagal('Buka kembali lead ini sebelum mendaftarkan.');
    const anggota = await Lead.anggota(lead.id);
    const pilih = new Set([].concat(req.body.ikut || []).map(String));
    const diterima = (await Penawaran.byLead(lead.id)).find((p) => p.status === 'diterima');
    const opsi = diterima && diterima.opsi[diterima.opsi_dipilih || 0];
    const paket = { tier: opsi ? opsi.tier : '', tipe_kamar: opsi ? opsi.kamar : lead.tipe_kamar || '' };
    const jamaah = [
      ...(pilih.has('kontak') ? [{ nama: lead.nama, phone: lead.phone_e164, jenis_kelamin: lead.jenis_kelamin, kota: lead.kota, ...paket }] : []),
      ...anggota.filter((a) => pilih.has(String(a.id))).map((a) => ({ nama: a.nama, phone: a.phone_e164, ...paket })),
    ].filter((a) => a.nama);
    if (!jamaah.length) return gagal('Pilih minimal satu jamaah yang sudah ada namanya.');
    let h;
    try {
      h = await PmcApi.handover(user.id, { lead_ref: lead.kode, trip_id: Number(req.body.trip_id) || null, asal_closing: asalClosing(lead), anggota: jamaah });
    } catch (e) {
      console.error('[serah terima]', e.message);
      return gagal(e.pesanPmc || 'PMC sedang tidak bisa dihubungi. Coba lagi sebentar.');
    }
    if (!String(h.jalur).startsWith('/sales/closing?')) throw new Error('Alamat serah terima PMC tidak dikenal');
    await promisePool.query('INSERT INTO crm_handover (lead_id, user_id) VALUES (?, ?)', [lead.id, user.id]);
    await Kerja.sistem(lead.id, `Dibawa ke Tambah Closing PMC (${jamaah.length} jamaah)`, user.id);
    await Lead.audit(req, 'serah_terima', 'lead', lead.id, lead.kode);
    return res.redirect(303, PmcUrl.asal() + h.jalur);
  } catch (e) { return next(e); }
};

exports.jamaahSaya = async (req, res, next) => {
  try {
    const user = req.session.user;
    const pemimpin = Lingkup.pemimpin(user);
    const title = pemimpin ? 'Jamaah Tim' : 'Jamaah Saya';
    const f = pemimpin ? J.bacaFilterTim(req.query) : J.bacaFilter(req.query);
    const dasar = { title, f, pilihan: J.SARING, pemimpin, url: { mendatang: J.tautan(f, { periode: '' }), semua: J.tautan(f, { periode: 'semua' }) } };
    if (!PmcApi.aktif()) return res.render('pages/menunggu', { title, judul: title, ikon: 'user-check', ket: 'Kunci API PMC belum diisi (PMC_API_KEY). Hubungi IT.' });
    let semua;
    try { semua = await PmcApi.pendaftaran(user.id, { periode: f.periode }); } catch (e) {
      console.error('[jamaah saya]', e.message);
      return res.render('pages/jamaah-saya', { ...dasar, galat: e.pesanPmc || 'PMC sedang tidak bisa dihubungi. Coba lagi sebentar.' });
    }
    const baris = semua.map((r) => J.hias(r, PmcUrl.asal()));
    if (pemimpin) return res.render('pages/jamaah-saya', { ...dasar, ...tampilanTim(J.denganCabang(baris, await Analisa.cabangPengguna()), f, req.query.page) });
    const cocok = J.saring(baris, f);
    return res.render('pages/jamaah-saya', { ...dasar, ringkas: J.ringkas(baris), jumlah: cocok.length, batas: J.BATAS, terpotong: cocok.length > J.BATAS, bulan: J.perBulan(cocok.slice(0, J.BATAS), cocok) });
  } catch (e) { return next(e); }
};

/** Pimpinan: ringkasan per cabang → per sales, saringan, dan pembagian halaman. Lingkup sudah dibatasi PMC. */
function tampilanTim(baris, f, page) {
  const cabang = J.rekap(baris, 'cabang');
  const secabang = J.saringTim(baris, { cabang: f.cabang, sales: null });
  const sales = J.rekap(secabang, 'sales');
  const menurut = f.cabang === null && cabang.length > 1 ? 'cabang' : 'sales';
  const lingkup = J.saringTim(secabang, f);
  const cocok = J.saring(lingkup, f);
  const halaman = paginate({ page, perPage: J.PER_HALAMAN, total: cocok.length, query: J.kueri(f) });
  const nama = (a, b) => a.nama.localeCompare(b.nama, 'id');
  return {
    ringkas: J.ringkas(lingkup), halaman,
    bulan: J.perBulan(cocok.slice(halaman.offset, halaman.offset + halaman.perPage), cocok),
    pilihCabang: cabang.length > 1 || f.cabang !== null ? [...cabang].sort(nama) : null, pilihSales: [...sales].sort(nama),
    rekapCabang: menurut === 'cabang',
    urlSemuaCabang: f.cabang !== null ? J.tautan(f, { cabang: null, sales: null }) : null,
    rekap: (menurut === 'cabang' ? cabang : sales).map((g) => ({
      ...g, aktif: menurut === 'sales' && g.id === f.sales, url: J.tautan(f, menurut === 'cabang' ? { cabang: g.id, sales: null } : { sales: g.id === f.sales ? null : g.id }),
    })),
  };
}
