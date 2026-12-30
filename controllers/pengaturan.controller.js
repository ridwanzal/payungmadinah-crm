'use strict';

// Pengaturan CRM (CSO/Manager): template WA, kampanye, jendela kepemilikan (PRD 07 COMM-04/10, 03 LEAD-21).
const { promisePool } = require('../config/db');
const Lead = require('../models/lead.model');
const Kerja = require('../models/kerja.model');
const S = require('../config/sumber');
const CrmUser = require('../models/crmuser.model');
const Email = require('../models/email.model');
const KE = require('../config/email');
const Antrean = require('../services/mail.queue');
const Notif = require('../services/email.notifikasi');

const boleh = (u) => !!u && ['cso', 'manager', 'admin'].includes(u.peran);
const teks = (v, max) => { const s = String(v == null ? '' : v).trim(); return s ? s.slice(0, max || 255) : null; };

exports.cek = (req, res, next) => {
  if (boleh(req.session.user)) return next();
  return res.status(403).render('error', { title: 'Tidak diizinkan', message: 'Pengaturan hanya untuk Manager/CSO.' });
};

const STATUS_EMAIL = {
  menunggu: { label: 'Menunggu', warna: 'gray' }, mengirim: { label: 'Mengirim', warna: 'gray' }, terkirim: { label: 'Terkirim', warna: 'green' },
  gagal: { label: 'Gagal', warna: 'red' }, diblokir: { label: 'Tidak dikirim', warna: 'red' },
};
async function dataEmail() {
  const [jumlah, rows, saklar] = await Promise.all([Email.ringkasan(), Email.terakhir(),
    Promise.all(KE.KATEGORI.map(async (k) => ({ ...k, aktif: (await Lead.setting(`email_${k.key}`, '1')) !== '0' })))]);
  const label = Object.fromEntries(KE.KATEGORI.map((k) => [k.key, k.label]));
  return {
    status: Antrean.status(), saklar,
    jumlah: { menunggu: (jumlah.menunggu || 0) + (jumlah.mengirim || 0), terkirim: jumlah.terkirim || 0, gagal: (jumlah.gagal || 0) + (jumlah.diblokir || 0) },
    rows: rows.map((r) => ({ ...r, waktu: String(r.created_at).slice(0, 16), kategoriLabel: label[r.kategori] || 'Email uji', st: STATUS_EMAIL[r.status], bisaUlang: ['gagal', 'diblokir'].includes(r.status) })),
  };
}

exports.halaman = async (req, res, next) => {
  try {
    const [templates, kampanyeRows, jendela, penawaranHari, penawaranSyarat] = await Promise.all([
      Kerja.templates(true),
      promisePool.query('SELECT * FROM crm_kampanye ORDER BY aktif DESC, kode').then(([r]) => r),
      Lead.setting('jendela_milik_hari', 14), Lead.setting('penawaran_hari', 3), Lead.setting('penawaran_syarat', ''),
    ]);
    const tab = ['template', 'kampanye', 'aturan', 'email'].includes(req.query.tab) ? req.query.tab : 'template';
    res.render('pages/pengaturan', {
      title: 'Pengaturan',
      templates, kampanye: kampanyeRows.map((k) => ({ ...k, sumberLabel: S.label(S.SUMBER, k.sumber), kanalLabel: S.label(S.KANAL, k.kanal) })), jendela, penawaranHari, penawaranSyarat,
      opsi: { sumber: S.SUMBER, kanal: S.KANAL },
      tab,
      email: tab === 'email' ? await dataEmail() : null,
    });
  } catch (e) { next(e); }
};

exports.simpanTemplate = async (req, res, next) => {
  try {
    const b = req.body;
    const nama = teks(b.nama, 64);
    const isi = teks(b.isi, 2000);
    if (!nama || !isi) { req.session.pesan = { jenis: 'galat', teks: 'Nama dan isi template wajib.' }; return res.redirect('/pengaturan?tab=template'); }
    const id = parseInt(b.id, 10) || null;
    const kode = id ? null : (teks(b.kode, 32) || nama).toLowerCase().replace(/[^a-z0-9]+/g, '_').slice(0, 28) + '_' + Date.now().toString(36).slice(-3);
    await Kerja.simpanTemplate({ id, kode, nama, tujuan: teks(b.tujuan, 32), isi, urutan: parseInt(b.urutan, 10) || 0, aktif: b.aktif === '1' });
    await Lead.audit(req, 'template_simpan', 'template', id, nama);
    req.session.pesan = { jenis: 'sukses', teks: 'Template disimpan.' };
    return res.redirect('/pengaturan?tab=template');
  } catch (e) { next(e); }
};

exports.simpanKampanye = async (req, res, next) => {
  try {
    const b = req.body;
    const kode = teks(b.kode, 32);
    if (!kode || !/^[A-Za-z0-9][A-Za-z0-9_-]{2,30}$/.test(kode) || !S.ada(S.SUMBER, b.sumber) || !S.ada(S.KANAL, b.kanal)) {
      req.session.pesan = { jenis: 'galat', teks: 'Kode (3–31 huruf/angka/-), sumber dan kanal wajib.' };
      return res.redirect('/pengaturan?tab=kampanye');
    }
    await promisePool.query(
      `INSERT INTO crm_kampanye (kode, nama, sumber, kanal, aktif) VALUES (?, ?, ?, ?, ?)
       ON DUPLICATE KEY UPDATE nama = VALUES(nama), sumber = VALUES(sumber), kanal = VALUES(kanal), aktif = VALUES(aktif)`,
      [kode.toUpperCase(), teks(b.nama, 128) || kode.toUpperCase(), b.sumber, b.kanal, b.aktif === '0' ? 0 : 1]
    );
    await Lead.audit(req, 'kampanye_simpan', 'kampanye', null, kode);
    req.session.pesan = { jenis: 'sukses', teks: 'Kampanye disimpan.' };
    return res.redirect('/pengaturan?tab=kampanye');
  } catch (e) { next(e); }
};

exports.simpanAturan = async (req, res, next) => {
  try {
    if (req.body.jenis === 'penawaran') {
      const hari = parseInt(req.body.penawaran_hari, 10);
      if (!(hari >= 1 && hari <= 30)) { req.session.pesan = { jenis: 'galat', teks: 'Masa berlaku penawaran 1–30 hari.' }; return res.redirect('/pengaturan?tab=aturan'); }
      await Lead.simpanSetting('penawaran_hari', hari);
      await Lead.simpanSetting('penawaran_syarat', teks(req.body.penawaran_syarat, 2000) || '');
      await Lead.audit(req, 'setting', 'setting', null, `penawaran_hari=${hari}, syarat penawaran`);
      req.session.pesan = { jenis: 'sukses', teks: 'Aturan penawaran disimpan. Berlaku untuk penawaran yang dibuat setelah ini.' };
      return res.redirect('/pengaturan?tab=aturan');
    }
    const n = parseInt(req.body.jendela_milik_hari, 10);
    if (!Number.isFinite(n) || n < 1 || n > 90) { req.session.pesan = { jenis: 'galat', teks: 'Jendela kepemilikan 1–90 hari.' }; return res.redirect('/pengaturan?tab=aturan'); }
    await Lead.simpanSetting('jendela_milik_hari', n);
    await Lead.audit(req, 'setting', 'setting', null, `jendela_milik_hari=${n}`);
    req.session.pesan = { jenis: 'sukses', teks: 'Aturan disimpan.' };
    return res.redirect('/pengaturan?tab=aturan');
  } catch (e) { next(e); }
};

// ---------------------------------------------------------------- email
const keEmail = (req, res, jenis, isi) => { req.session.pesan = { jenis, teks: isi }; return res.redirect('/pengaturan?tab=email'); };

exports.simpanEmail = async (req, res, next) => {
  try {
    const nyala = KE.KATEGORI.filter((k) => req.body[k.key] === '1').map((k) => k.key);
    for (const k of KE.KATEGORI) await Lead.simpanSetting(`email_${k.key}`, nyala.includes(k.key) ? '1' : '0');
    await Lead.audit(req, 'setting', 'setting', null, `email aktif: ${nyala.join(', ') || '-'}`);
    return keEmail(req, res, 'sukses', 'Pilihan email disimpan.');
  } catch (e) { next(e); }
};

exports.ujiEmail = async (req, res, next) => {
  try {
    const st = Antrean.status();
    if (!st.siap) return keEmail(req, res, 'galat', `Email belum aktif. ${st.alasan}`);
    const saya = await CrmUser.byId(req.session.user.id);
    if (!saya || !saya.email) return keEmail(req, res, 'galat', 'Akun Anda belum punya alamat email di PMC.');
    if (!await Notif.uji(saya)) return keEmail(req, res, 'galat', 'Email uji tidak dikirim. Lihat keterangannya di daftar di bawah.');
    return keEmail(req, res, 'info', `Email uji untuk ${saya.email} masuk antrean. Muat ulang halaman ini untuk melihat hasilnya.`);
  } catch (e) { next(e); }
};

exports.lanjutkanEmail = async (req, res, next) => {
  try {
    Antrean.lanjutkan();
    await Lead.audit(req, 'email_lanjutkan', 'email', null, null);
    return keEmail(req, res, 'info', 'Pengiriman email dilanjutkan.');
  } catch (e) { next(e); }
};

exports.ulangEmail = async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const ke = await Email.ulang(id);
    if (!ke) return keEmail(req, res, 'galat', 'Email itu tidak bisa dikirim ulang.');
    await Lead.audit(req, 'email_ulang', 'email', id, ke);
    setImmediate(Antrean.kuras);
    return keEmail(req, res, 'info', `Email untuk ${ke} masuk antrean lagi.`);
  } catch (e) { next(e); }
};
