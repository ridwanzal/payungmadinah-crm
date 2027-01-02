'use strict';
// Lingkup data per peran (PRD 01 §6). Staff: lead sendiri + yang dibantu. SPV: cabangnya.
// Manager/CSO/CEO/QA: semua. Viewer: agregat saja (tak membuka lead).
// Baca saja: CEO, pantau (C-Level & Manager luar Sales, semua cabang), pantau_wil (SPV luar Sales, cabangnya).
const SEMUA = ['manager', 'cso', 'ceo', 'qa', 'admin', 'pantau'];
const WILAYAH = ['spv', 'pantau_wil'];
const BACA = ['ceo', 'pantau', 'pantau_wil'];

function lihatSemua(u) { return !!u && SEMUA.includes(u.peran); }
/** Lingkupnya satu cabang? */
function sewilayah(u) { return !!u && WILAYAH.includes(u.peran); }
function pemimpin(u) { return sewilayah(u) || lihatSemua(u); }
function bukaLead(u) { return !!u && u.peran && u.peran !== 'viewer'; }

/** Memantau saja: semua mutasi ditolak di routes/index.js. */
function bacaSaja(u) { return !!u && BACA.includes(u.peran); }
/** Tab awal Lead/Pipeline: CSO & pemantau melihat tim, lainnya lead sendiri. */
function tabBawaan(u) { return u && (u.peran === 'cso' || bacaSaja(u)) ? 'tim' : 'saya'; }

/** Klausa SQL lingkup untuk alias lead `l`. tab: saya | tim | semua. */
function klausa(u, tab) {
  if (!u) return { sql: '0', params: [] };
  const saya = { sql: '(l.owner_id = ? OR EXISTS (SELECT 1 FROM crm_lead_helper h WHERE h.lead_id = l.id AND h.user_id = ?))', params: [u.id, u.id], milik: u.id };
  if (tab === 'saya' || !pemimpin(u)) return u.peran === 'viewer' ? { sql: '0', params: [] } : saya;
  if (sewilayah(u)) {
    return u.branch_id ? { sql: '(l.branch_id = ? OR l.owner_id = ?)', params: [u.branch_id, u.id] } : saya;
  }
  return { sql: '1', params: [] };
}

/** Boleh melihat satu lead? */
function bolehLihat(u, lead, helperIds) {
  if (!bukaLead(u) || !lead) return false;
  if (lihatSemua(u)) return true;
  if (Number(lead.owner_id) === Number(u.id)) return true;
  if ((helperIds || []).map(Number).includes(Number(u.id))) return true;
  return sewilayah(u) && u.branch_id && Number(lead.branch_id) === Number(u.branch_id);
}

/** Boleh mengubah (log, stage, tugas)? Pemilik, SPV cabangnya, Manager, CSO. Pembantu hanya baca. */
function bolehUbah(u, lead) {
  if (!bukaLead(u) || !lead || bacaSaja(u)) return false;
  if (u.peran === 'manager' || u.peran === 'cso' || u.peran === 'admin') return true;
  if (Number(lead.owner_id) === Number(u.id)) return true;
  return u.peran === 'spv' && u.branch_id && Number(lead.branch_id) === Number(u.branch_id);
}

/** Boleh mengalihkan pemilik ke orang lain (bukan klaim)? */
function bolehAlihkan(u, lead) {
  return bolehUbah(u, lead);
}

module.exports = { bacaSaja, tabBawaan, sewilayah, lihatSemua, pemimpin, bukaLead, klausa, bolehLihat, bolehUbah, bolehAlihkan };
