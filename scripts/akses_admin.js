#!/usr/bin/env node
'use strict';
/**
 * Beri satu akun PMC akses admin CRM. PMC hanya dibaca; sandi tidak disentuh.
 *   npm run akses:admin -- email@contoh.id            # periksa saja, tidak menulis
 *   npm run akses:admin -- email@contoh.id --jalan    # beri akses (aman diulang)
 *   npm run akses:admin -- email@contoh.id --cabut    # cabut akses
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const dbpmc = require('../config/dbpmc');
const PmcAkun = require('../models/pmcakun.model');
const Akses = require('../models/akseskhusus.model');
const CrmUser = require('../models/crmuser.model');

async function jalan() {
  const arg = process.argv.slice(2);
  const email = String(arg.find((a) => !a.startsWith('--')) || '').trim().toLowerCase();
  const asing = arg.filter((a) => a.startsWith('--') && !['--jalan', '--cabut'].includes(a));
  if (!email.includes('@') || asing.length || (arg.includes('--jalan') && arg.includes('--cabut'))) {
    throw new Error('Pakai: npm run akses:admin -- <email> [--jalan | --cabut]');
  }
  if (!dbpmc.aktif()) throw new Error('PMC_DB_* di .env belum diisi.');

  const u = await PmcAkun.cariUntukLogin(email);
  if (!u || String(u.email || '').trim().toLowerCase() !== email) throw new Error(`Akun PMC dengan email ${email} tidak ditemukan.`);
  console.log(`Akun PMC   : #${u.id} ${u.nama_lengkap} (${u.level_name || 'tanpa jabatan'})
Database   : ${process.env.DB_NAME} · ${process.env.APP_ENV}
Peran kini : ${(await Akses.peranLogin(u)) || 'tidak punya akses'}`);

  if (arg.includes('--cabut')) {
    const n = await Akses.cabut(u.id);
    console.log(n ? 'Akses khusus dicabut. Sesi yang masih terbuka berlaku sampai habis (paling lama 12 jam).' : 'Akun ini tidak punya akses khusus.');
    return;
  }
  if (Number(u.status) !== 1 || Number(u.is_resigning) === 1) throw new Error('Akun PMC ini nonaktif. Tidak ada yang ditulis.');
  if (!arg.includes('--jalan')) {
    console.log('\nPEMERIKSAAN SAJA, tidak ada yang ditulis. Tambahkan --jalan untuk memberi akses admin.');
    return;
  }
  await Akses.beri(u.id, 'admin');
  await CrmUser.simpanDariPmc(u, 'admin');
  console.log('\nBERHASIL: peran admin. Masuk memakai akun dan sandi PMC seperti biasa.');
}

jalan().catch((e) => { console.error('GAGAL:', e.message || e.code); process.exitCode = 1; }).finally(() => process.exit());
