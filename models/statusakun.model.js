'use strict';

// Status akun PMC untuk pemeriksaan ulang sesi, disimpan 60 detik per pengguna.
// Sumbernya API PMC (I-02); bila kuncinya kosong atau API menolak/mati, koneksi read-only login sementara.
const dbpmc = require('../config/dbpmc');
const { JEDA_MS } = require('../config/sesiulang');
const PmcApi = require('./pmcapi.model');
const PmcAkun = require('./pmcakun.model');

// PMC yang lambat tidak boleh menahan halaman CRM.
const BATAS_MS = 3000;
const cache = new Map();

const tersedia = () => PmcApi.aktif() || dbpmc.aktif();

async function sumber(id) {
  if (!PmcApi.aktif()) return PmcAkun.status(id);
  try { return await PmcApi.statusPengguna(id); } catch (e) {
    if (!dbpmc.aktif()) throw e;
    console.error('[sesi] API PMC gagal, memakai koneksi read-only:', e.message);
    return PmcAkun.status(id);
  }
}

async function baca(id) {
  let timer;
  const batas = new Promise((_, tolak) => { timer = setTimeout(() => tolak(new Error('PMC terlalu lama menjawab')), BATAS_MS); });
  try {
    return { ok: true, status: await Promise.race([sumber(id), batas]) };
  } catch (e) {
    console.error(`[sesi] akun ${id} belum terverifikasi:`, e.code || e.message);
    return { ok: false };
  } finally { clearTimeout(timer); }
}

/** {ok:true, status|null} atau {ok:false} bila PMC tak terjangkau. Permintaan bersamaan berbagi satu bacaan. */
function ambil(id) {
  const kini = Date.now();
  const c = cache.get(id);
  if (c && c.sampai > kini) return c.janji;
  for (const [k, v] of cache) if (v.sampai <= kini) cache.delete(k);
  const janji = baca(id);
  cache.set(id, { janji, sampai: kini + JEDA_MS });
  return janji;
}

/** Dipanggil saat login: status lama tidak boleh mengakhiri sesi yang baru dibuat. */
const lupakan = (id) => cache.delete(Number(id));

module.exports = { tersedia, ambil, lupakan };
