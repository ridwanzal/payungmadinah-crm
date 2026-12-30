'use strict';
const test = require('node:test');
const assert = require('node:assert');
const T = require('../../config/tempelchat');
const R = require('../../config/responchat');

const CHAT = [
  '21/12/26 10.15 - Ibu Siti: Assalamualaikum, mau tanya umroh Maret',
  '21/12/26 10.16 - Ibu Siti: berdua',
  '21/12/26 10.27 - Rina PM: Waalaikumsalam Bu, ada jadwal 12 Maret',
  '21/12/26 11.02 - Ibu Siti: baik terima kasih',
].join('\n');

test('balasan pertama dan menit respon dari ekspor WA', () => {
  const h = R.hitung(T.bacaBaris(CHAT), { namaAdmin: 'Rina Uji' });
  assert.strictEqual(h.pelanggan, 'Ibu Siti');
  assert.strictEqual(h.pertamaMasuk, '2026-12-21 10:15:00');
  assert.strictEqual(h.balasanPertama, '2026-12-21 10:27:00');
  assert.strictEqual(h.menit, 12);
  assert.strictEqual(h.terakhir, '2026-12-21 11:02:00');
});

test('admin menyapa duluan: pelanggan = pengirim bukan admin pertama', () => {
  const chat = '21/12/26 09.00 - Payung Madinah: Promo Maret\n21/12/26 09.30 - Pak Budi: info dong\n21/12/26 09.31 - Payung Madinah: siap Pak';
  const h = R.hitung(T.bacaBaris(chat), {});
  assert.strictEqual(h.pelanggan, 'Pak Budi');
  assert.strictEqual(h.menit, 1);
});

test('belum dibalas / kosong', () => {
  assert.strictEqual(R.hitung(T.bacaBaris('21/12/26 10.15 - Ibu Siti: halo'), {}).balasanPertama, null);
  assert.strictEqual(R.hitung([], {}).menit, null);
});
