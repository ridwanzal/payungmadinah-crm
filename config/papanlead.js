'use strict';
// Papan lead berkelompok (tampilan "Papan" di /lead). Murni, diuji.

// Urutan kelompok = urutan kerja: yang masih harus ditindaklanjuti di atas.
const KELOMPOK = [
  { sifat: 'buka', label: 'Lead aktif', teks: 'text-gold-700', garis: 'bg-gold-500', terbuka: true },
  { sifat: 'menang', label: 'Terdaftar', teks: 'text-emerald-700', garis: 'bg-emerald-600', terbuka: true },
  { sifat: 'tunda', label: 'Ditunda', teks: 'text-orange-800', garis: 'bg-orange-700', terbuka: true },
  { sifat: 'gagal', label: 'Gagal', teks: 'text-rose-700', garis: 'bg-rose-500', terbuka: false },
];

// Warna sel penuh per crm_stage.warna. Ditulis utuh supaya terbaca pemindai Tailwind.
const SEL = {
  gray: 'bg-ink-500 text-white', blue: 'bg-sky-700 text-white', cyan: 'bg-cyan-700 text-white',
  purple: 'bg-violet-600 text-white', amber: 'bg-amber-700 text-white', gold: 'bg-gold-700 text-white',
  green: 'bg-emerald-700 text-white', bronze: 'bg-orange-800 text-white', red: 'bg-rose-600 text-white',
};
const KOSONG = 'bg-ink-100 text-ink-500';
const SUHU = { panas: SEL.red, hangat: SEL.amber, dingin: SEL.blue };
const PMC = {
  menunggu_acc: { label: 'Menunggu ACC', kelas: SEL.amber },
  acc: { label: 'ACC', kelas: SEL.green },
  ditolak: { label: 'Ditolak', kelas: SEL.red },
};

const sel = (warna) => SEL[warna] || SEL.gray;
const selSuhu = (s) => SUHU[s] || KOSONG;
const selPmc = (s) => PMC[s] || { label: '–', kelas: KOSONG };

/** Posisi tahap dalam persen: tahap buka pertama 0, Terdaftar 100. Ditunda & Gagal tidak punya progres. */
function progres(stage, stages) {
  if (!stage) return null;
  if (stage.sifat === 'menang') return 100;
  if (stage.sifat !== 'buka') return null;
  const buka = stages.filter((s) => s.sifat === 'buka');
  const i = buka.findIndex((s) => Number(s.id) === Number(stage.id));
  return i < 0 ? null : Math.round((i / buka.length) * 100);
}

/** Baris jumlah per tahap → ringkasan per kelompok (seluruh lead, bukan hanya baris yang tampil). */
function rangkum(perTahap, stages) {
  const hasil = {};
  for (const r of perTahap) {
    const h = hasil[r.sifat] || (hasil[r.sifat] = { jumlah: 0, pax: 0, terlambat: 0, bobot: 0, berprogres: 0 });
    const n = Number(r.jumlah) || 0;
    h.jumlah += n;
    h.pax += Number(r.pax) || 0;
    h.terlambat += Number(r.terlambat) || 0;
    const p = progres({ id: r.stage_id, sifat: r.sifat }, stages);
    if (p !== null) { h.bobot += p * n; h.berprogres += n; }
  }
  for (const h of Object.values(hasil)) h.progres = h.berprogres ? Math.round(h.bobot / h.berprogres) : null;
  return hasil;
}

module.exports = { KELOMPOK, sel, selSuhu, selPmc, progres, rangkum };
