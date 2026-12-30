'use strict';

// Pemetaan sales_prospek PMC → lead CRM (PRD 02 §7). Murni, diuji.
const Per = require('./periode');

const KANAL = { instagram: 'instagram', facebook: 'facebook', web: 'web', landing_page: 'web', threads: 'threads', biosite: 'biosite', organic: 'organic', visitor: 'visitor', agen: 'agen', crm: 'crm' };
const SUHU = ['dingin', 'hangat', 'panas'];
const BULAN = [['jan'], ['feb'], ['mar'], ['apr'], ['mei', 'may'], ['jun'], ['jul'], ['agu', 'ags', 'aug'], ['sep'], ['okt', 'oct'], ['nov'], ['des', 'dec']];

/** Teks bebas minat_trip → bulan YYYY-MM. Hanya bila bulan DAN tahun tertulis; selain itu tidak ditebak. */
function bulanDari(teks) {
  const out = new Set();
  const s = String(teks || '').toLowerCase();
  for (const m of s.matchAll(/\b([a-z]{3,9})[\s\-/']*(20\d{2})\b/g)) {
    const i = BULAN.findIndex((p) => p.some((x) => m[1].startsWith(x)) && Per.NAMA.concat(['May', 'August', 'October', 'December', 'Ags', 'Aug', 'Oct', 'Dec']).concat(Per.PENDEK).some((n) => n.toLowerCase() === m[1]));
    if (i >= 0) out.add(Per.dari(Number(m[2]), i + 1));
  }
  return [...out].filter(Per.sah).sort();
}

/** Tahap dari sifat status PMC; yang masih proses dibaca dari jejak follow-up. */
function tahap(p) {
  if (p.closing && ['acc', 'menunggu_acc'].includes(p.closing.status)) return 'terdaftar';
  if (p.sifat === 'closing') return 'terdaftar';
  if (p.sifat === 'gagal') return 'gagal';
  if (!p.followup.length) return 'baru';
  return p.kategori === 'panas' ? 'pertimbangan' : p.followup.length > 1 ? 'konsultasi' : 'dihubungi';
}

function petakan(p) {
  const minat = [...new Set([...(Per.sah(p.minat_periode) ? [p.minat_periode] : []), ...bulanDari(p.minat_trip)])].sort();
  const kontakPertama = p.chat_mulai_at || p.dibuat_at;
  const akhir = [kontakPertama, p.handover_at, ...p.followup.map((f) => f.at)].filter(Boolean).sort().pop();
  return {
    prospekId: p.id, ownerId: p.owner_id,
    kontak: { phone: p.phones[0] || null, nama: p.nama || null, kota: p.kota ? p.kota.slice(0, 64) : null, email: p.email || null, jk: p.jenis_kelamin },
    lead: {
      stage: tahap(p), suhu: SUHU.includes(p.kategori) ? p.kategori : null, sumber: 'organik', kanal: KANAL[p.sumber] || 'lainnya',
      minatBelumTahu: minat.length ? 0 : 1, kontakPertama, aktivitasTerakhir: akhir,
      catatan: [p.minat_trip && `Minat: ${p.minat_trip}`, p.catatan].filter(Boolean).join('\n') || null,
      closing: p.closing && p.closing.status !== 'ditolak' ? p.closing : null,
      menangAt: p.handover_at || akhir,
    },
    minat,
    aktivitas: p.followup.map((f) => ({ at: f.at, isi: f.catatan, oleh: f.oleh })),
  };
}

module.exports = { bulanDari, tahap, petakan };
