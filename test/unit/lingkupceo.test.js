'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Lk = require('../../config/lingkup');
const { klausaTim } = require('../../config/logincontoh');

test('CEO melihat semua lead tetapi tak bisa mengubah', () => {
  const ceo = { id: 1, peran: 'ceo' };
  const lead = { owner_id: 1, branch_id: 3 };
  assert.strictEqual(Lk.bolehLihat(ceo, lead, []), true);
  assert.strictEqual(Lk.klausa(ceo, 'tim').sql, '1');
  assert.strictEqual(Lk.bacaSaja(ceo), true);
  assert.strictEqual(Lk.bacaSaja({ id: 18, peran: 'cso' }), false);
  assert.strictEqual(Lk.bolehUbah(ceo, { owner_id: 2, branch_id: 3 }), false);
});

test('pemantau luar Sales: baca saja, SPV hanya cabangnya', () => {
  const cto = { id: 70, peran: 'pantau', branch_id: 3 };
  const spv = { id: 71, peran: 'pantau_wil', branch_id: 2 };
  const bandung = { owner_id: 5, branch_id: 2 };
  const jakarta = { owner_id: 6, branch_id: 1 };
  assert.strictEqual(Lk.klausa(cto, 'tim').sql, '1');
  assert.strictEqual(Lk.bolehLihat(cto, jakarta, []), true);
  assert.deepStrictEqual(Lk.klausa(spv, 'tim').params, [2, 71]);
  assert.strictEqual(Lk.bolehLihat(spv, bandung, []), true);
  assert.strictEqual(Lk.bolehLihat(spv, jakarta, []), false);
  assert.strictEqual(Lk.lihatSemua(spv), false);
  // Tanpa cabang: gagal sempit, bukan melihat semua.
  assert.notStrictEqual(Lk.klausa({ ...spv, branch_id: null }, 'tim').sql, '1');
  assert.ok(!Lk.bolehLihat({ ...spv, branch_id: null }, { owner_id: 5, branch_id: null }, []));
  for (const u of [cto, spv]) {
    assert.strictEqual(Lk.bacaSaja(u), true);
    assert.strictEqual(Lk.pemimpin(u), true);
    assert.strictEqual(Lk.tabBawaan(u), 'tim');
    assert.strictEqual(Lk.bolehUbah(u, { ...bandung, owner_id: u.id }), false);
  }
});

test('user contoh terpisah dari tim asli', () => {
  assert.match(klausaTim({ id: 18 }), /^NOT/);
  assert.doesNotMatch(klausaTim({ id: 990001 }), /NOT/);
});
