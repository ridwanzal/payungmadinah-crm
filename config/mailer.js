'use strict';

// Pengirim SMTP (pola config/mailer.js PMC). Jangan dipanggil langsung: lewat services/mail.queue.js.
const fs = require('fs');
const path = require('path');
const nodemailer = require('nodemailer');
const { setelan } = require('./email');
const { htmlToText } = require('../services/mail.deliverability');

// Gambar templat disematkan (cid): klien email memblokir gambar jarak jauh.
const GAMBAR = {
  'pm-band': { file: 'email-band.jpg', contentType: 'image/jpeg' },
  'pm-sun': { file: 'email-sun.png', contentType: 'image/png' },
};
const lampiran = (html) => Object.entries(GAMBAR)
  .filter(([cid]) => html.includes(`cid:${cid}"`))
  .map(([cid, g]) => ({ cid, filename: g.file, contentType: g.contentType, contentDisposition: 'inline', content: fs.readFileSync(path.join(__dirname, '..', 'public', 'images', g.file)) }));

function susun({ ke, subjek, html }, s = setelan()) {
  return {
    from: { name: s.dariNama, address: s.dari },
    to: ke,
    subject: subjek,
    html,
    text: htmlToText(html.replace(/<head>[\s\S]*?<\/head>/i, '')),
    replyTo: s.balas,
    // Return-Path selaras dengan From: SPF/DMARC lulus, bounce kembali ke kotak kita.
    envelope: { from: s.dari, to: ke },
    headers: { 'Auto-Submitted': 'auto-generated', 'X-Auto-Response-Suppress': 'All' },
    attachments: lampiran(html),
  };
}

let transporter = null;
/** Melempar galat nodemailer mentah: antrean membedakan penolakan pengirim dari penolakan penerima. */
exports.kirim = (email) => {
  const s = setelan();
  if (!transporter) {
    transporter = nodemailer.createTransport({
      host: s.host, port: s.port, secure: s.secure, auth: { user: s.user, pass: s.pass },
      pool: true, maxConnections: 1, maxMessages: 50, rateDelta: 60000, rateLimit: s.perMenit,
      connectionTimeout: 20000, greetingTimeout: 20000, socketTimeout: 60000,
    });
  }
  return transporter.sendMail(susun(email, s));
};
exports.susun = susun;
