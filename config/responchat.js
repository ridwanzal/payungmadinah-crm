'use strict';
// Waktu respon dari chat yang ditempel (PRD 07 §1a: di mode manual, waktu respon diambil dari
// cap waktu ekspor WhatsApp). Murni & diuji.
//
// pesan = hasil tempelchat.bacaBaris(): [{ waktu, pengirim, isi }] urut seperti di chat.
// Pelanggan = pengirim pesan pertama, kecuali pengirim itu jelas admin (namaAdmin / "Payung Madinah").
// Balasan pertama = pesan pertama SETELAH pesan pelanggan pertama, dari pengirim lain.
function rapi(s) {
  return String(s || '').trim().toLowerCase();
}

function adalahAdmin(pengirim, namaAdmin) {
  const p = rapi(pengirim);
  if (/payung|madinah|admin|\bcs\b|^anda$|^you$/.test(p)) return true;
  const depan = rapi(namaAdmin).split(/\s+/)[0];
  return !!depan && depan.length >= 3 && p.includes(depan);
}

function hitung(pesan, opsi) {
  const o = opsi || {};
  const list = (pesan || []).filter((m) => m && m.waktu && m.pengirim);
  if (!list.length) return { pelanggan: null, pertamaMasuk: null, balasanPertama: null, terakhir: null, menit: null };
  const pertama = list.find((m) => !adalahAdmin(m.pengirim, o.namaAdmin));
  if (!pertama) return { pelanggan: null, pertamaMasuk: null, balasanPertama: null, terakhir: list[list.length - 1].waktu, menit: null };
  const pelanggan = rapi(pertama.pengirim);
  const iPertama = list.indexOf(pertama);
  const balas = list.slice(iPertama + 1).find((m) => rapi(m.pengirim) !== pelanggan);
  const t = (w) => Date.parse(String(w).replace(' ', 'T'));
  const menit = balas ? Math.max(0, Math.round((t(balas.waktu) - t(pertama.waktu)) / 60000)) : null;
  return {
    pelanggan: pertama.pengirim,
    pertamaMasuk: pertama.waktu,
    balasanPertama: balas ? balas.waktu : null,
    terakhir: list[list.length - 1].waktu,
    menit,
  };
}

module.exports = { hitung, adalahAdmin };
