'use strict';
/* global self */
// Parser "Tempel Chat" (PRD 03 §4): aturan murni, tanpa AI. Dipakai server DAN peramban
// (UMD) supaya usulan di layar sama dengan yang divalidasi server. Tidak pernah melempar:
// ruas yang tak dikenali dibiarkan kosong.
(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./telepon'), require('./periode'));
  } else {
    root.CrmTempelChat = factory(root.CrmTelepon, root.CrmPeriode);
  }
})(typeof self !== 'undefined' ? self : this, function (Tel, Per) {
  const BULAN = [
    ['januari', 1], ['februari', 2], ['pebruari', 2], ['maret', 3], ['april', 4], ['mei', 5], ['juni', 6],
    ['juli', 7], ['agustus', 8], ['september', 9], ['oktober', 10], ['november', 11], ['nopember', 11], ['desember', 12],
    ['agust', 8], ['sept', 9], ['jan', 1], ['feb', 2], ['mar', 3], ['apr', 4], ['jun', 6], ['jul', 7],
    ['agu', 8], ['agt', 8], ['sep', 9], ['okt', 10], ['nov', 11], ['des', 12],
  ];

  // Periode Islam → bulan Masehi. Tabel tahunan; CSO dapat menimpanya (crm_setting 'periode_islam').
  const PERIODE_ISLAM = {
    rajab: ['2027-01', '2027-12'],
    "sya'ban": ['2027-01', '2027-02', '2028-01'],
    syaban: ['2027-01', '2027-02', '2028-01'],
    ramadhan: ['2027-02', '2027-03', '2028-02'],
    ramadan: ['2027-02', '2027-03', '2028-02'],
    syawal: ['2027-03', '2027-04', '2028-03'],
    'musim haji': ['2027-05', '2028-05'],
  };

  const ANGKA_KATA = { dua: 2, tiga: 3, empat: 4, lima: 5, enam: 6, tujuh: 7, delapan: 8, sembilan: 9, sepuluh: 10 };

  const KOTA = [
    [/\b(jakarta|jkt)\b/, 'Jakarta', 'CGK'],
    [/\b(bandung|bdg)\b/, 'Bandung', 'BDO'],
    [/\b(palembang|plg)\b/, 'Palembang', 'SBM'],
    [/\b(bekasi)\b/, 'Bekasi', 'CGK'], [/\b(depok)\b/, 'Depok', 'CGK'], [/\b(bogor)\b/, 'Bogor', 'CGK'],
    [/\b(tangerang|tangsel)\b/, 'Tangerang', 'CGK'], [/\b(surabaya|sby)\b/, 'Surabaya', 'CGK'],
    [/\b(medan)\b/, 'Medan', 'CGK'], [/\b(lampung)\b/, 'Lampung', 'CGK'], [/\b(semarang)\b/, 'Semarang', 'CGK'],
    [/\b(yogyakarta|jogja|yogya)\b/, 'Yogyakarta', 'CGK'], [/\b(makassar)\b/, 'Makassar', 'CGK'],
    [/\b(cirebon)\b/, 'Cirebon', 'BDO'], [/\b(garut)\b/, 'Garut', 'BDO'], [/\b(tasik|tasikmalaya)\b/, 'Tasikmalaya', 'BDO'],
    [/\b(jambi)\b/, 'Jambi', 'SBM'], [/\b(bengkulu)\b/, 'Bengkulu', 'SBM'], [/\b(prabumulih)\b/, 'Prabumulih', 'SBM'],
  ];

  const JT = 1000000;

  function urutUnik(arr) {
    return Array.from(new Set(arr)).sort();
  }

  // Bulan tanpa tahun = kemunculan BERIKUTNYA (bulan ini masih dihitung).
  function bulanBerikut(bulan, ref) {
    const t = ref.getFullYear();
    const sekarang = ref.getMonth() + 1;
    return Per.dari(bulan < sekarang ? t + 1 : t, bulan);
  }

  function cariBulan(teks, ref) {
    const out = [];
    const kini = Per.sekarang(ref);
    for (const [nama, b] of BULAN) {
      const re = new RegExp('\\b' + nama + '\\b\\.?\\s*(\\d{4}|\\d{2}(?!\\s*(?:orang|org|pax|jt|juta|jamaah)))?', 'g');
      let m;
      while ((m = re.exec(teks))) {
        if (m[1]) {
          const t = m[1].length === 2 ? 2000 + Number(m[1]) : Number(m[1]);
          out.push(Per.dari(t, b));
        } else {
          out.push(bulanBerikut(b, ref));
        }
      }
    }
    if (/\bbulan depan\b/.test(teks)) out.push(Per.tambah(kini, 1));
    if (/\bakhir tahun\b/.test(teks)) {
      const t = ref.getFullYear();
      const cand = [Per.dari(t, 11), Per.dari(t, 12)].filter((p) => p >= kini);
      out.push(...(cand.length ? cand : [Per.dari(t + 1, 11), Per.dari(t + 1, 12)]));
    }
    if (/\bawal tahun\b/.test(teks)) {
      const t = ref.getFullYear() + 1;
      out.push(Per.dari(t, 1), Per.dari(t, 2));
    }
    if (/\blibur(an)? sekolah\b/.test(teks)) {
      out.push(bulanBerikut(6, ref), bulanBerikut(7, ref), bulanBerikut(12, ref));
    }
    for (const [nama, list] of Object.entries(PERIODE_ISLAM)) {
      if (new RegExp('\\b' + nama.replace("'", "'?") + '\\b').test(teks)) {
        const ok = list.filter((p) => p >= kini);
        if (ok.length) out.push(...ok.slice(0, 2));
      }
    }
    return urutUnik(out.filter((p) => p >= kini));
  }

  function cariPax(teks) {
    let pax = null;
    let ortu = 0;
    const kata = teks.match(/\bber(dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\b/);
    if (kata) pax = ANGKA_KATA[kata[1]];
    const n = teks.match(/\b(\d{1,3})\s*(orang|org|orng|pax|jamaah|jemaah|peserta|seat)\b/);
    if (n) pax = Number(n[1]);
    const nk = teks.match(/\b(dua|tiga|empat|lima|enam|tujuh|delapan|sembilan|sepuluh)\s*(orang|org|pax|jamaah)\b/);
    if (!pax && nk) pax = ANGKA_KATA[nk[1]];
    if (!pax && /\bsaya (dan|&|sama|bersama) (istri|suami)\b/.test(teks)) pax = 2;
    if (/\b(sama|dengan|bersama|ajak) (ortu|orang ?tua|bapak ibu|ayah ibu)\b/.test(teks)) ortu = 2;
    if (pax == null && ortu) pax = 1 + ortu;
    const sekeluarga = /\bsekeluarga\b/.test(teks);
    return { pax: pax && pax > 0 && pax < 500 ? pax : null, tanyaJumlah: sekeluarga && !pax };
  }

  function cariBudget(teks) {
    const bawah = teks.match(/\b(di ?bawah|dibawah|max|maks|maksimal|kurang dari)\s*(rp\.?\s*)?(\d{1,3})(?:[.,](\d))?\s*(an)?\s*(jt|juta)?\b/);
    if (bawah) return { min: null, max: Number(bawah[3] + (bawah[4] ? '.' + bawah[4] : '')) * JT };
    const m = teks.match(/\b(?:budget|bujet|dana|harga)?\s*(?:rp\.?\s*)?(\d{1,3})(?:[.,](\d))?\s*(an)?\s*(jt|juta)\b/)
      || teks.match(/\b(?:budget|bujet|dana)\s*(?:rp\.?\s*)?(\d{1,3})(?:[.,](\d))?\s*(an)?\b/);
    if (!m) return { min: null, max: null };
    const nilai = Number(m[1] + (m[2] ? '.' + m[2] : '')) * JT;
    if (nilai < 5 * JT || nilai > 1000 * JT) return { min: null, max: null };
    return m[3] ? { min: nilai, max: nilai + 5 * JT } : { min: nilai, max: nilai };
  }

  function cariProgram(teks) {
    const tambahan = [];
    if (/\bturki\b|\bturkey\b|\bistanbul\b/.test(teks)) tambahan.push('Turki');
    if (/\bdubai\b/.test(teks)) tambahan.push('Dubai');
    if (/\bthaif\b|\btaif\b/.test(teks)) tambahan.push('Thaif');
    if (/\baqsa\b|\bpalestina\b/.test(teks)) tambahan.push('Aqsa');
    if (/\bmesir\b|\bkairo\b/.test(teks)) tambahan.push('Mesir');
    let program = null;
    if (/\bfuroda\b/.test(teks)) program = 'haji_furoda';
    else if (/\bhaji (khusus|plus)\b/.test(teks)) program = 'haji_khusus';
    else if (tambahan.length) program = 'umroh_plus';
    else if (/\bumro?h\b/.test(teks)) program = 'umroh_reguler';
    let tier = null;
    if (/\bvip\b/.test(teks)) tier = 'vip';
    else if (/\b(hemat|ekonomis|murah)\b/.test(teks)) tier = 'ekonomis';
    return { program, plus: tambahan, tier };
  }

  function cariKamar(teks) {
    if (/\b(quad|sekamar berempat|kamar ber ?4)\b/.test(teks)) return 'quad';
    if (/\b(triple|triple|sekamar bertiga|kamar ber ?3)\b/.test(teks)) return 'triple';
    if (/\b(double|berdua sekamar|sekamar berdua|kamar ber ?2)\b/.test(teks)) return 'double';
    return null;
  }

  function cariTelepon(asli) {
    const re = /(?:\+?62|0)\s?8[\d\s.\-]{7,16}\d/g;
    const out = [];
    let m;
    while ((m = re.exec(asli))) {
      const n = Tel.normal(m[0]);
      if (n) out.push(n);
    }
    return Array.from(new Set(out));
  }

  // Baris ekspor WA: "21/12/26 10.15 - Ibu Siti: …" atau "[10.15, 21/12/2026] Ibu Siti: …".
  const RE_EKSPOR_A = /^\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4}),?\s+(\d{1,2})[.:](\d{2})(?:[.:]\d{2})?\s*(?:[AP]M)?\s*-\s*([^:]{1,60}):\s?(.*)$/i;
  const RE_EKSPOR_B = /^\s*\[(\d{1,2})[.:](\d{2})(?:[.:]\d{2})?,\s*(\d{1,2})\/(\d{1,2})\/(\d{2,4})\]\s*([^:]{1,60}):\s?(.*)$/;

  function waktuDari(tgl, bln, thn, jam, mnt) {
    let t = Number(thn);
    if (t < 100) t += 2000;
    const pad = (x) => String(x).padStart(2, '0');
    return `${t}-${pad(bln)}-${pad(tgl)} ${pad(jam)}:${pad(mnt)}:00`;
  }

  function bacaBaris(asli) {
    const baris = String(asli).split(/\r?\n/);
    const pesan = [];
    for (const b of baris) {
      let m = b.match(RE_EKSPOR_A);
      if (m) { pesan.push({ waktu: waktuDari(m[1], m[2], m[3], m[4], m[5]), pengirim: m[6].trim(), isi: m[7] }); continue; }
      m = b.match(RE_EKSPOR_B);
      if (m) { pesan.push({ waktu: waktuDari(m[3], m[4], m[5], m[1], m[2]), pengirim: m[6].trim(), isi: m[7] }); continue; }
      if (pesan.length) pesan[pesan.length - 1].isi += '\n' + b;
    }
    return pesan;
  }

  const RE_SAPAAN = /\b(bu|ibu|pak|bapak|kak|mas|mbak|teh|bang|ustadz|ustadzah|hajjah|haji)\s+([a-z][a-z'.]{1,20})(?:\s+([a-z][a-z'.]{1,20}))?/i;
  const BUKAN_NAMA = /^(mau|ingin|tanya|saya|untuk|apa|bisa|ada|kalau|kalo|yang|ini|itu|admin|minta|boleh|berapa|dari|umroh|umrah|haji)$/i;

  function rapiNama(s) {
    return s.replace(/\s+/g, ' ').trim().split(' ')
      .map((w) => (w ? w[0].toUpperCase() + w.slice(1).toLowerCase() : w)).join(' ');
  }

  function cariNama(asli, pesan, namaAdmin) {
    // Pengirim pertama yang bukan admin dan bukan nomor.
    const adminRe = namaAdmin ? new RegExp(namaAdmin.split(/\s+/)[0], 'i') : null;
    for (const p of pesan) {
      if (/^[+\d\s\-()]+$/.test(p.pengirim)) continue;
      if (adminRe && adminRe.test(p.pengirim)) continue;
      if (/payung|madinah|admin|cs\b/i.test(p.pengirim)) continue;
      return rapiNama(p.pengirim);
    }
    const m = asli.match(RE_SAPAAN);
    if (m && !BUKAN_NAMA.test(m[2])) {
      const sap = { bu: 'Ibu', ibu: 'Ibu', pak: 'Bapak', bapak: 'Bapak', kak: 'Kak', mas: 'Mas', mbak: 'Mbak', teh: 'Teh', bang: 'Bang' }[m[1].toLowerCase()] || rapiNama(m[1]);
      const n2 = m[3] && !BUKAN_NAMA.test(m[3]) ? ' ' + m[3] : '';
      return sap + ' ' + rapiNama(m[2] + n2);
    }
    return null;
  }

  function cariKampanye(asli) {
    const m = asli.match(/\[([A-Za-z0-9][A-Za-z0-9_-]{2,30})\]/);
    if (!m) return null;
    if (/^\d{1,2}[.:]\d{2}/.test(m[1])) return null;
    return m[1].toUpperCase();
  }

  /**
   * urai(teks, { ref: Date, namaAdmin }) → usulan ruas lead.
   */
  function urai(teks, opsi) {
    const o = opsi || {};
    const ref = o.ref ? new Date(o.ref) : new Date();
    const asli = String(teks == null ? '' : teks).slice(0, 20000);
    const pesan = bacaBaris(asli);
    // Isi pelanggan saja (bila ada ekspor) untuk minat; ruas lain dari seluruh teks.
    const namaPelanggan = cariNama(asli, pesan, o.namaAdmin);
    const isiPelanggan = pesan.length && namaPelanggan
      ? pesan.filter((p) => rapiNama(p.pengirim) === namaPelanggan).map((p) => p.isi).join('\n')
      : (pesan.length ? pesan.map((p) => p.isi).join('\n') : asli);
    const kecil = isiPelanggan.toLowerCase();

    const kota = KOTA.find(([re]) => re.test(kecil));
    const pax = cariPax(kecil);
    const budget = cariBudget(kecil);
    const prog = cariProgram(kecil);
    const telepon = cariTelepon(asli);
    const pengirimNomor = pesan.map((p) => Tel.normal(p.pengirim)).filter(Boolean);

    return {
      telepon: telepon[0] || pengirimNomor[0] || null,
      teleponLain: telepon.slice(1),
      nama: namaPelanggan,
      minat_bulan: cariBulan(kecil, ref),
      pax: pax.pax,
      tanya_jumlah: pax.tanyaJumlah,
      kota: kota ? kota[1] : null,
      kota_start: kota ? kota[2] : null,
      budget_min: budget.min,
      budget_max: budget.max,
      program: prog.program,
      program_plus: prog.plus,
      tier: prog.tier,
      tipe_kamar: cariKamar(kecil),
      kampanye: cariKampanye(asli),
      kontak_pertama_at: pesan.length ? pesan[0].waktu : null,
      jumlah_pesan: pesan.length,
    };
  }

  return { urai, bacaBaris, PERIODE_ISLAM };
});
