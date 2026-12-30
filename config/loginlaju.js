'use strict';

// Batas percobaan login sementara (meniru semangat config/loginlaju.js PMC).
const MAKS_GAGAL = 5;
const JENDELA_MENIT = 15;

function terkunci(jumlahGagal) {
  return Number(jumlahGagal) >= MAKS_GAGAL;
}

// Samakan bentuk identitas: huruf kecil, tanpa spasi tepi.
function kunciIdentitas(s) {
  return String(s == null ? '' : s).trim().toLowerCase().slice(0, 128);
}

module.exports = { MAKS_GAGAL, JENDELA_MENIT, terkunci, kunciIdentitas };
