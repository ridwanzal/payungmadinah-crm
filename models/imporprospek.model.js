'use strict';

// Impor prospek PMC, satu transaksi per prospek. Dijalankan ulang aman: pmc_prospek_id unik.
const { promisePool } = require('../config/db');

exports.sudahAda = async () => new Set((await promisePool.query('SELECT pmc_prospek_id AS id FROM crm_lead WHERE pmc_prospek_id IS NOT NULL'))[0].map((r) => r.id));
exports.pengguna = async () => new Map((await promisePool.query('SELECT id, nama, branch_id, aktif FROM crm_user'))[0].map((r) => [r.id, r]));
exports.nomorTerpakai = async () => new Set((await promisePool.query(
  "SELECT DISTINCT k.phone_e164 AS p FROM crm_kontak k JOIN crm_lead l ON l.kontak_id = k.id AND l.deleted_at IS NULL JOIN crm_stage s ON s.id = l.stage_id WHERE s.sifat IN ('buka','tunda') AND k.phone_e164 IS NOT NULL AND l.pmc_prospek_id IS NULL"))[0].map((r) => r.p));

exports.simpan = async (d, branchId) => {
  const conn = await promisePool.getConnection();
  try {
    await conn.beginTransaction();
    const { kontak: k, lead: l } = d;
    let kontakId = null;
    if (k.phone) [[{ id: kontakId } = {}]] = await conn.query('SELECT id FROM crm_kontak WHERE phone_e164 = ? FOR UPDATE', [k.phone]);
    if (!kontakId) {
      [{ insertId: kontakId }] = await conn.query('INSERT INTO crm_kontak (phone_e164, email, nama, kota, jenis_kelamin) VALUES (?, ?, ?, ?, ?)', [k.phone, k.email, k.nama, k.kota, k.jk]);
    }
    const [[st]] = await conn.query('SELECT id FROM crm_stage WHERE kode = ?', [l.stage]);
    const [[al]] = l.stage === 'gagal' ? await conn.query("SELECT id FROM crm_alasan_gagal WHERE kode = 'lainnya'") : [[null]];
    const [{ insertId: id }] = await conn.query(
      `INSERT INTO crm_lead (kontak_id, owner_id, branch_id, created_by, stage_id, suhu, minat_belum_tahu, sumber, kanal, catatan,
         kontak_pertama_at, respon_pertama_at, aktivitas_terakhir_at, menang_at, gagal_at, alasan_gagal_id, alasan_gagal_teks,
         pmc_closing_id, pmc_closing_kode, pmc_status, pmc_prospek_id, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [kontakId, d.ownerId, branchId, d.ownerId, st.id, l.suhu, l.minatBelumTahu, l.sumber, l.kanal, l.catatan,
        l.kontakPertama, d.aktivitas.length ? d.aktivitas[0].at : null, l.aktivitasTerakhir,
        l.stage === 'terdaftar' ? l.menangAt : null, l.stage === 'gagal' ? l.aktivitasTerakhir : null, al ? al.id : null, al ? 'Migrasi: tidak closing' : null,
        l.closing ? l.closing.id : null, l.closing ? l.closing.kode : null, l.closing ? l.closing.status : null, d.prospekId, l.kontakPertama]);
    // Kode memakai bulan chat pertama, bukan bulan impor.
    await conn.query('UPDATE crm_lead SET kode = ? WHERE id = ?', [`LD-${l.kontakPertama.slice(2, 4)}${l.kontakPertama.slice(5, 7)}-${String(id).padStart(5, '0')}`, id]);
    for (const p of d.minat) await conn.query('INSERT INTO crm_lead_minat_bulan (lead_id, periode) VALUES (?, ?)', [id, p]);
    for (const a of d.aktivitas) {
      await conn.query("INSERT INTO crm_activity (lead_id, jenis, arah, isi, terjadi_at, sumber, created_by) VALUES (?, 'catatan', '-', ?, ?, 'impor', ?)", [id, a.isi, a.at, a.oleh]);
    }
    await conn.query("INSERT INTO crm_activity (lead_id, jenis, arah, isi, terjadi_at, sumber) VALUES (?, 'sistem', '-', ?, NOW(), 'sistem')", [id, `Diimpor dari Prospek PMC #${d.prospekId}`]);
    await conn.query("INSERT INTO crm_lead_owner_log (lead_id, ke_user_id, sumber, alasan, oleh) VALUES (?, ?, 'impor', 'Pemilik di Prospek PMC', ?)", [id, d.ownerId, d.ownerId]);
    await conn.commit();
    return id;
  } catch (e) { await conn.rollback(); throw e; } finally { conn.release(); }
};
