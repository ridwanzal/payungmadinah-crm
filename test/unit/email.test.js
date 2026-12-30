'use strict';
const { test } = require('node:test');
const assert = require('node:assert');
const E = require('../../config/email');
const { classifySmtpError } = require('../../services/mail.deliverability');
const { susun: susunSurat } = require('../../config/mailer');
const { susun } = require('../../services/email.notifikasi');

const SMTP = { MAIL_HOST: 'smtp.x.id', MAIL_USER: 'crm@x.id', MAIL_PASS: 'p' };

test('email mati tanpa kredensial, saat dimatikan, atau di dev tanpa daftar alamat', () => {
  assert.equal(E.setelan({ NODE_ENV: 'production' }).siap, false);
  assert.equal(E.setelan({ ...SMTP, NODE_ENV: 'production' }).siap, true);
  assert.equal(E.setelan({ ...SMTP, NODE_ENV: 'production', MAIL_ENABLED: 'false' }).siap, false);
  assert.equal(E.setelan({ ...SMTP, NODE_ENV: 'development' }).siap, false);
  const dev = E.setelan({ ...SMTP, NODE_ENV: 'development', MAIL_ALLOWLIST: ' A@x.id, b@x.id ' });
  assert.equal(dev.siap, true);
  assert.deepEqual(dev.izin, ['a@x.id', 'b@x.id']);
});

test('port 465 memakai SSL, 587 tidak', () => {
  assert.equal(E.setelan(SMTP).secure, true);
  assert.equal(E.setelan({ ...SMTP, MAIL_PORT: '587' }).secure, false);
});

test('penerima: tanpa pelaku, akun nonaktif, akun contoh, alamat kosong, dan alamat ganda', () => {
  const u = (id, email, aktif = 1) => ({ id, email, aktif });
  const hasil = E.saringPenerima([u(1, 'a@x.id'), u(2, 'b@x.id'), u(3, 'c@x.id', 0), u(990001, 'd@x.id'), u(4, null), u(5, 'B@x.id')], 1);
  assert.deepEqual(hasil.map((x) => x.id), [2]);
});

test('akun pengirim diblokir tidak dianggap salah penerima', () => {
  assert.equal(classifySmtpError({ responseCode: 554, response: '554 5.7.1 Disabled by user from hPanel' }).kind, 'sender_blocked');
  assert.equal(classifySmtpError({ responseCode: 550, response: '550 5.1.1 User unknown' }).kind, 'recipient_permanent');
  assert.equal(classifySmtpError({ code: 'ETIMEDOUT', message: 'timeout' }).kind, 'temporary');
});

test('isi dari pengguna di-escape, subjek satu baris, gambar tersemat, versi teks ada', () => {
  const s = susun({ subjek: 'Lead\r\nBcc: x@y.id', judul: 'J', sapa: '<b>Rina</b>', isi: 'Halo', rincian: [['Alasan', '<script>x</script>'], ['Catatan', null]], tombol: ['Buka', '/lead/1'] });
  assert.equal(s.subjek, 'Lead Bcc: x@y.id');
  assert.ok(!s.html.includes('<script>') && !s.html.includes('<b>Rina') && !s.html.includes('Catatan'));
  const m = susunSurat({ ke: 'a@x.id', ...s }, E.setelan(SMTP));
  assert.deepEqual(m.attachments.map((a) => a.cid), ['pm-band', 'pm-sun']);
  assert.match(m.text, /Assalamualaikum/);
  assert.equal(m.envelope.from, 'crm@x.id');
});
