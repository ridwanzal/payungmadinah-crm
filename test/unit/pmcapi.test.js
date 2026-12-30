'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Api = require('../../models/pmcapi.model');
const { peranDari } = require('../../config/peran');

test('API PMC aktif hanya bila alamat & kunci terisi', () => {
  assert.strictEqual(Api.aktif({ PMC_API_BASE: 'http://x', PMC_API_KEY: '' }), false);
  assert.strictEqual(Api.aktif({ PMC_API_BASE: 'http://x', PMC_API_KEY: 'k' }), true);
});

test('jawaban API menghasilkan peran yang sama dengan baris users', () => {
  const p = (u) => peranDari(Api.dariApi({ is_system: false, is_qa: false, ...u }));
  assert.strictEqual(p({ department_id: 3, level_order: 1 }), 'ceo');
  assert.strictEqual(p({ department_id: 9, level_order: 2 }), 'cso');
  assert.strictEqual(p({ department_id: 9, level_order: null }), 'staff');
  assert.strictEqual(p({ department_id: 3, level_order: 1, is_system: true }), 'admin');
});
