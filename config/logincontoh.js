'use strict';
// Login user CONTOH (seed 990001–990099) untuk DEV saja, lewat form login biasa.
// Aktif hanya bila NODE_ENV & APP_ENV = development dan DEV_CONTOH_SANDI (≥ 8 karakter) diisi.
// Akun: contoh<ID> atau contoh<ID>@contoh.invalid · sandi: nilai DEV_CONTOH_SANDI.
const crypto = require('crypto');

function aktif(env = process.env) {
  return env.NODE_ENV === 'development' && env.APP_ENV === 'development' && String(env.DEV_CONTOH_SANDI || '').length >= 8;
}

// Superadmin contoh (ID 990000): email dari DEV_SUPERADMIN_EMAIL, sandi dicek ke bcrypt DEV_SUPERADMIN_SANDI_HASH.
const ID_SUPERADMIN = 990000;
function superadmin(credential, env = process.env) {
  const e = String(env.DEV_SUPERADMIN_EMAIL || '').trim().toLowerCase();
  return !!e && !!env.DEV_SUPERADMIN_SANDI_HASH && String(credential || '').trim().toLowerCase() === e;
}

/** credential → id user contoh, atau null. */
function idDari(credential, env = process.env) {
  if (superadmin(credential, env)) return ID_SUPERADMIN;
  const m = /^contoh(99\d{4})(@contoh\.invalid)?$/i.exec(String(credential || '').trim());
  const id = m ? Number(m[1]) : null;
  return id && id >= 990001 && id <= 990099 ? id : null;
}

async function sandiCocokUntuk(id, sandi, env = process.env) {
  if (id === ID_SUPERADMIN) return require('bcrypt').compare(String(sandi), String(env.DEV_SUPERADMIN_SANDI_HASH || ''));
  return sandiCocok(sandi, env);
}

function sandiCocok(sandi, env = process.env) {
  const a = crypto.createHash('sha256').update(String(sandi)).digest();
  const b = crypto.createHash('sha256').update(String(env.DEV_CONTOH_SANDI || '')).digest();
  return crypto.timingSafeEqual(a, b);
}

/** Saring crm_user: user contoh hanya melihat tim contoh, user asli hanya tim asli dari PMC. */
const CONTOH_SQL = 'id BETWEEN 990000 AND 990099';
const idContoh = (id) => Number(id) >= 990000 && Number(id) <= 990099;
function klausaTim(user) {
  return idContoh(user && user.id) ? CONTOH_SQL : `NOT (${CONTOH_SQL})`;
}

module.exports = { CONTOH_SQL, idContoh, klausaTim, aktif, idDari, sandiCocok, sandiCocokUntuk, ID_SUPERADMIN };
