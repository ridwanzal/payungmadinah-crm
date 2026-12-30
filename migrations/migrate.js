#!/usr/bin/env node
'use strict';
/*
 * Runner migrasi berurutan & idempoten (pola PMC).
 *   npm run migrate          # terapkan yang belum
 *   npm run migrate:status   # daftar applied/pending
 * Berkas: NNN_nama.sql, dijalankan menaik, dicatat di schema_migrations.
 */
const fs = require('fs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });
const mysql = require('mysql2/promise');
const { opsi } = require('../config/dbaman');

const FILE_RE = /^\d{3,}_.*\.sql$/;

async function main() {
  const statusOnly = process.argv.includes('--status');
  const files = fs.readdirSync(__dirname).filter((f) => FILE_RE.test(f)).sort();
  const conn = await mysql.createConnection({
    host: !process.env.DB_HOST || process.env.DB_HOST === 'localhost' ? '127.0.0.1' : process.env.DB_HOST,
    user: process.env.DB_USER,
    password: process.env.DB_PASS,
    database: process.env.DB_NAME,
    port: process.env.DB_PORT,
    multipleStatements: true,
    ...opsi(process.env.DB_HOST || '127.0.0.1'),
  });
  try {
    await conn.query(`CREATE TABLE IF NOT EXISTS schema_migrations (
      filename VARCHAR(255) NOT NULL PRIMARY KEY,
      applied_at TIMESTAMP NOT NULL DEFAULT CURRENT_TIMESTAMP
    ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4`);
    const [rows] = await conn.query('SELECT filename FROM schema_migrations');
    const applied = new Set(rows.map((r) => r.filename));
    for (const f of files) {
      if (applied.has(f)) { if (statusOnly) console.log('applied ', f); continue; }
      if (statusOnly) { console.log('PENDING ', f); continue; }
      console.log('menerapkan', f);
      await conn.query(fs.readFileSync(path.join(__dirname, f), 'utf8'));
      await conn.query('INSERT INTO schema_migrations (filename) VALUES (?)', [f]);
    }
    if (!statusOnly) console.log('Migrasi selesai.');
  } finally {
    await conn.end();
  }
}

main().catch((e) => { console.error(e.message); process.exit(1); });
