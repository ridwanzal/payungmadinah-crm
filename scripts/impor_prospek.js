#!/usr/bin/env node
'use strict';
/**
 * Impor Prospek PMC → lead CRM (PRD 02 §7). Dibaca lewat API PMC, bukan DB.
 *   npm run impor:prospek                 # simulasi: hanya laporan, tidak menulis apa pun
 *   npm run impor:prospek -- --jalan      # menulis. Dijalankan ulang aman: yang sudah masuk dilewati
 */
require('dotenv').config({ path: require('path').join(__dirname, '..', '.env') });
const { promisePool } = require('../config/db');
const PmcApi = require('../models/pmcapi.model');
const Model = require('../models/imporprospek.model');
const { petakan } = require('../config/imporprospek');

const tambah = (peta, k) => { peta[k] = (peta[k] || 0) + 1; };

async function jalan() {
  const tulis = process.argv.includes('--jalan');
  if (!PmcApi.aktif()) throw new Error('PMC_API_KEY belum diisi.');
  const semua = [];
  for (let id = 0; ;) {
    const d = await PmcApi.prospek(id);
    if (!d.length) break;
    semua.push(...d);
    id = d[d.length - 1].id;
  }
  const [ada, orang, nomor] = await Promise.all([Model.sudahAda(), Model.pengguna(), Model.nomorTerpakai()]);
  const r = { masuk: 0, sudahAda: 0, tanpaNomor: 0, denganBulan: 0, bentrok: [], pemilikTakDikenal: [], gagal: [], tahap: {}, pemilik: {}, bulan: {} };
  for (const p of semua) {
    if (ada.has(p.id)) { r.sudahAda += 1; continue; }
    const d = petakan(p);
    const o = orang.get(d.ownerId);
    if (!o) { r.pemilikTakDikenal.push(p.id); continue; }
    // Nomor yang sudah jadi lead terbuka di CRM: tidak digandakan, dilaporkan untuk diperiksa.
    if (d.kontak.phone && nomor.has(d.kontak.phone)) { r.bentrok.push(p.id); continue; }
    if (tulis) {
      try { await Model.simpan(d, o.branch_id); } catch (e) { r.gagal.push(`#${p.id}: ${e.code || e.message}`); continue; }
    }
    r.masuk += 1;
    if (!d.kontak.phone) r.tanpaNomor += 1;
    if (d.minat.length) r.denganBulan += 1;
    tambah(r.tahap, d.lead.stage); tambah(r.pemilik, `${o.nama}${o.aktif ? '' : ' (nonaktif)'}`); tambah(r.bulan, d.lead.kontakPertama.slice(0, 7));
  }
  const daftar = (o) => Object.entries(o).sort((a, b) => b[1] - a[1]).map(([k, n]) => `  ${String(n).padStart(5)}  ${k}`).join('\n');
  const id = (a) => (a.length ? ` (id ${a.slice(0, 15).join(', ')}${a.length > 15 ? ', …' : ''})` : '');
  console.log(`${tulis ? 'IMPOR' : 'SIMULASI, tidak ada yang ditulis'}
Prospek di PMC            : ${semua.length}
${tulis ? 'Masuk' : 'Akan masuk'} sebagai lead : ${r.masuk}
Sudah pernah diimpor      : ${r.sudahAda}
Nomor sudah jadi lead CRM : ${r.bentrok.length}${id(r.bentrok)}
Pemilik tak ada di CRM    : ${r.pemilikTakDikenal.length}${id(r.pemilikTakDikenal)}
Gagal disimpan            : ${r.gagal.length}${r.gagal.length ? `\n  ${r.gagal.slice(0, 15).join('\n  ')}` : ''}
Tanpa nomor yang sah      : ${r.tanpaNomor}
Bulan minat terbaca       : ${r.denganBulan}

Per tahap\n${daftar(r.tahap)}\n\nPer pemilik\n${daftar(r.pemilik)}\n\nPer bulan chat pertama\n${daftar(r.bulan)}`);
  if (r.gagal.length) process.exitCode = 1;
}

jalan().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => promisePool.end());
