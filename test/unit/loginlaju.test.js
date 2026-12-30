'use strict';
const test = require('node:test');
const assert = require('node:assert');
const L = require('../../config/loginlaju');

test('terkunci setelah MAKS_GAGAL', () => {
  assert.strictEqual(L.terkunci(L.MAKS_GAGAL - 1), false);
  assert.strictEqual(L.terkunci(L.MAKS_GAGAL), true);
});
test('kunciIdentitas menyamakan bentuk', () => {
  assert.strictEqual(L.kunciIdentitas('  Andi.Sales '), 'andi.sales');
  assert.strictEqual(L.kunciIdentitas(null), '');
});
