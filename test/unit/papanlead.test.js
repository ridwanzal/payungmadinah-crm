'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../../config/papanlead');

const stages = [
  { id: 1, sifat: 'buka' }, { id: 2, sifat: 'buka' }, { id: 3, sifat: 'buka' }, { id: 4, sifat: 'buka' },
  { id: 7, sifat: 'menang' }, { id: 8, sifat: 'tunda' }, { id: 9, sifat: 'gagal' },
];

test('progres mengikuti urutan tahap; ditunda & gagal tanpa progres', () => {
  assert.deepStrictEqual(stages.map((s) => P.progres(s, stages)), [0, 25, 50, 75, 100, null, null]);
});

test('ringkasan kelompok ditimbang menurut jumlah lead', () => {
  const r = P.rangkum([
    { stage_id: 1, sifat: 'buka', jumlah: 3, pax: '5', terlambat: '1' },
    { stage_id: 3, sifat: 'buka', jumlah: 1, pax: '4', terlambat: '1' },
    { stage_id: 9, sifat: 'gagal', jumlah: 2, pax: '2', terlambat: '0' },
  ], stages);
  assert.strictEqual(r.buka.jumlah, 4);
  assert.strictEqual(r.buka.pax, 9);
  assert.strictEqual(r.buka.terlambat, 2);
  assert.strictEqual(r.buka.progres, 13);
  assert.strictEqual(r.gagal.progres, null);
  assert.strictEqual(r.menang, undefined);
});
