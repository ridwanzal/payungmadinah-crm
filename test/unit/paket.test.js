'use strict';
const test = require('node:test');
const assert = require('node:assert');
const P = require('../../config/paket');

const T = (o) => ({
  id: 1, nama: '10 Maret Turki', kode: 'UPT', program: '', destinasi: 'Turkiye', maskapai: 'Saudia', rute: 'CGK - JED', pnr: { kode: 'ABC123' },
  berangkat: '2027-03-10', kota_start: { kunci: 'CGK', label: 'CGK (Jakarta)' }, status_trip: { kunci: 'aktif', label: 'Penjualan Aktif' },
  kursi: { kapasitas: 35, terisi: 30, sisa: 5, keadaan: { kunci: 'ramai' } }, harga: [{ min: 35e6 }, { min: 30e6 }, { min: 0 }], ...o,
});
const B = T({ id: 2, nama: 'Thaif', destinasi: 'Thaif', berangkat: '2027-04-01', kota_start: null, pnr: null, status_trip: { kunci: '', label: 'Belum diisi' }, kursi: { kapasitas: 45, terisi: 0, sisa: 45, keadaan: { kunci: 'dorong' } }, harga: [] });
const id = (f) => P.saring([T(), B], f).map((t) => t.id);

test('saringan paket', () => {
  assert.deepStrictEqual(id({}), [1, 2]);
  assert.deepStrictEqual(id({ bulan: '2027-03' }), [1]);
  assert.deepStrictEqual(id({ pax: '6' }), [2]);
  assert.deepStrictEqual(id({ kota: 'CGK' }), [1]);
  assert.deepStrictEqual(id({ status: 'kosong' }), [2]);
  assert.deepStrictEqual(id({ q: 'turki abc123' }), [1]);
});
test('filter tak sah dibuang', () => {
  assert.deepStrictEqual(P.bacaFilter({ bulan: '2027-13', pax: 'x', lingkup: 'apa', q: ['a'], lain: '1', tujuan: ' Thaif ' }), { tujuan: 'Thaif' });
});
test('ringkasan & harga mulai', () => {
  assert.deepStrictEqual(P.ringkas([T(), B]), { trip: 2, kapasitas: 80, terisi: 30, sisa: 50, persen: 38 });
  assert.strictEqual(P.hias(T()).hargaMulai, 30e6);
  assert.strictEqual(P.hias(B).hargaMulai, null);
  assert.deepStrictEqual(P.perBulan([T(), B]).map((g) => [g.label, g.sisa]), [['Maret 2027', 5], ['April 2027', 45]]);
});
