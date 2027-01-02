'use strict';
/**
 * Seed user contoh untuk DEV (crm_user). Bukan akun PMC: ID 990001–990099 tidak ada di PMC,
 * jadi tak bisa login lewat akun PMC. Pakai dengan DEV_LOGIN_USER_ID=<id> (+ DEV_LOGIN_LEVEL_ORDER,
 * DEV_LOGIN_BRANCH_ID, DEV_LOGIN_NAMA sesuai baris di bawah).
 *
 *   npm run seed:user            # tambah/perbarui (idempoten)
 *   npm run seed:user -- --hapus # hapus user contoh
 *
 * Hanya jalan bila NODE_ENV & APP_ENV = development.
 */
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

if (process.env.NODE_ENV !== 'development' || process.env.APP_ENV !== 'development') {
  console.error('Ditolak: seed user contoh hanya untuk NODE_ENV & APP_ENV = development.');
  process.exit(1);
}

const { pool, promisePool } = require('../config/db');
const { peranDari, DEPT_SALES } = require('../config/peran');

// level_order: ≤2 CSO · 3 Manager · 4 SPV · ≥5 Staff. is_qa → QA. Dept lain: ≤3 pantau · 4 pantau_wil · ≥5 viewer.
const CABANG = { 1: 'Jakarta', 2: 'Bandung', 3: 'Surabaya' };
const USERS = [
  { id: 990001, nama: 'Hana CSO (Contoh)', level_order: 2, level_name: 'CSO', branch_id: 1 },
  { id: 990002, nama: 'Fajar Manager (Contoh)', level_order: 3, level_name: 'Sales Manager', branch_id: 1 },
  { id: 990003, nama: 'Sari SPV Jakarta (Contoh)', level_order: 4, level_name: 'Supervisor Sales', branch_id: 1 },
  { id: 990004, nama: 'Dimas SPV Bandung (Contoh)', level_order: 4, level_name: 'Supervisor Sales', branch_id: 2 },
  { id: 990011, nama: 'Rina Admin Sales (Contoh)', level_order: 5, level_name: 'Admin Sales', branch_id: 1 },
  { id: 990012, nama: 'Budi Admin Sales (Contoh)', level_order: 5, level_name: 'Admin Sales', branch_id: 1 },
  { id: 990013, nama: 'Ayu Admin Sales (Contoh)', level_order: 5, level_name: 'Admin Sales', branch_id: 1 },
  { id: 990014, nama: 'Yusuf Admin Sales (Contoh)', level_order: 5, level_name: 'Admin Sales', branch_id: 2 },
  { id: 990015, nama: 'Nisa Admin Sales (Contoh)', level_order: 5, level_name: 'Admin Sales', branch_id: 2 },
  { id: 990016, nama: 'Rizki Admin Sales (Contoh)', level_order: 5, level_name: 'Admin Sales', branch_id: 3 },
  { id: 990017, nama: 'Lina Admin CS (Contoh)', level_order: 6, level_name: 'Admin CS', branch_id: 3 },
  { id: 990021, nama: 'Tari QA (Contoh)', level_order: 5, level_name: 'Quality Assurance', branch_id: 1, is_qa: 1 },
  { id: 990031, nama: 'Andi Finance (Contoh)', level_order: 5, level_name: 'Staff Finance', branch_id: 1, department_id: 4, crm_view: 1 },
  { id: 990032, nama: 'Citra CTO (Contoh)', level_order: 2, level_name: 'Chief Technology Officer (CTO)', branch_id: 3, department_id: 7 },
  { id: 990033, nama: 'Bayu Manager Operasional (Contoh)', level_order: 3, level_name: 'Operations Manager', branch_id: 1, department_id: 5 },
  { id: 990034, nama: 'Gita SPV Dokumen Bandung (Contoh)', level_order: 4, level_name: 'SPV Document', branch_id: 2, department_id: 5 },
];

async function main() {
  if (process.argv.includes('--hapus')) {
    const [r] = await promisePool.query('DELETE FROM crm_user WHERE id BETWEEN 990000 AND 990099');
    console.log(`User contoh dihapus: ${r.affectedRows}`);
    return;
  }
  for (const u of USERS) {
    const d = { department_id: DEPT_SALES, ...u };
    const peran = peranDari(d);
    const supervisor = d.level_order >= 5 ? USERS.find((s) => s.level_order === 4 && !s.department_id && s.branch_id === d.branch_id) : null;
    await promisePool.query(
      `INSERT INTO crm_user (id, nama, email, phone, department_id, level_nama, level_order, peran, branch_id, branch_kota, supervisor_id, aktif, synced_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 1, NOW())
       ON DUPLICATE KEY UPDATE nama=VALUES(nama), email=VALUES(email), phone=VALUES(phone), department_id=VALUES(department_id),
         level_nama=VALUES(level_nama), level_order=VALUES(level_order), peran=VALUES(peran), branch_id=VALUES(branch_id),
         branch_kota=VALUES(branch_kota), supervisor_id=VALUES(supervisor_id), aktif=1, synced_at=NOW()`,
      [d.id, d.nama, `contoh${d.id}@contoh.invalid`, `+62800${d.id}`, d.department_id, d.level_name, d.level_order,
        peran, d.branch_id, CABANG[d.branch_id], supervisor ? supervisor.id : null]
    );
    console.log(`${String(d.id).padEnd(7)} ${String(peran).padEnd(8)} ${CABANG[d.branch_id].padEnd(9)} ${d.nama}`);
  }
  // Superadmin contoh (peran admin: akses penuh + Pengaturan). Email dari .env, sandi bcrypt di .env.
  const email = String(process.env.DEV_SUPERADMIN_EMAIL || '').trim().toLowerCase();
  if (email) {
    await promisePool.query(
      `INSERT INTO crm_user (id, nama, email, department_id, level_nama, level_order, peran, branch_id, branch_kota, aktif, synced_at)
       VALUES (990000, 'Superadmin (Contoh)', ?, ?, 'Superadmin', 1, 'admin', 1, 'Jakarta', 1, NOW())
       ON DUPLICATE KEY UPDATE email=VALUES(email), peran='admin', aktif=1, synced_at=NOW()`, [email, DEPT_SALES]);
    console.log(`990000  admin    Jakarta   Superadmin (Contoh) · ${email}`);
  }
  console.log(`\n${USERS.length} user contoh siap. Login dev: DEV_LOGIN_USER_ID=<id> DEV_LOGIN_LEVEL_ORDER=<lo> DEV_LOGIN_BRANCH_ID=<cabang>`);
}

main().catch((e) => { console.error(e.message); process.exitCode = 1; }).finally(() => pool.end());
