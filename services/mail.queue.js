'use strict';

// Antrean email dalam proses (pola services/mail.queue.js PMC). Permintaan pengguna tidak menunggu SMTP.
// Penjaga reputasi: alamat tak sah/diblokir tak menyentuh SMTP, plafon per jam, dan berhenti total
// saat penyedia menolak akun pengirim (kejadian 11 Juli 2026: docs/EMAIL_DELIVERABILITY.md di PMC).
const { setelan, jedaUlang } = require('../config/email');
const Mailer = require('../config/mailer');
const Email = require('../models/email.model');
const { checkRecipient, classifySmtpError, normalizeEmail, isValidFormat } = require('./mail.deliverability');

const POLL_MS = 30000;
const MAKS_PERCOBAAN = 3;

let jalan = false;
let berhenti = { sampai: 0, alasan: '' };

const dijeda = () => Date.now() < berhenti.sampai;

/** → true bila masih boleh lanjut ke email berikutnya. */
async function kirimSatu(s) {
  if (dijeda() || await Email.terkirimSejamIni() >= s.perJam) return false;
  const row = await Email.klaim();
  if (!row) return false;

  const blokir = s.izin.length && !s.izin.includes(row.ke) ? 'Di luar MAIL_ALLOWLIST' : await Email.alasanBlokir(row.ke);
  if (blokir) { await Email.blokirBaris(row.id, blokir); return true; }
  const cek = await checkRecipient(row.ke);
  if (!cek.ok) {
    await Email.blokir(row.ke, cek.detail);
    await Email.blokirBaris(row.id, cek.detail);
    return true;
  }

  try {
    await Mailer.kirim(row);
  } catch (e) {
    const v = classifySmtpError(e);
    console.error(`[email] #${row.id} ${v.kind}: ${v.detail}`);
    if (v.kind === 'sender_blocked') {
      berhenti = { sampai: Date.now() + s.jedaTolakMenit * 60000, alasan: v.detail };
      await Email.tunda(row.id, s.jedaTolakMenit, v.detail, false);
      return false;
    }
    if (v.kind === 'recipient_permanent') {
      await Email.blokir(row.ke, v.detail);
      await Email.gagal(row.id, v.detail);
    } else if (row.percobaan + 1 >= MAKS_PERCOBAAN) await Email.gagal(row.id, v.detail);
    else await Email.tunda(row.id, jedaUlang(row.percobaan + 1), v.detail, true);
    return true;
  }
  await Email.terkirim(row.id);
  return true;
}

async function kuras() {
  const s = setelan();
  if (jalan || !s.siap) return;
  jalan = true;
  try {
    await Email.lepasNyangkut();
    await Email.bersihkan();
    for (let i = 0; i < 20 && await kirimSatu(s); i += 1);
  } catch (e) { console.error('[email]', e.code || e.message); } finally { jalan = false; }
}

/** Antre satu email. → true bila akan dikirim. */
exports.antre = async ({ kategori, ke, subjek, html, kunci }) => {
  const s = setelan();
  if (!s.siap) return false;
  const alamat = normalizeEmail(ke);
  let tolak = null;
  if (!isValidFormat(alamat)) tolak = 'Alamat tidak sah';
  else if (s.izin.length && !s.izin.includes(alamat)) tolak = 'Di luar MAIL_ALLOWLIST';
  else tolak = await Email.alasanBlokir(alamat);
  const baru = await Email.antre({ kategori, ke: alamat, subjek, html, kunci, tolak });
  if (baru && !tolak) setImmediate(kuras);
  return baru && !tolak;
};

exports.kuras = kuras;
exports.status = () => {
  const s = setelan();
  return { siap: s.siap, alasan: s.alasan, dari: s.dari, perJam: s.perJam, izin: s.izin, dijeda: dijeda() ? berhenti.alasan : null };
};
/** Setelah akun email dibereskan di panel penyedia: jangan tunggu masa jeda habis. */
exports.lanjutkan = () => { berhenti = { sampai: 0, alasan: '' }; setImmediate(kuras); };

exports.mulai = () => {
  const s = setelan();
  if (!s.siap) { console.warn(`[email] tidak aktif: ${s.alasan}`); return; }
  console.log(`[email] antrean aktif (maks ${s.perJam}/jam)`);
  kuras();
  setInterval(kuras, POLL_MS).unref();
};
