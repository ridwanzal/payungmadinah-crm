'use strict';

// SSO lewat PMC (PRD 01): authorization code + PKCE. Murni, diuji.
// id_token bertanda tangan HS256 dengan SSO_CLIENT_SECRET (PMC config/ssocrm.js).
const crypto = require('crypto');

const LONGGAR_DETIK = 60;

function setelan(env = process.env) {
  return { issuer: (env.SSO_ISSUER || '').replace(/\/+$/, ''), id: env.SSO_CLIENT_ID || 'crm', rahasia: env.SSO_CLIENT_SECRET || '', redirect: env.SSO_REDIRECT_URI || '' };
}
const aktif = (env = process.env) => { const s = setelan(env); return !!(s.issuer && s.redirect && s.rahasia.length >= 32); };

const acak = () => crypto.randomBytes(32).toString('base64url');

/** → { titip: disimpan di sesi, url: tujuan redirect } */
function permintaan(next, s = setelan()) {
  const titip = { state: acak(), nonce: acak(), verifier: acak(), next, at: Date.now() };
  const q = new URLSearchParams({
    response_type: 'code', client_id: s.id, redirect_uri: s.redirect, scope: 'openid profile pmc', state: titip.state, nonce: titip.nonce,
    code_challenge: crypto.createHash('sha256').update(titip.verifier).digest('base64url'), code_challenge_method: 'S256',
  });
  return { titip, url: `${s.issuer}/authorize?${q}` };
}

/** Klaim id_token bila sah; melempar galat bila tidak. Algoritma dikunci HS256, bukan dibaca dari token. */
function periksaToken(jwt, nonce, s = setelan(), kini = Math.floor(Date.now() / 1000)) {
  const [h, b, t] = String(jwt || '').split('.');
  const harap = crypto.createHmac('sha256', s.rahasia).update(`${h}.${b}`).digest();
  const beri = Buffer.from(t || '', 'base64url');
  if (beri.length !== harap.length || !crypto.timingSafeEqual(beri, harap)) throw new Error('tanda tangan id_token salah');
  const c = JSON.parse(Buffer.from(b, 'base64url').toString('utf8'));
  if (c.iss !== s.issuer || c.aud !== s.id) throw new Error('iss/aud id_token salah');
  if (!(c.exp + LONGGAR_DETIK > kini) || !(c.iat - LONGGAR_DETIK < kini)) throw new Error('id_token kedaluwarsa');
  if (!nonce || c.nonce !== nonce) throw new Error('nonce id_token salah');
  return c;
}

/** Klaim → bentuk baris users PMC yang dipakai peranDari & simpanDariPmc. */
const penggunaDari = (c) => ({
  ...c.pmc, id: Number(c.sub), nama_lengkap: c.name, credential: c.preferred_username, email: c.email, nomor_handphone: c.phone_number,
});

const PESAN = {
  bukan_sales: 'Akun Anda belum punya akses ke CRM (khusus tim Sales dan pimpinan).',
  impersonation: 'CRM tidak bisa dibuka saat memakai "Lihat sebagai" di PMC.',
  nonaktif: 'Akun PMC Anda nonaktif. Hubungi HR/IT.',
};
const pesanTolak = (alasan) => PESAN[alasan] || 'PMC menolak permintaan masuk. Coba lagi.';

module.exports = { setelan, aktif, permintaan, periksaToken, penggunaDari, pesanTolak };
