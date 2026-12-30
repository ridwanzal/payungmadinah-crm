'use strict';

// Peran CRM diturunkan dari klaim PMC (PRD 01 §6.2), meniru config/sales.js PMC.
// level_order kosong = staff (gagal sempit): Number(null) === 0 tidak boleh terbaca
// sebagai jabatan tertinggi.
const DEPT_SALES = 9;
const DEPT_EXEC = 3;

function num(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) ? n : null;
}

function peranDari(u = {}) {
  if (u.is_system) return 'admin';
  // CEO: memantau seluruh tim, baca saja (config/lingkup.js bacaSaja).
  if (num(u.department_id) === DEPT_EXEC && num(u.level_order) === 1) return 'ceo';
  if (u.is_qa) return 'qa';
  if (num(u.department_id) !== DEPT_SALES) return u.crm_view ? 'viewer' : null;
  const lo = num(u.level_order);
  if (lo === null || lo >= 5) return 'staff';
  if (lo === 4) return 'spv';
  if (lo === 3) return 'manager';
  return 'cso';
}

/** Halaman pertama setelah login: CEO & CSO memantau, jadi langsung ke Papan Tim. */
function beranda(peran) {
  return peran === 'ceo' || peran === 'cso' ? '/analisa/tim' : '/';
}

module.exports = { DEPT_SALES, DEPT_EXEC, peranDari, beranda };
