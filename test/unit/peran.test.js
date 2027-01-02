'use strict';
const test = require('node:test');
const assert = require('node:assert');
const { peranDari, beranda } = require('../../config/peran');

test('level_order kosong dibaca staff, bukan jabatan tertinggi', () => {
  assert.strictEqual(peranDari({ department_id: 9, level_order: null }), 'staff');
  assert.strictEqual(peranDari({ department_id: 9, level_order: '' }), 'staff');
});

test('peran sales mengikuti level_order PMC', () => {
  assert.strictEqual(peranDari({ department_id: 9, level_order: 5 }), 'staff');
  assert.strictEqual(peranDari({ department_id: 9, level_order: 4 }), 'spv');
  assert.strictEqual(peranDari({ department_id: 9, level_order: 3 }), 'manager');
  assert.strictEqual(peranDari({ department_id: 9, level_order: 2 }), 'cso');
});

test('non-sales tanpa izin crm ditolak, dengan izin jadi viewer', () => {
  assert.strictEqual(peranDari({ department_id: 8, level_order: 5 }), null);
  assert.strictEqual(peranDari({ department_id: 4, level_order: 5, crm_view: true }), 'viewer');
  assert.strictEqual(peranDari({ department_id: 8, level_order: null }), null);
  assert.strictEqual(peranDari({ department_id: 8, level_order: 0 }), null);
});

test('pimpinan luar Sales memantau: C-Level & Manager semua cabang, SPV cabangnya', () => {
  for (const department_id of [4, 5, 6, 7, 8]) {
    assert.strictEqual(peranDari({ department_id, level_order: 2 }), 'pantau');
    assert.strictEqual(peranDari({ department_id, level_order: 3 }), 'pantau');
    assert.strictEqual(peranDari({ department_id, level_order: 4 }), 'pantau_wil');
  }
  assert.strictEqual(beranda('pantau'), '/analisa/tim');
  assert.strictEqual(beranda('pantau_wil'), '/analisa/tim');
});

test('CEO memantau, akun sistem jadi admin (bukan anggota tim)', () => {
  assert.strictEqual(peranDari({ department_id: 3, level_order: 1 }), 'ceo');
  assert.strictEqual(peranDari({ department_id: 3, level_order: null }), null);
  assert.strictEqual(peranDari({ department_id: 3, level_order: 1, is_system: 1 }), 'admin');
});

test('CEO & CSO mendarat di Papan Tim', () => {
  assert.strictEqual(beranda('ceo'), '/analisa/tim');
  assert.strictEqual(beranda('cso'), '/analisa/tim');
  assert.strictEqual(beranda('staff'), '/');
});
