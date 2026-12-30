'use strict';
// Kosakata sumber × kanal — salinan registri PMC config/asalkanal.js (SUMBER, KANAL_ASAL).
// Jaga tetap sama dengan PMC; nanti diganti GET /lookups (PRD 02 I-05).
const SUMBER = [
  { key: 'organik', label: 'Chat Organik' },
  { key: 'haloai', label: 'Halo AI' },
  { key: 'mekari', label: 'Mekari Qontak' },
];
const KANAL = [
  { key: 'instagram', label: 'Instagram' }, { key: 'tiktok', label: 'TikTok' },
  { key: 'facebook', label: 'Facebook' }, { key: 'web', label: 'Web' },
  { key: 'organic', label: 'Organic' }, { key: 'visitor', label: 'Visitor' },
  { key: 'agen', label: 'Agen' }, { key: 'crm', label: 'CRM' },
  { key: 'threads', label: 'Threads' }, { key: 'biosite', label: 'BioSite' },
  { key: 'live_ig', label: 'Live IG' }, { key: 'live_tiktok', label: 'Live TikTok' },
  { key: 'lainnya', label: 'Lainnya' },
];
const PROGRAM = [
  { key: 'umroh_reguler', label: 'Umroh Reguler' }, { key: 'umroh_plus', label: 'Umroh Plus' },
  { key: 'haji_khusus', label: 'Haji Khusus' }, { key: 'haji_furoda', label: 'Haji Furoda' },
  { key: 'lainnya', label: 'Lainnya' },
];
const KOTA_START = [
  { key: 'CGK', label: 'Jakarta (CGK)' }, { key: 'BDO', label: 'Bandung (BDO)' }, { key: 'SBM', label: 'Palembang (SBM)' },
];
const KAMAR = ['quad', 'triple', 'double'];
const TIPE = ['individu', 'keluarga', 'rombongan', 'repeat', 'referral'];
const SUHU = ['dingin', 'hangat', 'panas'];
const HUBUNGAN = ['suami', 'istri', 'anak', 'orang tua', 'saudara', 'teman', 'jamaah komunitas'];

const ada = (list, k) => list.some((x) => (x.key || x) === k);
const label = (list, k) => (list.find((x) => x.key === k) || {}).label || k || '';

module.exports = { SUMBER, KANAL, PROGRAM, KOTA_START, KAMAR, TIPE, SUHU, HUBUNGAN, ada, label };
