'use strict';

// Sinkron tim Sales PMC → crm_user, supaya Papan Tim memuat semua anggota walau belum pernah login.
// Sumbernya API PMC (I-01); bila kuncinya kosong atau API menolak/mati, koneksi read-only login sementara.
const dbpmc = require('../config/dbpmc');
const { peranDari } = require('../config/peran');
const PmcApi = require('./pmcapi.model');
const PmcAkun = require('./pmcakun.model');
const CrmUser = require('./crmuser.model');

async function anggota() {
  if (!PmcApi.aktif()) return PmcAkun.timSales();
  try { return await PmcApi.pengguna(); } catch (e) {
    if (!dbpmc.aktif()) throw e;
    console.error('[timsales] API PMC gagal, memakai koneksi read-only:', e.message);
    return PmcAkun.timSales();
  }
}

exports.sinkron = async () => {
  if (!PmcApi.aktif() && !dbpmc.aktif()) return null;
  const tim = (await anggota()).map((u) => ({ u, peran: peranDari(u) })).filter((x) => x.peran);
  // Hasil kosong = salah konfigurasi, bukan semua orang keluar: jangan nonaktifkan siapa pun.
  if (!tim.length) return { anggota: 0, nonaktif: 0 };
  for (const { u, peran } of tim) await CrmUser.simpanDariPmc(u, peran);
  return { anggota: tim.length, nonaktif: await CrmUser.nonaktifkanSelain(tim.map((x) => x.u.id)) };
};

/** Sinkron saat server mulai lalu tiap 5 menit. Gagal = data terakhir tetap dipakai. */
exports.mulai = () => {
  const jalan = () => exports.sinkron().catch((e) => console.error('[timsales]', e.code || e.message));
  jalan();
  setInterval(jalan, 5 * 60000).unref();
};
