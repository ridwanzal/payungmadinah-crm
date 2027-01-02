'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const crypto = require('crypto');
const K = require('../../config/kabarpmc');
const Sso = require('../../config/sso');
const P = require('../../config/penawaran');
const J = require('../../config/jamaahsaya');
const I = require('../../config/imporprospek');
const { peranDari } = require('../../config/peran');

test('tanda tangan webhook: badan, waktu, dan rahasia harus cocok', () => {
  const tt = (r, t, b) => `t=${t},v1=${crypto.createHmac('sha256', r).update(`${t}.${b}`).digest('hex')}`;
  const kini = 1800000000;
  assert.equal(K.tandaSah('r', tt('r', kini, '{}'), '{}', kini), true);
  assert.equal(K.tandaSah('r', tt('r', kini, '{}'), '{ }', kini), false);
  assert.equal(K.tandaSah('r', tt('x', kini, '{}'), '{}', kini), false);
  assert.equal(K.tandaSah('r', tt('r', kini - 301, '{}'), '{}', kini), false);
  assert.equal(K.tandaSah('', tt('', kini, '{}'), '{}', kini), false);
  assert.equal(K.tandaSah('r', undefined, '{}', kini), false);
});

const C = { id: 7, kode: 'CL-7', status: 'menunggu_acc', batal: false, marketing_id: 5, dibuat_at: '2026-12-20 10:00:00', jamaah: [{ phones: ['+6281'], crm_lead_ref: null }] };
test('tindakan closing idempoten dan tidak merebut lead yang terikat closing lain', () => {
  const buka = { sifat: 'buka' };
  const terikat = { sifat: 'menang', pmc_closing_id: 7, pmc_closing_kode: 'CL-7', pmc_status: 'menunggu_acc' };
  assert.equal(K.tindakan(buka, C), 'menang');
  assert.equal(K.tindakan(terikat, C), null);
  assert.equal(K.tindakan(terikat, { ...C, status: 'acc' }), 'status');
  assert.equal(K.tindakan(terikat, { ...C, status: 'ditolak' }), 'gagal');
  assert.equal(K.tindakan(terikat, { ...C, batal: true }), 'gagal');
  assert.equal(K.tindakan(terikat, null), 'gagal');
  assert.equal(K.tindakan(buka, { ...C, status: 'ditolak' }), null);
  assert.equal(K.tindakan({ ...terikat, pmc_closing_id: 8 }, C), null);
  assert.equal(K.tindakan({ sifat: 'menang', pmc_closing_id: null, pmc_closing_kode: 'CL-7', pmc_status: 'menunggu_acc' }, C), 'status');
});

test('cocok nomor: chat harus mendahului closing, sales yang sama didahulukan', () => {
  const l = (id, owner, at, sifat = 'buka') => ({ id, owner_id: owner, kontak_pertama_at: at, sifat });
  assert.equal(K.pilihLewatNomor(C, [l(1, 9, '2026-12-01 00:00:00'), l(2, 5, '2026-12-02 00:00:00')]).id, 2);
  assert.equal(K.pilihLewatNomor(C, [l(1, 9, '2026-12-01 00:00:00')]).id, 1);
  assert.equal(K.pilihLewatNomor(C, [l(1, 5, '2026-12-21 00:00:00')]), null);
  assert.equal(K.pilihLewatNomor(C, [l(1, 5, '2026-12-01 00:00:00', 'menang')]), null);
});

test('tautkan kode closing: hanya milik sales yang sama dan belum dipakai lead lain', () => {
  const lead = { kode: 'LD-1', owner_id: 5, phone_e164: '+6281' };
  const lain = { leadLain: { kode: 'LD-9', owner_id: 9 } };
  assert.equal(K.tolakTautan(lead, C), null);
  assert.match(K.tolakTautan({ ...lead, owner_id: 9 }, C), /sales lain/);
  assert.match(K.tolakTautan({ ...lead, phone_e164: '+6299' }, C, lain), /sudah dipakai lead LD-9/);
  assert.equal(K.tolakTautan(lead, C, lain), null); // satu closing sekeluarga: nomornya ada di closing
  const serah = { ...C, jamaah: [{ phones: [], crm_lead_ref: 'LD-1' }] };
  assert.equal(K.tolakTautan({ ...lead, owner_id: 9 }, serah, lain), null);
});
test('closing atas nama sales lain yang dikenali sendiri masuk sengketa', () => {
  assert.equal(K.perluSengketa({ owner_id: 9 }, C, 'kode closing'), true);
  assert.equal(K.perluSengketa({ owner_id: 9 }, C, 'nomor telepon'), true);
  assert.equal(K.perluSengketa({ owner_id: 9 }, C, 'serah terima'), false);
  assert.equal(K.perluSengketa({ owner_id: 5 }, C, 'kode closing'), false);
  assert.equal(K.perluSengketa({ owner_id: 9, pmc_closing_id: 7 }, C, 'kode closing'), false);
});

const S = { issuer: 'http://pmc/sso', id: 'crm', rahasia: 'r'.repeat(32), redirect: 'http://crm/auth/callback' };
const jwt = (isi, r = S.rahasia, alg = 'HS256') => {
  const b = (o) => Buffer.from(JSON.stringify(o)).toString('base64url');
  const x = `${b({ alg })}.${b(isi)}`;
  return `${x}.${alg === 'none' ? '' : crypto.createHmac('sha256', r).update(x).digest('base64url')}`;
};
test('id_token: tanda tangan, iss, aud, exp, dan nonce diperiksa', () => {
  const kini = 1800000000;
  const c = { iss: S.issuer, aud: 'crm', sub: '5', iat: kini, exp: kini + 300, nonce: 'n', name: 'A', pmc: { department_id: 9, level_order: null } };
  const cek = (x, r, alg) => () => Sso.periksaToken(jwt({ ...c, ...x }, r, alg), 'n', S, kini);
  const u = Sso.penggunaDari(cek({})());
  assert.equal(u.id, 5);
  assert.equal(peranDari(u), 'staff');
  assert.throws(cek({}, 'z'.repeat(32)));
  assert.throws(cek({}, S.rahasia, 'none'));
  assert.throws(cek({ iss: 'x' }));
  assert.throws(cek({ aud: 'x' }));
  assert.throws(cek({ exp: kini - 61 }));
  assert.throws(cek({ exp: undefined }));
  assert.throws(cek({ nonce: 'x' }));
  assert.throws(() => Sso.periksaToken('', 'n', S, kini));
});
test('SSO mati bila rahasia kosong/pendek', () => {
  assert.equal(Sso.aktif({ SSO_ISSUER: 'x', SSO_REDIRECT_URI: 'y', SSO_CLIENT_SECRET: '' }), false);
  assert.equal(Sso.aktif({ SSO_ISSUER: 'x', SSO_REDIRECT_URI: 'y', SSO_CLIENT_SECRET: 'r'.repeat(32) }), true);
});

const T = { id: 1, nama: 'Maret', berangkat: '2027-03-10', kota_start: 'CGK', sisa_kursi: 4, harga: [{ tier: 'silver', kamar: 'quad', harga: 30e6 }, { tier: 'infant', kamar: 'quad', harga: 9e6 }] };
test('opsi penawaran: harga dari PMC, kursi cukup, bayi tanpa harga tidak masuk total', () => {
  const x = { tier: 'silver', kamar: 'quad' };
  assert.equal(P.susunOpsi(T, x, { dewasa: 2, anak: 1, bayi: 1 }).opsi.total, 99e6);
  const t = P.susunOpsi({ ...T, harga: T.harga.slice(0, 1) }, x, { dewasa: 1, anak: 0, bayi: 1 }).opsi;
  assert.equal(t.total, 30e6);
  assert.equal(t.bayiMenyusul, true);
  assert.ok(P.susunOpsi(T, x, { dewasa: 5, anak: 0, bayi: 0 }).galat);
  assert.ok(P.susunOpsi(T, { tier: 'silver', kamar: 'double' }, { dewasa: 1, anak: 0, bayi: 0 }).galat);
});
test('harga berubah, kedaluwarsa, tautan mati', () => {
  const o = [P.susunOpsi(T, { tier: 'silver', kamar: 'quad' }, { dewasa: 1, anak: 0, bayi: 0 }).opsi];
  assert.equal(P.berubah(o, [T]), false);
  assert.equal(P.berubah(o, []), true);
  assert.equal(P.berubah(o, [{ ...T, harga: [{ tier: 'silver', kamar: 'quad', harga: 31e6 }] }]), true);
  const p = { status: 'terkirim', berlaku_sampai: '2026-12-29' };
  assert.equal(P.statusKini(p, '2026-12-29'), 'terkirim');
  assert.equal(P.statusKini(p, '2026-12-30'), 'kedaluwarsa');
  assert.equal(P.statusKini({ ...p, status: 'diterima' }, '2026-12-30'), 'diterima');
  assert.equal(P.tautanMati(p, '2027-01-28'), false);
  assert.equal(P.tautanMati(p, '2027-01-29'), true);
  assert.equal(P.perayap('WhatsApp/2.23'), true);
  assert.equal(P.perayap('Mozilla/5.0 (iPhone) Safari/604.1'), false);
});

test('Jamaah Saya: saringan memakai angka PMC', () => {
  const r = (sisa, kurang, hari) => J.hias({ nama: 'A', phone: '+6281234567890', no_pendaftaran: 'X', closing: {}, sales: {}, trip: { nama: 'T', berangkat: '2027-01-05', hari_lagi: hari }, tagihan: { posisi: 'lunas', sisa, tanpa_harga: false }, kurang });
  const b = [r(0, [], 90), r(5, ['Berkas KTP'], 10), r(0, [], -3)];
  assert.deepEqual(J.ringkas(b), { total: 3, belumLunas: 1, kurang: 1, dekat: 1 });
  assert.equal(J.saring(b, J.bacaFilter({ saring: 'dekat' })).length, 1);
  assert.equal(J.bacaFilter({ saring: 'constructor' }).saring, '');
});

test('Jamaah Tim: cabang dari sales, rekap, saringan, dan tautan', () => {
  const r = (sales, sisa, berangkat = '2027-01-05') => ({ nama: 'A', closing: {}, sales: { id: sales, nama: sales && `S${sales}` }, trip: { berangkat, hari_lagi: 5 }, tagihan: { sisa, tanpa_harga: false }, kurang: [] });
  const b = J.denganCabang([r(1, 10), r(1, 0), r(2, 7), r(null, 1)], new Map([[1, { id: 4, kota: 'Bandung' }], [2, { id: 5, kota: 'Solo' }]]));
  assert.deepEqual(J.rekap(b, 'cabang').map((g) => [g.id, g.nama, g.total, g.belumLunas, g.sisa]), [[4, 'Bandung', 2, 1, 10], [5, 'Solo', 1, 1, 7], [0, 'Tanpa cabang', 1, 1, 1]]);
  const f = J.bacaFilterTim({ cabang: '4', sales: '', periode: 'semua' });
  assert.deepEqual([f.cabang, f.sales], [4, null]);
  assert.equal(J.saringTim(b, f).length, 2);
  assert.equal(J.saringTim(b, J.bacaFilterTim({ cabang: '0' })).length, 1);
  assert.equal(J.bacaFilterTim({ cabang: '4 OR 1' }).cabang, null);
  assert.equal(J.tautan(f, { cabang: 0, periode: '' }), '/jamaah-saya?cabang=0');
  assert.equal(J.bacaFilter({ cabang: '4' }).cabang, undefined);
  assert.equal(J.perBulan(b.slice(0, 1), b)[0].jumlah, 4);
});

test('impor prospek: bulan hanya dibaca bila tahunnya tertulis; tahap dari sifat', () => {
  assert.deepEqual(I.bulanDari('Umroh Maret 2027 / 12 Januari 2027'), ['2027-01', '2027-03']);
  assert.deepEqual(I.bulanDari('Maret, marwah 2027'), []);
  const p = { id: 1, owner_id: 5, phones: [], sifat: 'proses', followup: [], dibuat_at: '2026-10-01 08:00:00', sumber: null, kategori: 'hangat' };
  assert.equal(I.petakan(p).lead.stage, 'baru');
  assert.equal(I.petakan(p).lead.kanal, 'lainnya');
  assert.equal(I.petakan({ ...p, sifat: 'gagal' }).lead.stage, 'gagal');
  const c = I.petakan({ ...p, closing: { id: 3, kode: 'C', status: 'acc' } }).lead;
  assert.deepEqual([c.stage, c.closing.id], ['terdaftar', 3]);
});
