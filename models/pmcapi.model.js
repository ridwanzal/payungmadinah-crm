'use strict';

// Klien API integrasi PMC (PRD 02 §4). Kunci dibuat di repo PMC: npm run crm:kunci.
const BATAS_MS = 8000;

function aktif(env = process.env) {
  return !!(env.PMC_API_BASE && env.PMC_API_KEY);
}

async function ambil(jalur, aktorId, kirim) {
  const headers = { Authorization: `Bearer ${process.env.PMC_API_KEY}`, Accept: 'application/json' };
  if (aktorId) headers['X-CRM-Actor'] = String(aktorId);
  const r = await fetch(process.env.PMC_API_BASE.replace(/\/+$/, '') + jalur, {
    headers: kirim ? { ...headers, 'Content-Type': 'application/json' } : headers,
    ...(kirim ? { method: 'POST', body: JSON.stringify(kirim) } : {}), redirect: 'error', signal: AbortSignal.timeout(BATAS_MS),
  });
  const j = await r.json().catch(() => null);
  if (!r.ok || !j || !j.success) {
    const e = new Error(`API PMC ${jalur}: ${r.status} ${(j && j.message) || ''}`.trim());
    e.pesanPmc = j && j.message;
    throw e;
  }
  return j.data;
}

/** Medan I-01 → bentuk baris users yang dipakai peranDari & simpanDariPmc. */
function dariApi(u) {
  return {
    ...u, nama_lengkap: u.nama, nomor_handphone: u.phone, level_name: u.level_nama, branch_city: u.branch_kota,
  };
}

/** I-01: calon pemakai CRM yang aktif di PMC. */
const pengguna = async () => (await ambil('/users')).filter((u) => u.aktif).map(dariApi);

/** I-02: status akun; null = akun tidak ada. 404 karena alamat API salah tetap galat, bukan akun hilang. */
async function statusPengguna(id) {
  try { return await ambil(`/users/${Number(id)}/status`); } catch (e) {
    if (e.pesanPmc === 'Pengguna tidak ditemukan.') return null;
    throw e;
  }
}

// I-13, disimpan 5 menit per pelaku (Papan Tim memuat ulang tiap 60 dtk).
const cache = new Map();
async function kinerjaTim(aktorId) {
  const c = cache.get(aktorId);
  if (c && c.sampai > Date.now()) return c.data;
  const data = await ambil('/sales/team-performance', aktorId);
  cache.set(aktorId, { data, sampai: Date.now() + 5 * 60000 });
  return data;
}

// Occupancy Trip, disimpan 2 menit bersama (isinya sama untuk semua pemakai). PMC tak
// terjangkau → data terakhir tetap dipakai, ditandai `basi`.
const paketCache = {};
async function paket(semua) {
  const k = semua ? 'semua' : 'mendatang';
  const c = paketCache[k];
  if (c && Date.now() - c.at < 2 * 60000) return { ...c, basi: false };
  try {
    paketCache[k] = { data: await ambil(`/trips/occupancy?lingkup=${k}`), at: Date.now() };
    return { ...paketCache[k], basi: false };
  } catch (e) {
    if (!c) throw e;
    console.error('[pmcapi] paket basi:', e.message);
    return { ...c, basi: true };
  }
}

const jamaahTrip = (tripId, aktorId) => ambil(`/trips/${Number(tripId)}/jamaah`, aktorId);

/** Keadaan satu closing; null = sudah tidak ada di PMC. */
async function closing(id) {
  try { return await ambil(`/closings/${Number(id)}`); } catch (e) {
    if (e.pesanPmc === 'Closing tidak ditemukan.') return null;
    throw e;
  }
}
/** { waktu, lanjut, closing[] } — { kode } atau { sejak, setelah } */
const closings = (q) => ambil(`/closings?${new URLSearchParams(q)}`);

// Trip layak jual + harga publish, 5 menit. Tanpa cadangan basi: penawaran tak boleh memakai harga lama.
let jual = null;
async function tripJual() {
  if (!jual || Date.now() - jual.at > 5 * 60000) jual = { data: await ambil('/trips/jual'), at: Date.now() };
  return jual.data;
}
const tripJualSatu = (id) => ambil(`/trips/${Number(id)}/jual`);

const pendaftaran = (aktorId, q = {}) => ambil(`/registrations?${new URLSearchParams(q)}`, aktorId);
const cekJamaah = (phone) => ambil(`/jamaah/lookup?${new URLSearchParams({ phone })}`);
const handover = (aktorId, isi) => ambil('/handover', aktorId, isi);
const prospek = (setelah) => ambil(`/prospek?setelah=${Number(setelah)}`);

module.exports = { closing, closings, tripJual, tripJualSatu, pendaftaran, cekJamaah, handover, prospek, aktif, dariApi, pengguna, statusPengguna, kinerjaTim, paket, jamaahTrip };
