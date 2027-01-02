'use strict';

// Aturan kabar & pencocokan closing PMC → lead (PRD 02 §5–6). Murni, diuji.
const crypto = require('crypto');

const TOLERANSI_DETIK = 300;

/** Header `t=<epoch>,v1=<hmac>` atas `${t}.${badan}`; di luar 5 menit ditolak (anti putar ulang). */
function tandaSah(rahasia, header, badan, kini = Math.floor(Date.now() / 1000)) {
  const m = /^t=(\d{9,11}),v1=([a-f0-9]{64})$/.exec(String(header || ''));
  if (!rahasia || !m || Math.abs(kini - Number(m[1])) > TOLERANSI_DETIK) return false;
  const harap = crypto.createHmac('sha256', rahasia).update(`${m[1]}.${badan}`).digest();
  return crypto.timingSafeEqual(harap, Buffer.from(m[2], 'hex'));
}

const teleponClosing = (c) => [...new Set(c.jamaah.flatMap((j) => j.phones || []))];
const refClosing = (c) => [...new Set(c.jamaah.map((j) => j.crm_lead_ref).filter(Boolean))];

/** Cocok lewat nomor: hanya lead terbuka yang chat pertamanya mendahului closing; milik sales yang sama didahulukan. */
function pilihLewatNomor(c, kandidat) {
  const layak = kandidat.filter((l) => ['buka', 'tunda'].includes(l.sifat) && String(l.kontak_pertama_at) <= c.dibuat_at);
  return layak.find((l) => Number(l.owner_id) === c.marketing_id) || layak[0] || null;
}

/**
 * Tindakan atas satu lead untuk keadaan closing `c` (null = closing sudah dihapus):
 *   menang | status | gagal | null (tak ada yang berubah).
 * Dipanggil berulang untuk keadaan yang sama harus menghasilkan null.
 */
function tindakan(lead, c) {
  const ditolak = !c || c.batal || c.status === 'ditolak';
  const terikat = !!c && Number(lead.pmc_closing_id) === c.id;
  if (ditolak) return lead.sifat === 'menang' && (!c || terikat || lead.pmc_closing_kode === c.kode) ? 'gagal' : null;
  if (lead.sifat !== 'menang') return 'menang';
  if (!terikat && lead.pmc_closing_id) return null; // sudah terikat closing lain
  return terikat && lead.pmc_status === c.status ? null : 'status';
}

/**
 * Bolehkah admin menautkan closing `c` ke lead ini lewat kode? → pesan galat, atau null bila boleh.
 * Lead yang dibawa lewat serah terima selalu boleh. Selain itu closing harus atas nama pemilik lead, dan
 * closing yang sudah dipakai lead lain hanya boleh bila nomor lead ini memang ada di closing tersebut.
 */
function tolakTautan(lead, c, { leadLain = null } = {}) {
  if (refClosing(c).includes(lead.kode)) return null;
  if (c.marketing_id && Number(c.marketing_id) !== Number(lead.owner_id)) {
    return `Closing ${c.kode} tercatat di PMC atas nama sales lain. Minta SPV mengalihkan lead atau memperbaikinya di PMC.`;
  }
  if (leadLain && !teleponClosing(c).includes(lead.phone_e164)) return `Closing ${c.kode} sudah dipakai lead ${leadLain.kode}. Periksa lagi kodenya.`;
  return null;
}

/** Closing dikenali tanpa serah terima padahal atas nama sales lain → harus diputus SPV/CSO. */
const perluSengketa = (lead, c, lewat) => ['nomor telepon', 'kode closing'].includes(lewat) && !lead.pmc_closing_id
  && !!c.marketing_id && Number(c.marketing_id) !== Number(lead.owner_id);

const ASAL = { instagram: 'instagram', live_ig: 'instagram', tiktok: 'tiktok', live_tiktok: 'tiktok', facebook: 'facebook', web: 'web', biosite: 'web', visitor: 'lokasi' };
/** Sumber × kanal CRM → config/asalclosing.js PMC. */
const asalClosing = (l) => ({ haloai: 'halo_ai', mekari: 'mekari' }[l.sumber] || ASAL[l.kanal] || 'lainnya');

module.exports = { TOLERANSI_DETIK, tandaSah, teleponClosing, refClosing, pilihLewatNomor, tindakan, tolakTautan, perluSengketa, asalClosing };
