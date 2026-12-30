'use strict';
// MySQL 8 (caching_sha2_password) meminta kunci publik RSA saat cache auth server kosong
// (mis. setelah MySQL restart). Mengambil kunci tanpa TLS hanya aman bila koneksinya lokal,
// jadi diizinkan otomatis untuk host loopback saja; host jarak jauh wajib TLS (DB_SSL=1)
// atau izin eksplisit DB_ALLOW_PUBLIC_KEY=1.
const LOKAL = ['127.0.0.1', 'localhost', '::1'];

function opsi(host, env = process.env) {
  const o = {};
  if (env.DB_SSL === '1') o.ssl = { rejectUnauthorized: env.DB_SSL_VERIFY !== '0' };
  if (LOKAL.includes(String(host || '').trim()) || env.DB_ALLOW_PUBLIC_KEY === '1') o.allowPublicKeyRetrieval = true;
  return o;
}

module.exports = { opsi };
