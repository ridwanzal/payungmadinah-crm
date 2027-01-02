'use strict';
// Kepemilikan lead / anti double-chat (PRD 03 §5). Murni, diuji.
const JENDELA_BAWAAN = 14;

function hariSejak(waktu, ref) {
  if (!waktu) return Infinity;
  const t = new Date(String(waktu).replace(' ', 'T'));
  return (new Date(ref || Date.now()) - t) / 86400000;
}

/**
 * Lead terbuka bebas diklaim bila aktivitas terakhir lebih tua dari jendela, atau pemiliknya nonaktif.
 * Lead Ditunda: jendelanya baru berjalan sejak tanggal "ditunda sampai", karena diamnya disengaja.
 */
function bebas(lead, opsi) {
  const o = opsi || {};
  if (!lead || !['buka', 'tunda'].includes(lead.sifat)) return false;
  if (lead.owner_aktif === 0) return true;
  const jendela = o.jendelaHari || JENDELA_BAWAAN;
  if (lead.sifat === 'tunda' && lead.ditunda_sampai && hariSejak(`${String(lead.ditunda_sampai).slice(0, 10)}T00:00:00`, o.ref) <= jendela) return false;
  return hariSejak(lead.aktivitas_terakhir_at, o.ref) > jendela;
}

/**
 * Keputusan saat membuat lead untuk nomor yang sudah punya lead terbuka atau Ditunda.
 * → 'baru' (tak ada lead terbuka/Ditunda) | 'milik_saya' | 'dilindungi' | 'bebas'
 */
function keputusanDuplikat(leadTerbuka, userId, opsi) {
  if (!leadTerbuka) return 'baru';
  if (Number(leadTerbuka.owner_id) === Number(userId)) return 'milik_saya';
  return bebas(leadTerbuka, opsi) ? 'bebas' : 'dilindungi';
}

module.exports = { JENDELA_BAWAAN, bebas, keputusanDuplikat, hariSejak };
