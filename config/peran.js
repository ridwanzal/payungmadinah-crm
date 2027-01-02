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

/** Pimpinan di luar Sales, baca saja: C-Level (≤2) & Manager (3) semua cabang, SPV (4) cabangnya. */
function pimpinanLuarSales(lo) {
  if (lo === null || lo < 1 || lo > 4) return null;
  return lo === 4 ? 'pantau_wil' : 'pantau';
}

function peranDari(u = {}) {
  if (u.is_system) return 'admin';
  // CEO: memantau seluruh tim, baca saja (config/lingkup.js bacaSaja).
  if (num(u.department_id) === DEPT_EXEC && num(u.level_order) === 1) return 'ceo';
  if (u.is_qa) return 'qa';
  const lo = num(u.level_order);
  if (num(u.department_id) !== DEPT_SALES) return pimpinanLuarSales(lo) || (u.crm_view ? 'viewer' : null);
  if (lo === null || lo >= 5) return 'staff';
  if (lo === 4) return 'spv';
  if (lo === 3) return 'manager';
  return 'cso';
}

/** Halaman pertama setelah login: CEO, CSO & pemantau langsung ke Papan Tim. */
function beranda(peran) {
  return ['ceo', 'cso', 'pantau', 'pantau_wil'].includes(peran) ? '/analisa/tim' : '/';
}

module.exports = { DEPT_SALES, DEPT_EXEC, peranDari, beranda };
