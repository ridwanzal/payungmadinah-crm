'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { alasanAkhir } = require('../../config/sesiulang');
const PmcUrl = require('../../config/pmcurl');
const Api = require('../../models/pmcapi.model');

const user = { id: 5, department_id: 9, level_id: 12, branch_id: null };
const status = { aktif: true, department_id: 9, level_id: '12', branch_id: null, session_reauth_at: null };
const LOGIN = Date.parse('2026-12-29T10:00:00+07:00');

test('akun tetap sama = sesi lanjut', () => assert.strictEqual(alasanAkhir(user, LOGIN, status), null));

test('nonaktif atau hilang dari PMC = sesi berakhir', () => {
  assert.match(alasanAkhir(user, LOGIN, { ...status, aktif: false }), /nonaktif/);
  assert.match(alasanAkhir(user, LOGIN, null), /nonaktif/);
});

test('jabatan, departemen, atau cabang berubah = masuk lagi', () => {
  for (const k of ['department_id', 'level_id', 'branch_id']) assert.match(alasanAkhir(user, LOGIN, { ...status, [k]: 77 }), /berubah/);
});

test('permintaan login ulang hanya berlaku untuk sesi yang lebih lama', () => {
  assert.match(alasanAkhir(user, LOGIN, { ...status, session_reauth_at: '2026-12-29T10:00:01+07:00' }), /masuk lagi/);
  assert.strictEqual(alasanAkhir(user, LOGIN, { ...status, session_reauth_at: '2026-12-29T09:59:59+07:00' }), null);
});

test('404 akun dibedakan dari 404 alamat API', async (t) => {
  let message = 'Pengguna tidak ditemukan.';
  t.mock.method(global, 'fetch', async () => ({ ok: false, status: 404, json: async () => ({ success: false, message }) }));
  const lama = process.env.PMC_API_BASE;
  process.env.PMC_API_BASE = 'http://x';
  try {
    assert.strictEqual(await Api.statusPengguna(5), null);
    message = 'Alamat tidak ditemukan.';
    await assert.rejects(Api.statusPengguna(5));
  } finally { if (lama === undefined) delete process.env.PMC_API_BASE; else process.env.PMC_API_BASE = lama; }
});

test('tautan closing mengikuti PMC_URL', () => {
  assert.strictEqual(PmcUrl.closing({ PMC_URL: 'http://localhost:3900/dashboard' }), 'http://localhost:3900/sales/closing');
  assert.strictEqual(PmcUrl.closing({ PMC_CLOSING_URL: 'http://y/z' }), 'http://y/z');
  assert.strictEqual(PmcUrl.closing({}), 'https://app.payungmadinah.id/sales/closing');
});
