'use strict';

// Tautan ke halaman PMC, semuanya diturunkan dari PMC_URL supaya dev tidak mengarah ke produksi.
const BAWAAN = 'https://app.payungmadinah.id/dashboard';

function asal(env = process.env) {
  try { return new URL(env.PMC_URL || BAWAAN).origin; } catch (e) { return ''; }
}

/** Halaman Tambah Closing PMC; PMC_CLOSING_URL hanya bila alamatnya berbeda. */
function closing(env = process.env) {
  return env.PMC_CLOSING_URL || `${asal(env) || new URL(BAWAAN).origin}/sales/closing`;
}

module.exports = { asal, closing };
