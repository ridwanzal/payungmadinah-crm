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
  assert.strictEqual(peranDari({ department_id: 4, level_order: 3, crm_view: true }), 'viewer');
});

test('CEO memantau, akun sistem jadi admin (bukan anggota tim)', () => {
  assert.strictEqual(peranDari({ department_id: 3, level_order: 1 }), 'ceo');
  assert.strictEqual(peranDari({ department_id: 3, level_order: null }), null);
  assert.strictEqual(peranDari({ department_id: 7, level_order: 2 }), null);
  assert.strictEqual(peranDari({ department_id: 3, level_order: 1, is_system: 1 }), 'admin');
});

test('CEO & CSO mendarat di Papan Tim', () => {
  assert.strictEqual(beranda('ceo'), '/analisa/tim');
  assert.strictEqual(beranda('cso'), '/analisa/tim');
  assert.strictEqual(beranda('staff'), '/');
});
