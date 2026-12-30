'use strict';

// Menyusun email pemberitahuan. Semua fungsi publik menelan galatnya: email tak boleh menggagalkan aksi pengguna.
const T = require('./email.template');
const Antrean = require('./mail.queue');
const Email = require('../models/email.model');
const Lead = require('../models/lead.model');
const { setelan, saringPenerima } = require('../config/email');

const tautan = (p) => `${String(process.env.APP_URL || 'https://crm.payungmadinah.id').replace(/\/+$/, '')}${p}`;
const namaLead = (l) => l.nama || 'tanpa nama';

/** Isi murni → { subjek, html }. Nilai dari pengguna selalu di-escape. Nomor telepon jamaah tidak ditulis. */
function susun({ subjek, judul, sapa, isi, rincian = [], tombol }) {
  const baris = rincian.filter(([, v]) => v).map(([k, v]) => `<strong>${T.esc(k)}:</strong> ${T.esc(v)}`).join('<br>');
  return {
    subjek: subjek.replace(/\s+/g, ' ').trim(),
    html: T.wrap({
      title: subjek, preheader: isi,
      bodyHtml: T.heading(judul) + T.paragraph(`Assalamualaikum ${T.esc(sapa)},`) + T.paragraph(T.esc(isi))
        + (baris ? T.callout('info', baris) : '') + (tombol ? T.button(tombol[0], tautan(tombol[1])) : ''),
    }),
  };
}

const rincianLead = (l) => [['Lead', `${l.kode} · ${namaLead(l)}`], ['Tahap', l.stage_label]];

async function kirimKe(kategori, users, pelakuId, buat, kunci) {
  if (!setelan().siap || (await Lead.setting(`email_${kategori}`, '1')) === '0') return;
  for (const u of saringPenerima(users, pelakuId)) {
    await Antrean.antre({ kategori, ke: u.email, ...susun({ sapa: u.nama, ...buat(u) }), kunci: kunci ? `${kunci}:${u.id}` : null });
  }
}
const aman = (fn) => async (...a) => { try { await fn(...a); } catch (e) { console.error('[email]', e.code || e.message); } };

exports.leadDialihkan = aman(async (lead, target, pelaku, alasan) => kirimKe('lead_dialihkan', [target], pelaku.id, () => ({
  subjek: `Lead ${lead.kode} dialihkan ke Anda`,
  judul: 'Lead baru untuk Anda',
  isi: `${pelaku.nama} mengalihkan satu lead kepada Anda. Mohon segera ditindaklanjuti.`,
  rincian: [...rincianLead(lead), ['Pemilik sebelumnya', lead.owner_nama], ['Alasan', alasan]],
  tombol: ['Buka lead', `/lead/${lead.id}`],
})));

/** Dipanggil setiap sengketa dibuka; kunci per sengketa mencegah email dobel bila permintaannya diulang. */
exports.alihDiminta = aman(async (lead, sengketaId, pemohon, alasan) => {
  const users = [lead.owner_id ? await Lead.userById(lead.owner_id) : null, ...await Email.pemutus(lead.branch_id)].filter(Boolean);
  await kirimKe('alih_diminta', users, pemohon.id, (u) => {
    const pemilik = Number(u.id) === Number(lead.owner_id);
    return {
      subjek: `Permintaan alih lead ${lead.kode}`,
      judul: 'Permintaan alih lead',
      isi: pemilik ? `${pemohon.nama} meminta lead Anda dialihkan. SPV, Manager, atau CSO yang memutuskan.` : `${pemohon.nama} meminta alih lead milik ${lead.owner_nama || '-'}. Mohon diputuskan di Papan Tim.`,
      rincian: [...rincianLead(lead), ['Alasan', alasan]],
      tombol: pemilik ? ['Buka lead', `/lead/${lead.id}`] : ['Buka Papan Tim', '/analisa/tim'],
    };
  }, `alih_diminta:${sengketaId}`);
});

exports.alihDiputus = aman(async (lead, sengketa, keputusan, pelaku, catatan) => {
  const [pemohon, pemilik] = [await Lead.userById(sengketa.pemohon_id), lead.owner_id ? await Lead.userById(lead.owner_id) : null];
  const namaPemohon = pemohon ? pemohon.nama : 'pemohon';
  const hasil = {
    alih: `Lead dialihkan ke ${namaPemohon}.`,
    pemilik_plus_pembantu: `Pemilik tetap ${lead.owner_nama || '-'}, dan ${namaPemohon} menjadi pembantu.`,
    tetap: `Pemilik tetap ${lead.owner_nama || '-'}.`,
  }[keputusan];
  await kirimKe('alih_diputus', [pemohon, pemilik].filter(Boolean), pelaku.id, (u) => ({
    subjek: `Putusan permintaan alih lead ${lead.kode}`,
    judul: 'Permintaan alih sudah diputus',
    isi: `${pelaku.nama} memutuskan: ${hasil}`,
    rincian: [...rincianLead(lead), ['Catatan', catatan]],
    // Pemilik lama kehilangan akses ke lead yang sudah dialihkan.
    tombol: keputusan === 'alih' && Number(u.id) === Number(lead.owner_id) ? null : ['Buka lead', `/lead/${lead.id}`],
  }), `alih_diputus:${sengketa.id}`);
});

exports.closingDitolak = aman(async (lead, ket, pelakuId) => {
  const pemilik = lead.owner_id ? await Lead.userById(lead.owner_id) : null;
  if (!pemilik) return;
  await kirimKe('closing_ditolak', [pemilik], pelakuId, () => ({
    subjek: `Closing lead ${lead.kode} ${ket} di PMC`,
    judul: `Closing ${ket}`,
    isi: `Closing ini ${ket} di PMC. Lead kembali ke tahap Siap Daftar dan perlu diperbaiki hari ini.`,
    rincian: [['Lead', `${lead.kode} · ${namaLead(lead)}`], ['Kode closing', lead.pmc_closing_kode]],
    tombol: ['Buka lead', `/lead/${lead.id}`],
  }));
});

/** Email uji ke alamat pengirim permintaan. → true bila masuk antrean. */
exports.uji = (user) => Antrean.antre({
  kategori: 'uji', ke: user.email,
  ...susun({ subjek: 'Email uji CRM Payung Madinah', judul: 'Email CRM berfungsi', sapa: user.nama, isi: 'Ini email uji dari halaman Pengaturan CRM. Tidak ada yang perlu dilakukan.', tombol: ['Buka CRM', '/'] }),
});
exports.susun = susun;
