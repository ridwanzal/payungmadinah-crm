'use strict';
const test = require('node:test');
const assert = require('node:assert');
const C = require('../../config/logincontoh');

test('login contoh hanya di development dengan sandi ≥ 8', () => {
  assert.strictEqual(C.aktif({ NODE_ENV: 'development', APP_ENV: 'development', DEV_CONTOH_SANDI: 'Contoh2026' }), true);
  assert.strictEqual(C.aktif({ NODE_ENV: 'production', APP_ENV: 'development', DEV_CONTOH_SANDI: 'Contoh2026' }), false);
  assert.strictEqual(C.aktif({ NODE_ENV: 'development', APP_ENV: 'development', DEV_CONTOH_SANDI: 'pendek' }), false);
});
test('format akun contoh', () => {
  assert.strictEqual(C.idDari('contoh990011'), 990011);
  assert.strictEqual(C.idDari('CONTOH990011@contoh.invalid'), 990011);
  assert.strictEqual(C.idDari('contoh990100'), null);
  assert.strictEqual(C.idDari('rina'), null);
});
test('sandi', () => {
  assert.ok(C.sandiCocok('Contoh2026', { DEV_CONTOH_SANDI: 'Contoh2026' }));
  assert.ok(!C.sandiCocok('salah', { DEV_CONTOH_SANDI: 'Contoh2026' }));
});
