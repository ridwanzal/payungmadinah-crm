'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { opsi } = require('../../config/dbaman');

test('kunci publik hanya otomatis untuk host lokal', () => {
  assert.strictEqual(opsi('127.0.0.1', {}).allowPublicKeyRetrieval, true);
  assert.strictEqual(opsi('db.contoh.id', {}).allowPublicKeyRetrieval, undefined);
  assert.strictEqual(opsi('db.contoh.id', { DB_ALLOW_PUBLIC_KEY: '1' }).allowPublicKeyRetrieval, true);
  assert.deepStrictEqual(opsi('db.contoh.id', { DB_SSL: '1' }).ssl, { rejectUnauthorized: true });
});
