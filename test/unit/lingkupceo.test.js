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

test('user contoh terpisah dari tim asli', () => {
  assert.match(klausaTim({ id: 18 }), /^NOT/);
  assert.doesNotMatch(klausaTim({ id: 990001 }), /NOT/);
});
