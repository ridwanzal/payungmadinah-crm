'use strict';
const { test } = require('node:test');
const assert = require('node:assert/strict');
const simpanan = require('../../utils/simpanan');

test('permintaan bersamaan berbagi satu pemuatan, dimuat ulang setelah lewat waktu', async () => {
  let n = 0; let jam = 0;
  const f = simpanan(async (k) => { n += 1; return `${k}${n}`; }, 100, () => jam);
  assert.deepEqual(await Promise.all([f('a'), f('a')]), ['a1', 'a1']);
  jam = 99; assert.equal(await f('a'), 'a1');
  assert.equal(await f('b'), 'b2');
  jam = 200; assert.equal(await f('a'), 'a3');
});

test('lupa() berlaku segera, juga untuk pemuatan yang sedang berjalan', async () => {
  let nilai = 'lama'; let lepas;
  const f = simpanan(() => { const v = nilai; return new Promise((ok) => { lepas = () => ok(v); }); }, 1000);
  const p1 = f(); await Promise.resolve();
  nilai = 'baru'; f.lupa();
  lepas(); assert.equal(await p1, 'lama');
  const p2 = f(); await Promise.resolve(); lepas();
  assert.equal(await p2, 'baru');
});

test('galat tidak disimpan', async () => {
  let n = 0;
  const f = simpanan(async () => { n += 1; if (n === 1) throw new Error('mati'); return n; }, 1000);
  await assert.rejects(f()); assert.equal(await f(), 2);
});

test('ms 0 hanya menyatukan permintaan bersamaan, tidak menyimpan', async () => {
  let n = 0;
  const f = simpanan(async () => { n += 1; return n; }, 0);
  assert.deepEqual(await Promise.all([f('x'), f('x')]), [1, 1]);
  assert.equal(await f('x'), 2);
});
