'use strict';

const path = require('path');
const mysql = require('mysql2');
const { opsi } = require('./dbaman');
// .env dimuat lewat path absolut agar aman di bawah cwd PM2 (pola PMC).
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Node ≥17 mengurai `localhost` ke ::1 lebih dulu; MySQL umumnya hanya di 127.0.0.1.
if (!process.env.DB_HOST || process.env.DB_HOST === 'localhost') process.env.DB_HOST = '127.0.0.1';

const pool = mysql.createPool({
  host: process.env.DB_HOST,
  user: process.env.DB_USER,
  password: process.env.DB_PASS,
  database: process.env.DB_NAME,
  port: process.env.DB_PORT,
  waitForConnections: true,
  connectionLimit: Number(process.env.DB_POOL_LIMIT) || 15,
  queueLimit: 0,
  enableKeepAlive: true,
  keepAliveInitialDelay: 10000,
  dateStrings: true, // tanggal apa adanya, tanpa geser zona waktu
  timezone: '+07:00',
  charset: 'utf8mb4',
  ...opsi(process.env.DB_HOST),
});

pool.on('error', (err) => console.error('[db] pool error:', err.code || err.message));

module.exports = { pool, promisePool: pool.promise() };
