'use strict';

// Masuk lewat PMC (PRD 01 AUTH-17/18): /auth/sso → PMC → /auth/callback.
const Sso = require('../config/sso');
const { beranda } = require('../config/peran');
const CrmUser = require('../models/crmuser.model');
const AksesKhusus = require('../models/akseskhusus.model');
const StatusAkun = require('../models/statusakun.model');
const { sesiDari } = require('./auth.handler.controller');

const nextAman = (n) => (typeof n === 'string' && n.length <= 1024 && n.startsWith('/') && !n.startsWith('//') && !/[:\\]/.test(n) && !n.startsWith('/auth/') ? n : '/');

function gagal(req, res, pesan) {
  req.session.pesanMasuk = pesan;
  return req.session.save(() => res.redirect('/auth/masuk'));
}

exports.mulai = (req, res) => {
  const next = nextAman(req.query.next);
  if (req.session.user) return res.redirect(next);
  if (!Sso.aktif()) return res.redirect('/auth/masuk');
  const { titip, url } = Sso.permintaan(next);
  req.session.sso = titip;
  return req.session.save((e) => (e ? res.status(500).render('error', { title: 'Masuk', message: 'Gagal memulai sesi. Coba lagi.' }) : res.redirect(url)));
};

async function tukar(code, verifier) {
  const s = Sso.setelan();
  const r = await fetch(`${s.issuer}/token`, {
    method: 'POST', redirect: 'error', signal: AbortSignal.timeout(8000),
    headers: { Authorization: `Basic ${Buffer.from(`${s.id}:${encodeURIComponent(s.rahasia)}`).toString('base64')}`, 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ grant_type: 'authorization_code', code, redirect_uri: s.redirect, code_verifier: verifier }),
  });
  const j = await r.json().catch(() => ({}));
  if (!r.ok || !j.id_token) throw new Error(`token PMC ${r.status} ${j.error || ''}`);
  return j.id_token;
}

exports.balik = async (req, res) => {
  const t = req.session.sso;
  delete req.session.sso;
  const { state, code, error, error_description: alasan } = req.query;
  if (!t || typeof state !== 'string' || state !== t.state || Date.now() - t.at > 60 * 60000) return gagal(req, res, 'Permintaan masuk sudah kedaluwarsa. Coba lagi.');
  if (error || typeof code !== 'string') return gagal(req, res, Sso.pesanTolak(alasan));
  try {
    const c = Sso.periksaToken(await tukar(code, t.verifier), t.nonce);
    const u = Sso.penggunaDari(c);
    const peran = await AksesKhusus.peranLogin(u);
    if (!peran) return gagal(req, res, Sso.pesanTolak('bukan_sales'));
    await CrmUser.simpanDariPmc(u, peran);
    StatusAkun.lupakan(u.id);
    return req.session.regenerate((err) => {
      if (err) return res.status(500).send('Gagal membuat sesi');
      req.session.user = sesiDari(u, peran);
      req.session.loginAt = Date.now();
      req.session.pmcSid = c.sid;
      return req.session.save(() => res.redirect(t.next === '/' ? beranda(peran) : t.next));
    });
  } catch (e) {
    console.error('[sso]', e.message);
    return gagal(req, res, 'PMC sedang tidak bisa dihubungi. Coba lagi sebentar.');
  }
};
