'use strict';

// Pemeriksaan ulang sesi terhadap PMC (PRD 01 AUTH-22). Murni, diuji.
const JEDA_MS = 60000;

const kosong = (v) => (v === null || v === undefined ? '' : String(v));

/**
 * @param user    req.session.user (salinan saat login)
 * @param loginAt epoch ms saat login
 * @param s       status akun PMC (bentuk I-02); null = akun tidak ada di PMC
 * @returns kalimat alasan bila sesi harus diakhiri, atau null
 */
function alasanAkhir(user, loginAt, s) {
  if (!s || !s.aktif) return 'Akun PMC Anda nonaktif. Hubungi HR/IT.';
  if (['department_id', 'level_id', 'branch_id'].some((k) => kosong(user[k]) !== kosong(s[k]))) {
    return 'Jabatan, departemen, atau cabang Anda berubah di PMC. Silakan masuk lagi.';
  }
  const minta = s.session_reauth_at ? Date.parse(s.session_reauth_at) : NaN;
  if (Number.isFinite(minta) && minta > (Number(loginAt) || 0)) return 'Pengaturan akun Anda diperbarui di PMC. Silakan masuk lagi.';
  return null;
}

module.exports = { JEDA_MS, alasanAkhir };
