'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../../config/telepon');

test('normal menerima format umum (LEAD-01)', () => {
  for (const s of ['0812-3456-7890', '6281234567890', '+62 812 3456 7890', '81234567890', '(0812) 3456.7890']) {
    assert.strictEqual(T.normal(s), '+6281234567890', s);
  }
});
test('normal menolak nomor tidak sah', () => {
  for (const s of ['', '12345', '0212345678', 'abc', '0812']) assert.strictEqual(T.normal(s), null, s);
});
test('nomor luar negeri dengan +', () => {
  assert.strictEqual(T.normal('+966 50 123 4567'), '+966501234567');
});
test('tampil & samar', () => {
  assert.strictEqual(T.tampil('+6281234567890'), '+62 812-3456-7890');
  assert.strictEqual(T.samar('+6281234567890'), '+62 812-****-890');
  assert.strictEqual(T.waDigits('+6281234567890'), '6281234567890');
});
