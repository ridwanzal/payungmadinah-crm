'use strict';
const test = require('node:test');
const assert = require('node:assert');
const Kep = require('../../config/kepemilikan');
const Lk = require('../../config/lingkup');
const Lg = require('../../config/langkah');
const Def = require('../../config/definisi');
const Tpl = require('../../config/template');
const Tahap = require('../../config/tahap');
const Input = require('../../config/leadinput');

const REF = new Date('2026-12-21T10:00:00');

test('kepemilikan: tabel keputusan duplikat (LEAD-22)', () => {
  const baru = { owner_id: 2, sifat: 'buka', aktivitas_terakhir_at: '2026-12-20 10:00:00', owner_aktif: 1 };
  const lama = { ...baru, aktivitas_terakhir_at: '2026-11-01 10:00:00' };
  assert.strictEqual(Kep.keputusanDuplikat(null, 1, { ref: REF }), 'baru');
  assert.strictEqual(Kep.keputusanDuplikat(baru, 2, { ref: REF }), 'milik_saya');
  assert.strictEqual(Kep.keputusanDuplikat(baru, 1, { ref: REF }), 'dilindungi');
  assert.strictEqual(Kep.keputusanDuplikat(lama, 1, { ref: REF }), 'bebas');
  assert.strictEqual(Kep.keputusanDuplikat({ ...baru, owner_aktif: 0 }, 1, { ref: REF }), 'bebas');
  assert.strictEqual(Kep.keputusanDuplikat(lama, 1, { ref: REF, jendelaHari: 60 }), 'dilindungi');
  assert.strictEqual(Kep.bebas({ ...lama, sifat: 'menang' }, { ref: REF }), false);
});

test('kepemilikan: lead Ditunda dijaga sampai jendela setelah tanggal tundanya', () => {
  const t = (sampai, x) => ({ owner_id: 2, owner_aktif: 1, sifat: 'tunda', aktivitas_terakhir_at: '2026-01-05 10:00:00', ditunda_sampai: sampai, ...x });
  const o = { ref: '2026-06-20T10:00:00' };
  assert.strictEqual(Kep.keputusanDuplikat(t('2026-09-01'), 1, o), 'dilindungi');
  assert.strictEqual(Kep.keputusanDuplikat(t('2026-06-10'), 1, o), 'dilindungi');
  assert.strictEqual(Kep.keputusanDuplikat(t('2026-06-01'), 1, o), 'bebas');
  assert.strictEqual(Kep.keputusanDuplikat(t('2026-06-01', { aktivitas_terakhir_at: '2026-06-18 10:00:00' }), 1, o), 'dilindungi');
  assert.strictEqual(Kep.keputusanDuplikat(t('2026-09-01'), 2, o), 'milik_saya');
  assert.strictEqual(Kep.keputusanDuplikat(t('2026-09-01', { owner_aktif: 0 }), 1, o), 'bebas');
});

test('lingkup peran', () => {
  const staff = { id: 1, peran: 'staff', branch_id: 3 };
  const spv = { id: 5, peran: 'spv', branch_id: 3 };
  const cso = { id: 9, peran: 'cso' };
  const viewer = { id: 7, peran: 'viewer' };
  const lead = { owner_id: 2, branch_id: 3 };
  assert.strictEqual(Lk.bolehLihat(staff, lead, []), false);
  assert.strictEqual(Lk.bolehLihat(staff, lead, [1]), true);
  assert.strictEqual(Lk.bolehUbah(staff, lead), false);
  assert.strictEqual(Lk.bolehUbah(spv, lead), true);
  assert.strictEqual(Lk.bolehUbah(spv, { owner_id: 2, branch_id: 4 }), false);
  assert.strictEqual(Lk.bolehUbah(cso, lead), true);
  assert.strictEqual(Lk.bolehLihat(viewer, lead, []), false);
  assert.strictEqual(Lk.klausa(viewer, 'tim').sql, '0');
  assert.strictEqual(Lk.klausa(cso, 'tim').sql, '1');
  assert.match(Lk.klausa(staff, 'tim').sql, /owner_id/);
});

test('langkah berikut: jatuh tempo', () => {
  assert.deepStrictEqual(Lg.jatuhTempo('besok', { ref: REF }), { at: '2026-12-22 23:59:00', hanyaTanggal: true });
  assert.deepStrictEqual(Lg.jatuhTempo('minggu', { ref: REF, jam: '09:30' }), { at: '2026-12-28 09:30:00', hanyaTanggal: false });
  assert.strictEqual(Lg.jatuhTempo('nanti', { ref: REF }).at, '2026-12-21 12:00:00');
  assert.strictEqual(Lg.jatuhTempo('tanggal', { ref: REF, tanggal: '2026-12-01' }), null);
  assert.strictEqual(Lg.jatuhTempo('tanggal', { ref: REF, tanggal: '2027-01-05' }).at, '2027-01-05 23:59:00');
  assert.strictEqual(Lg.jatuhTempo('ngawur', { ref: REF }), null);
});

test('definisi: periode target 29→28', () => {
  assert.deepStrictEqual(Def.periodeTarget(new Date('2026-12-21T10:00:00')).dari, '2026-11-29');
  assert.deepStrictEqual(Def.periodeTarget(new Date('2026-12-21T10:00:00')).sampai, '2026-12-28');
  assert.deepStrictEqual(Def.periodeTarget(new Date('2026-12-29T10:00:00')).dari, '2026-12-29');
  assert.deepStrictEqual(Def.periodeTarget(new Date('2026-12-29T10:00:00')).sampai, '2027-01-28');
  assert.strictEqual(Def.median([5, 1, 3]), 3);
  assert.strictEqual(Def.median([]), null);
  assert.strictEqual(Def.durasi(75), '1 jam 15 mnt');
});

test('template: sapaan & variabel kosong', () => {
  assert.strictEqual(Tpl.sapaan('Siti Aminah', 'P'), 'Ibu Siti');
  assert.strictEqual(Tpl.sapaan('Bu Siti', null), 'Bu Siti');
  assert.strictEqual(Tpl.sapaan('', null), 'Bapak/Ibu');
  assert.strictEqual(Tpl.sapaan('Rina', null), 'Kak Rina');
  const h = Tpl.isi('Halo {sapaan}, paket {trip}', { sapaan: 'Ibu Siti' });
  assert.strictEqual(h.teks, 'Halo Ibu Siti, paket {trip}');
  assert.deepStrictEqual(h.kurang, ['trip']);
});

test('tahap: syarat masuk', () => {
  assert.match(Tahap.validasiMasuk({ sifat: 'tunda' }, {}), /tanggal/);
  assert.strictEqual(Tahap.validasiMasuk({ sifat: 'tunda' }, { ditunda_sampai: '2027-03-01' }), null);
  assert.match(Tahap.validasiMasuk({ sifat: 'gagal' }, {}), /alasan/);
  assert.match(Tahap.validasiMasuk({ sifat: 'gagal' }, { alasan_gagal_id: 3, alasan_butuh_teks: 1 }), /keterangan/);
  assert.match(Tahap.validasiMasuk({ sifat: 'buka', kode: 'konsultasi' }, {}, { jumlah_minat: 0, minat_belum_tahu: 0 }), /minat/);
});

test('input lead: wajib & normalisasi', () => {
  const g = Input.baca({}, { ref: REF });
  assert.ok(g.galat.length >= 2);
  const d = Input.baca({ phone: '0812 3456 7890', sumber: 'organik', kanal: 'instagram', minat_bulan: ['2027-03', '2020-01', 'x'], pax_dewasa: '2', budget_min: '35jt', kampanye: 'ig-mar27' }, { ref: REF });
  assert.deepStrictEqual(d.galat, []);
  assert.strictEqual(d.kontak.phone_e164, '+6281234567890');
  assert.deepStrictEqual(d.minat, ['2027-03']);
  assert.strictEqual(d.lead.pax_dewasa, 2);
  assert.strictEqual(d.lead.budget_min, 35000000);
  assert.strictEqual(d.lead.kampanye, 'IG-MAR27');
  const ig = Input.baca({ ig_handle: '@Bu.Siti', sumber: 'organik', kanal: 'instagram' }, { ref: REF });
  assert.deepStrictEqual(ig.galat, []);
  assert.strictEqual(ig.kontak.ig_handle, 'bu.siti');
  assert.strictEqual(Input.rupiah('35.000.000'), 35000000);
  assert.strictEqual(Input.baca({ phone: '123', sumber: 'organik', kanal: 'web' }).galat[0], 'Nomor WA belum valid.');
});
