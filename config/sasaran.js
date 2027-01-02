'use strict';
// Indikator sasaran (PRD 00 §3) dan teks draf laporan harian (PRD 08 §6). Murni & diuji.
const Def = require('./definisi');

const persen = (a, b) => (b ? Math.round((a / b) * 1000) / 10 : null);

/** data = hasil models/laporan.sasaran → daftar indikator {kode, label, nilai, teks, target, status}. */
function indikator(d) {
  const tanpa = persen(d.tanpa, d.buka);
  const tepat = persen(d.tugasTepat, d.tugasJatuh);
  const med = Def.median(d.dibalas || []);
  const sama = persen(d.hariSama, d.leadBaru);
  const st = (nilai, ok, batas) => (nilai === null ? 'kosong' : ok(nilai) ? 'tercapai' : batas(nilai) ? 'dekat' : 'jauh');
  return [
    { kode: 'G2a', label: 'Lead aktif tanpa langkah berikut', nilai: tanpa, teks: tanpa === null ? '–' : `${tanpa}%`, target: '≤ 5%', ket: `${d.tanpa} dari ${d.buka} lead`, status: st(tanpa, (v) => v <= 5, (v) => v <= 10) },
    { kode: 'G2b', label: 'Tindak lanjut selesai tepat waktu', nilai: tepat, teks: tepat === null ? '–' : `${tepat}%`, target: '≥ 85%', ket: `${d.tugasTepat} dari ${d.tugasJatuh} tugas`, status: st(tepat, (v) => v >= 85, (v) => v >= 70) },
    { kode: 'G5a', label: 'Median respon pertama', nilai: med, teks: Def.durasi(med), target: '≤ 15 mnt', ket: `${(d.dibalas || []).length} lead dibalas`, status: st(med, (v) => v <= 15, (v) => v <= 30) },
    { kode: 'G5b', label: 'Lead baru dibalas di hari yang sama', nilai: sama, teks: sama === null ? '–' : `${sama}%`, target: '≥ 90%', ket: `${d.hariSama} dari ${d.leadBaru} lead baru`, status: st(sama, (v) => v >= 90, (v) => v >= 75) },
  ];
}

/** Teks siap salin untuk mengisi laporan harian PMC. */
function teksLaporan(nama, tgl, h, labelAsal) {
  const asal = (h.asal || []).map((r) => `  - ${labelAsal(r.sumber, r.kanal)}: ${r.n}`).join('\n') || '  - (tidak ada lead baru)';
  return [
    `Laporan harian ${nama} · ${tgl} (draf dari CRM)`,
    `Chat masuk: ${h.chat_masuk} (lead baru ${h.lead_baru})`,
    `Chat follow up: ${h.chat_follow_up}`,
    `Chat lama (>30 hari): ${h.chat_lama}`,
    `Konsultasi: ${h.konsultasi}`,
    `Jamaah prospek: ${h.jamaah_prospek}`,
    `Visitor kantor: ${h.visitor_kantor}`,
    `Minat plus: Dubai ${h.plus.dubai} · Turki ${h.plus.turki} · Thaif ${h.plus.thaif}`,
    `Didaftarkan ke PMC: ${h.terdaftar}`,
    'Asal lead baru:',
    asal,
  ].join('\n');
}

/**
 * Funnel kumulatif: lead yang pernah mencapai tahap ≥ x. `tahap` urut naik; `puncak` = [{ urutan, n }].
 * Lead tanpa jejak tahap aktif (urutan 0) dihitung di tahap pertama.
 */
function funnel(tahap, puncak) {
  const total = puncak.reduce((a, p) => a + Number(p.n), 0);
  return tahap.filter((s) => s.sifat === 'buka' || s.sifat === 'menang').map((s, i) => {
    const kum = i === 0 ? total : puncak.reduce((a, p) => a + (Number(p.urutan) >= Number(s.urutan) ? Number(p.n) : 0), 0);
    return { ...s, kum, persen: total ? Math.round((kum / total) * 100) : 0 };
  });
}

module.exports = { funnel, indikator, teksLaporan, persen };
