'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../../config/tempelchat');

const REF = new Date('2026-12-21T10:00:00');
const u = (s, o) => T.urai(s, { ref: REF, ...(o || {}) });

test('contoh kriteria penerimaan PRD 03 (LEAD-02)', () => {
  const h = u('21/12/26 10.15 - Ibu Siti: Assalamualaikum, mau tanya umroh Maret berdua dari Palembang, budget 35an');
  assert.strictEqual(h.nama, 'Ibu Siti');
  assert.deepStrictEqual(h.minat_bulan, ['2027-03']);
  assert.strictEqual(h.pax, 2);
  assert.strictEqual(h.kota, 'Palembang');
  assert.strictEqual(h.kota_start, 'SBM');
  assert.strictEqual(h.budget_min, 35000000);
  assert.strictEqual(h.kontak_pertama_at, '2026-12-21 10:15:00');
});

test('format ekspor iOS dan nomor sebagai pengirim', () => {
  const h = u('[09.02, 20/12/2026] +62 812-3456-7890: halo kak mau umroh 4 orang');
  assert.strictEqual(h.telepon, '+6281234567890');
  assert.strictEqual(h.nama, null);
  assert.strictEqual(h.pax, 4);
  assert.strictEqual(h.kontak_pertama_at, '2026-12-20 09:02:00');
});

test('bulan tanpa tahun = kemunculan berikutnya; dengan tahun', () => {
  assert.deepStrictEqual(u('rencana desember').minat_bulan, ['2026-12']);
  assert.deepStrictEqual(u('rencana november').minat_bulan, ['2027-11']);
  assert.deepStrictEqual(u('mau berangkat Mei 2028').minat_bulan, ['2028-05']);
  assert.deepStrictEqual(u('januari atau feb').minat_bulan, ['2027-01', '2027-02']);
  assert.deepStrictEqual(u('bulan depan saja').minat_bulan, ['2027-01']);
  assert.deepStrictEqual(u('awal tahun depan').minat_bulan, ['2027-01', '2027-02']);
});

test('periode Islam & liburan sekolah', () => {
  assert.deepStrictEqual(u('pengen umroh ramadhan').minat_bulan, ['2027-02', '2027-03']);
  assert.ok(u('liburan sekolah').minat_bulan.includes('2027-06'));
});

test('pax dari kata', () => {
  assert.strictEqual(u('kami bertiga').pax, 3);
  assert.strictEqual(u('saya dan istri').pax, 2);
  assert.strictEqual(u('sama ortu').pax, 3);
  assert.strictEqual(u('sekeluarga').tanya_jumlah, true);
  assert.strictEqual(u('10 jamaah').pax, 10);
});

test('budget, program, kamar, kampanye', () => {
  const h = u('[IG-MAR27] plus turki quad di bawah 40jt dari bandung');
  assert.strictEqual(h.kampanye, 'IG-MAR27');
  assert.strictEqual(h.program, 'umroh_plus');
  assert.deepStrictEqual(h.program_plus, ['Turki']);
  assert.strictEqual(h.tipe_kamar, 'quad');
  assert.strictEqual(h.budget_max, 40000000);
  assert.strictEqual(h.budget_min, null);
  assert.strictEqual(h.kota_start, 'BDO');
  assert.strictEqual(u('haji furoda').program, 'haji_furoda');
});

test('sapaan sebagai nama bila tidak ada ekspor', () => {
  assert.strictEqual(u('Pak Ahmad mau tanya').nama, 'Bapak Ahmad');
  assert.strictEqual(u('Bu mau tanya').nama, null);
});

test('admin dilewati sebagai pengirim', () => {
  const h = u('21/12/26 10.15 - Rina Admin: halo\n21/12/26 10.16 - Pak Budi: mau 2 orang april', { namaAdmin: 'Rina' });
  assert.strictEqual(h.nama, 'Pak Budi');
  assert.deepStrictEqual(h.minat_bulan, ['2027-04']);
});

test('tidak pernah melempar', () => {
  assert.doesNotThrow(() => u(null));
  assert.doesNotThrow(() => u('[] [10.00] 0'));
  assert.deepStrictEqual(u('').minat_bulan, []);
});
