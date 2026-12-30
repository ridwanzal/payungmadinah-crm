'use strict';

// Baca akun PMC (read-only). Bentuk pencarian sama dengan models/auth.model.js PMC:
// credential, email, atau nomor HP. Hapus saat SSO aktif.
const dbpmc = require('../config/dbpmc');
const { DEPT_SALES, DEPT_EXEC } = require('../config/peran');

function normalizePhone(c) {
  const mirip = /^[+()\-\s\d]+$/.test(c) && c.replace(/\D/g, '').length >= 7;
  if (!mirip) return null;
  let d = c.replace(/\D/g, '');
  if (d.startsWith('62')) d = d.slice(2);
  else if (d.startsWith('0')) d = d.slice(1);
  return d.replace(/^0+/, '') || null;
}

/** Daftar pemakai CRM yang aktif di PMC: tim Sales, CEO, akun sistem, QA. Tanpa kolom sandi. */
exports.timSales = async () => {
  const db = dbpmc.promisePool();
  if (!db) return [];
  const [rows] = await db.query(
    `SELECT u.id, u.credential, u.email, u.nama_lengkap, u.nomor_handphone, u.department_id, u.level_id,
            u.branch_id, u.supervisor_id, u.is_system, u.is_qa, l.name AS level_name, l.level_order, b.city AS branch_city
       FROM users u
       LEFT JOIN levels l ON l.id = u.level_id
       LEFT JOIN branches b ON b.id = u.branch_id
      WHERE u.status = 1 AND u.is_resigning = 0
        AND (u.department_id = ? OR u.is_system = 1 OR u.is_qa = 1 OR (u.department_id = ? AND l.level_order = 1))`,
    [DEPT_SALES, DEPT_EXEC]
  );
  return rows;
};

/** Status akun, bentuknya sama dengan API I-02 (medan yang dipakai CRM). null = akun tidak ada. */
exports.status = async (id) => {
  const [rows] = await dbpmc.promisePool().query(
    `SELECT status, is_resigning, department_id, level_id, branch_id,
            DATE_FORMAT(session_reauth_at, '%Y-%m-%dT%H:%i:%s+07:00') AS session_reauth_at
       FROM users WHERE id = ?`, [id]);
  const u = rows[0];
  return u ? { ...u, aktif: Number(u.status) === 1 && Number(u.is_resigning) !== 1 } : null;
};

exports.cariUntukLogin = async (credential) => {
  const db = dbpmc.promisePool();
  const cred = String(credential == null ? '' : credential).trim();
  if (!db || !cred) return null;
  const phone = normalizePhone(cred);
  const [rows] = await db.query(
    `SELECT u.id, u.credential, u.password, u.email, u.nama_lengkap, u.nomor_handphone,
            u.department_id, u.level_id, u.branch_id, u.status, u.is_resigning, u.is_system, u.is_qa,
            u.foto_profile, u.supervisor_id, l.name AS level_name, l.level_order, b.city AS branch_city
       FROM users u
       LEFT JOIN levels l ON l.id = u.level_id
       LEFT JOIN branches b ON b.id = u.branch_id
      WHERE u.credential = ? OR u.email = ? OR (? IS NOT NULL AND u.nomor_handphone = ?)
      ORDER BY (u.credential = ?) DESC, (u.email = ?) DESC
      LIMIT 1`,
    [cred, cred, phone, phone, cred, cred]
  );
  return rows[0] || null;
};
