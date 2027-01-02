'use strict';
// Test kueri terhadap MySQL sungguhan: npm run test:db. Membuat DB sementara sendiri lalu menghapusnya;
// DB di .env tidak disentuh. Butuh user MySQL yang boleh CREATE DATABASE, jadi tidak ikut `npm test`.
const { test, before, after } = require('node:test');
const assert = require('node:assert');
const path = require('path');
const { execFileSync } = require('child_process');

const AKAR = path.join(__dirname, '../..');
require('dotenv').config({ path: path.join(AKAR, '.env') });
if (process.env.NODE_ENV === 'production' || process.env.APP_ENV === 'production') throw new Error('test:db tidak boleh dijalankan di produksi');
const DB = `crm_test_${process.pid}_${Date.now()}`;
Object.assign(process.env, { DB_NAME: DB, MAIL_ENABLED: 'false', PMC_API_KEY: '', PMC_DB_USER: '', PMC_DB_NAME: '' });
const mysql = require('mysql2/promise');
const { opsi } = require('../../config/dbaman');

const host = !process.env.DB_HOST || process.env.DB_HOST === 'localhost' ? '127.0.0.1' : process.env.DB_HOST;
const sambung = () => mysql.createConnection({ host, port: process.env.DB_PORT, user: process.env.DB_USER, password: process.env.DB_PASS, ...opsi(host) });
const A = 1; const B = 2;
let db; let pool; let Lead; let Kerja; let Kabar; let PmcApi; let Kep;
const q = async (sql, p) => (await db.query(sql, p))[0];
let nomor = 0;

before(async () => {
  const c = await sambung();
  await c.query(`CREATE DATABASE ${DB} CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`);
  await c.end();
  execFileSync(process.execPath, ['migrations/migrate.js'], { cwd: AKAR, env: process.env });
  ({ pool, promisePool: db } = require('../../config/db'));
  Lead = require('../../models/lead.model'); Kerja = require('../../models/kerja.model');
  Kabar = require('../../models/kabarpmc.model'); PmcApi = require('../../models/pmcapi.model'); Kep = require('../../config/kepemilikan');
  for (const id of [A, B]) await q("INSERT INTO crm_user (id, nama, department_id, peran, aktif) VALUES (?, ?, 9, 'staff', 1)", [id, `Sales ${id}`]);
});
after(async () => {
  if (pool) await pool.promise().end();
  const c = await sambung();
  await c.query(`DROP DATABASE IF EXISTS ${DB}`);
  await c.end();
});

async function lead(owner, tahap = 'baru', isi = {}) {
  nomor += 1;
  const phone = `+62812000${String(nomor).padStart(4, '0')}`;
  const { insertId: k } = await q('INSERT INTO crm_kontak (phone_e164, nama) VALUES (?, ?)', [phone, `Uji ${nomor}`]);
  const st = await Lead.stageByKode(tahap);
  const { insertId: id } = await q(
    "INSERT INTO crm_lead (kode, kontak_id, owner_id, stage_id, sumber, kanal, kontak_pertama_at, aktivitas_terakhir_at, created_by) VALUES (?, ?, ?, ?, 'organik', 'instagram', NOW(), NOW(), ?)",
    [`LD-${nomor}`, k, owner, st.id, owner]);
  if (Object.keys(isi).length) await q('UPDATE crm_lead SET ? WHERE id = ?', [isi, id]);
  return { id, k, phone, kode: `LD-${nomor}` };
}
const pindah = async (l, ...kode) => {
  for (const k of kode) {
    const dari = (await Lead.detail(l.id)).stage_id; const ke = (await Lead.stageByKode(k)).id;
    await q('UPDATE crm_lead SET stage_id = ? WHERE id = ?', [ke, l.id]); await Kerja.catatTahap(l.id, dari, ke, A);
  }
};
const closing = (x) => ({ id: 77, kode: 'CL-77', status: 'menunggu_acc', batal: false, marketing_id: A, dibuat_at: '2099-01-01 00:00:00', jamaah: [{ phones: [], crm_lead_ref: null }], ...x });

test('1. kode closing milik sales lain ditolak dan lead tidak berubah', async () => {
  const [a, b, a2] = [await lead(A), await lead(B), await lead(A)];
  PmcApi.closings = async () => ({ closing: [closing({ jamaah: [{ phones: [a.phone], crm_lead_ref: null }] })] });
  assert.equal((await Kabar.tautkanKode(await Lead.detail(a.id), 'CL-77', A)).kode, 'CL-77');
  assert.equal((await Lead.detail(a.id)).sifat, 'menang');
  assert.match((await Kabar.tautkanKode(await Lead.detail(b.id), 'CL-77', B)).tolak, /sales lain/);
  assert.match((await Kabar.tautkanKode(await Lead.detail(a2.id), 'CL-77', A)).tolak, /sudah dipakai/);
  for (const l of [b, a2]) assert.equal((await Lead.detail(l.id)).stage_kode, 'baru');
});

test('1b. kode diisi saat PMC mati, ternyata milik sales lain → antrean sengketa', async () => {
  const b = await lead(B, 'terdaftar', { pmc_closing_kode: 'CL-88', pmc_status: 'menunggu_acc' });
  const c = closing({ id: 88, kode: 'CL-88' });
  await Kabar.terapkan(c); await Kabar.terapkan(c);
  const s = await q('SELECT pemohon_id FROM crm_sengketa WHERE lead_id = ?', [b.id]);
  assert.deepEqual(s.map((r) => r.pemohon_id), [A]);
});

test('2. lead Ditunda ditemukan saat nomor yang sama dicatat lagi; lead terbuka didahulukan', async () => {
  const t = await lead(A, 'ditunda', { ditunda_sampai: '2099-05-01' });
  const d = await Lead.leadTerbukaByKontak(t.k);
  assert.equal(d.id, t.id);
  assert.equal(Kep.keputusanDuplikat(d, B), 'dilindungi');
  const g = await lead(A, 'gagal');
  assert.equal(await Lead.leadTerbukaByKontak(g.k), null);
  const buka = await lead(B); const tunda = await lead(A, 'ditunda');
  await q('UPDATE crm_lead SET kontak_id = ? WHERE id = ?', [buka.k, tunda.id]);
  assert.equal((await Lead.leadTerbukaByKontak(buka.k)).id, buka.id);
});

test('3. funnel menghitung tahap terjauh dari riwayat', async () => {
  const Analisa = require('../../models/analisa.model'); const { funnel } = require('../../config/sasaran');
  const S = 30; await q("INSERT INTO crm_user (id, nama, department_id, peran, aktif) VALUES (30, 'Sales 30', 9, 'staff', 1)");
  await lead(S);
  await pindah(await lead(S), 'penawaran', 'gagal');
  await pindah(await lead(S), 'penawaran', 'ditunda');
  await pindah(await lead(S), 'siap_daftar', 'terdaftar', 'siap_daftar'); // closing ditolak: bukan Terdaftar
  const f = await Analisa.funnel('2000-01-01 00:00:00', '2099-12-31 23:59:59', [S]);
  const kum = Object.fromEntries(funnel(f.rows, f.puncak).map((s) => [s.kode, s.kum]));
  assert.deepEqual([kum.baru, kum.penawaran, kum.siap_daftar, kum.terdaftar], [4, 3, 1, 0]);
});

test('4. menunda tugas yang sudah terlambat tetap dihitung terlambat', async () => {
  const Laporan = require('../../models/laporan.model'); const Analisa = require('../../models/analisa.model');
  const S = 40; await q("INSERT INTO crm_user (id, nama, department_id, peran, aktif) VALUES (40, 'Sales 40', 9, 'staff', 1)");
  const at = (hari) => q('SELECT DATE_FORMAT(NOW() + INTERVAL ? DAY, "%Y-%m-%d 23:59:00") AS t', [hari]).then((r) => r[0].t);
  const l = await lead(S); const l2 = await lead(S); const baru = { jenis: 'chat_wa', hanyaTanggal: true };
  await Kerja.setLangkah(l.id, S, { ...baru, at: await at(-3) }, S);
  await Kerja.setLangkah(l.id, S, { ...baru, at: await at(3) }, S); // ditunda setelah lewat
  await Kerja.setLangkah(l2.id, S, { ...baru, at: await at(2) }, S);
  await Kerja.setLangkah(l2.id, S, { ...baru, at: await at(4) }, S); // dijadwal ulang sebelum lewat
  const r = await Laporan.sasaran([S], '2000-01-01', '2099-12-31');
  assert.deepEqual([r.tugasTepat, r.tugasJatuh], [0, 1]);
  const [k] = await Analisa.kinerja('2000-01-01 00:00:00', '2099-12-31 23:59:59', [S]);
  assert.deepEqual([Number(k.tugas_tepat), Number(k.tugas_selesai)], [0, 1]);
});

test('5. pengingat serah terima tidak membatalkan rencana admin', async () => {
  const l = await lead(A, 'siap_daftar'); const kosong = await lead(A, 'siap_daftar');
  const rencana = { jenis: 'telepon', judul: 'Telepon suami', at: '2099-01-09 23:59:00', hanyaTanggal: true };
  await Kerja.setLangkah(l.id, A, rencana, A);
  for (const x of [l, kosong]) await q('INSERT INTO crm_handover (lead_id, user_id, created_at) VALUES (?, ?, NOW() - INTERVAL 2 DAY)', [x.id, A]);
  await Kabar.ingatkanHandover(); await Kabar.ingatkanHandover();
  assert.equal((await Kerja.langkahUtama(l.id)).judul, 'Telepon suami');
  let p = await Kerja.pengingat(l.id);
  assert.deepEqual(p.map((t) => t.judul), ['Selesaikan closing di PMC']);
  assert.equal((await Kerja.langkahUtama(kosong.id)).judul, 'Selesaikan closing di PMC');
  // Menunda pengingat tidak menyentuh rencana, dan rencana tidak bisa ditunda lewat jalur pengingat.
  assert.equal(await Kerja.tundaPengingat(p[0].id, l.id, { at: '2099-01-05 23:59:00', hanyaTanggal: true }, A), true);
  assert.equal(await Kerja.tundaPengingat((await Kerja.langkahUtama(l.id)).id, l.id, rencana, A), false);
  p = await Kerja.pengingat(l.id);
  assert.deepEqual([p.length, p[0].jatuh_tempo_at], [1, '2099-01-05 23:59:00']);
  // Closing tercatat → pengingat ikut selesai.
  await Kabar.terapkan(closing({ id: 99, kode: 'CL-99', jamaah: [{ phones: [], crm_lead_ref: l.kode }] }));
  assert.equal((await Kerja.pengingat(l.id)).length, 0);
});
