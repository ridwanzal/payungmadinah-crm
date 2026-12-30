'use strict';
const test = require('node:test');
const assert = require('node:assert');
const S = require('../../config/sasaran');

test('indikator sasaran: status per ambang', () => {
  const r = S.indikator({ buka: 40, tanpa: 1, tugasJatuh: 20, tugasTepat: 15, dibalas: [5, 10, 40], leadBaru: 10, hariSama: 9 });
  const by = Object.fromEntries(r.map((x) => [x.kode, x]));
  assert.strictEqual(by.G2a.nilai, 2.5); assert.strictEqual(by.G2a.status, 'tercapai');
  assert.strictEqual(by.G2b.nilai, 75); assert.strictEqual(by.G2b.status, 'dekat');
  assert.strictEqual(by.G5a.nilai, 10); assert.strictEqual(by.G5a.status, 'tercapai');
  assert.strictEqual(by.G5b.nilai, 90); assert.strictEqual(by.G5b.status, 'tercapai');
});
test('indikator tanpa data = kosong', () => {
  const r = S.indikator({ buka: 0, tanpa: 0, tugasJatuh: 0, tugasTepat: 0, dibalas: [], leadBaru: 0, hariSama: 0 });
  assert.ok(r.every((x) => x.status === 'kosong'));
});
test('teks laporan harian', () => {
  const t = S.teksLaporan('Rina', '2026-12-22', { chat_masuk: 5, lead_baru: 3, chat_follow_up: 4, chat_lama: 1, konsultasi: 2, jamaah_prospek: 6, visitor_kantor: 0, terdaftar: 1, plus: { dubai: 0, turki: 1, thaif: 0 }, asal: [{ sumber: 'organik', kanal: 'instagram', n: 3 }] }, (s, k) => `${s}/${k}`);
  assert.match(t, /Chat masuk: 5 \(lead baru 3\)/);
  assert.match(t, /organik\/instagram: 3/);
});
