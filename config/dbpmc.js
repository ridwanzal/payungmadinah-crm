'use strict';

// Koneksi READ-ONLY ke DB PMC — HANYA untuk login sementara sebelum SSO (PRD 01).
// User MySQL-nya cuma punya SELECT pada users/levels/departments/branches
// (scripts/pmc_readonly_user.sql). Hapus berkas ini saat SSO aktif.
require('./db'); // memuat .env
const mysql = require('mysql2');

let pool = null;
function aktif() {
  return !!(process.env.PMC_DB_USER && process.env.PMC_DB_NAME);
}
function promisePool() {
  if (!aktif()) return null;
  if (!pool) {
    pool = mysql.createPool({
      host: process.env.PMC_DB_HOST || '127.0.0.1',
      port: process.env.PMC_DB_PORT || 3306,
      user: process.env.PMC_DB_USER,
      password: process.env.PMC_DB_PASS,
      database: process.env.PMC_DB_NAME,
      connectionLimit: 3,
      dateStrings: true,
      timezone: '+07:00',
      charset: 'utf8mb4',
      ...require('./dbaman').opsi(process.env.PMC_DB_HOST || '127.0.0.1'),
    });
    pool.on('error', (e) => console.error('[dbpmc]', e.code || e.message));
  }
  return pool.promise();
}

module.exports = { aktif, promisePool };
