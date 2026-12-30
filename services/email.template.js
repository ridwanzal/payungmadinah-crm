/**
 * Shared branded email template (Payung Madinah).
 *
 * Satu "chrome" konsisten untuk SEMUA email keluar (reset password, tugas, chat,
 * pengingat, laporan, backup, …) mengikuti mockup desain
 * `public/images/email_template.jpeg` + contoh isinya `public/images/email_value.jpeg`:
 *
 *   ┌───────────────────────────┐
 *   │        ☀ (ikon)           │  kartu putih, semua teks rata tengah
 *   │   Judul tebal             │
 *   │   paragraf abu-abu        │
 *   │   ┌ callout krem ┐        │
 *   │   [ tombol emas ]         │
 *   ├───────────────────────────┤
 *   │  ornamen gelombang +      │  gambar (cid:pm-band) — bubble Ka'bah, kubah,
 *   │  bubble + logo putih      │  dan logo Payung Madinah putih
 *   ├───────────────────────────┤
 *   │  teks footer putih        │  latar cokelat #9f7f56 menyambung gambar
 *   └───────────────────────────┘
 *
 * Lebar kartu 440px (mengikuti proporsi mockup yang memang berorientasi potret) —
 * ornamennya ikut lebar kartu, jadi memperlebar kartu = memperbesar ornamen.
 *
 * Catatan kompatibilitas klien email:
 *  - Layout berbasis <table> + CSS inline (Gmail/Outlook mengabaikan <style> & flex).
 *  - Gambar (ornamen & ikon) disematkan INLINE via Content-ID, bukan URL remote —
 *    lihat services/email.assets.js. Sumbernya dibuat oleh scripts/build-email-art.js.
 *  - Tak ada sudut membulat pada kartu: klien email tak menghormati overflow:hidden,
 *    sehingga sudut gambar full-bleed akan menyembul keluar dari kartu.
 *  - Web font Google Sans dimuat via <link>; klien yang tak mendukung jatuh ke system font.
 */

// Warna brand — selaras tokens tailwind/input.css + warna yang diukur dari mockup.
const BRAND = {
  gold: '#c89324',       // emas brand (tombol & aksen)
  goldDark: '#a87a1d',   // emas gelap (gradient/hover)
  gold700: '#796245',    // aksen teks emas (dipakai di login)
  gold50: '#f7f4f0',     // latar halaman
  gold100: '#eee7de',
  sand: '#9f7f56',       // cokelat dasar ornamen — warna latar footer
  ink900: '#0f172a',     // heading
  ink700: '#334155',     // body
  ink600: '#475569',     // body (mockup)
  ink500: '#64748b',     // muted
  ink400: '#94a3b8',     // footer
  ink100: '#f1f5f9',     // border halus
};

// Lebar kartu email. Ornamen footer (email-band.jpg) dirender 2x lebar ini —
// kalau angka ini berubah, jalankan ulang `node scripts/build-email-art.js`.
const CARD_W = 440;

const FONT =
  "'Google Sans', -apple-system, BlinkMacSystemFont, 'Segoe UI', Roboto, Helvetica, Arial, sans-serif";

// Escape teks dinamis (mis. nama) supaya aman & rapi di dalam HTML email.
function esc(str) {
  return String(str == null ? '' : str)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

/**
 * Tombol CTA "bulletproof" (tetap rapi di Outlook).
 * @param {string} label
 * @param {string} url
 * @param {string} [color] - warna latar tombol (default emas brand)
 */
function button(label, url, color = BRAND.gold) {
  return `
  <table role="presentation" cellpadding="0" cellspacing="0" border="0" align="center" style="margin:28px auto 8px auto;">
    <tr>
      <td align="center" bgcolor="${color}" style="border-radius:10px;">
        <a href="${url}" target="_blank"
           style="display:inline-block;padding:16px 42px;font-family:${FONT};font-size:17px;font-weight:700;line-height:1;color:#ffffff;text-decoration:none;border-radius:10px;">
          ${esc(label)}
        </a>
      </td>
    </tr>
  </table>`;
}

/**
 * Kotak callout bergaya alert aplikasi (isinya rata kiri, seperti mockup).
 * @param {'warn'|'info'|'success'|'danger'} type
 * @param {string} html - isi HTML (boleh <strong>, <br>, dsb.)
 */
function callout(type, html) {
  const styles = {
    warn:    { bg: '#fff8ed', border: '#f0c674', text: '#8a6d1f' },
    info:    { bg: BRAND.gold50, border: BRAND.gold100, text: BRAND.ink700 },
    success: { bg: '#ecfdf5', border: '#a7f3d0', text: '#047857' },
    danger:  { bg: '#fff1f2', border: '#fecdd3', text: '#be123c' },
  };
  const s = styles[type] || styles.info;
  return `
  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="margin:20px 0;">
    <tr>
      <td style="background-color:${s.bg};border:1px solid ${s.border};border-radius:8px;padding:14px 16px;font-family:${FONT};font-size:13.5px;line-height:1.7;color:${s.text};text-align:left;">
        ${html}
      </td>
    </tr>
  </table>`;
}

/**
 * Bungkus konten email dengan chrome brand (ikon matahari, kartu, ornamen, footer).
 * Gambar disematkan INLINE via Content-ID (cid) — bukan URL remote — supaya selalu
 * tampil tanpa bergantung pada baseUrl. Lampirannya ditambahkan otomatis oleh
 * config/mailer.js saat pengiriman (lihat services/email.assets.js). `baseUrl` kini
 * hanya dipakai untuk tautan di dalam isi email.
 *
 * @param {Object} opts
 * @param {string} opts.baseUrl   - base URL utk tautan dalam isi email
 * @param {string} opts.bodyHtml  - isi utama (heading, paragraf, button(), callout())
 * @param {string} [opts.preheader] - teks pratinjau tersembunyi di inbox
 * @param {string} [opts.title]     - <title> dokumen
 * @returns {string} HTML lengkap
 */
function wrap({ bodyHtml = '', preheader = '', title = 'Payung Madinah' } = {}) {
  const year = new Date().getFullYear();

  return `<!DOCTYPE html>
<html lang="id">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1.0">
  <meta http-equiv="X-UA-Compatible" content="IE=edge">
  <title>${esc(title)}</title>
  <link href="https://fonts.googleapis.com/css2?family=Google+Sans:wght@400;500;600;700&display=swap" rel="stylesheet">
</head>
<body style="margin:0;padding:0;background-color:${BRAND.gold50};">
  <!-- preheader: pratinjau inbox, disembunyikan dari badan email -->
  <div style="display:none;max-height:0;overflow:hidden;opacity:0;color:transparent;height:0;width:0;">${esc(preheader)}</div>

  <table role="presentation" width="100%" cellpadding="0" cellspacing="0" border="0" style="background-color:${BRAND.gold50};">
    <tr>
      <td align="center" style="padding:24px 12px;">

        <table role="presentation" width="${CARD_W}" cellpadding="0" cellspacing="0" border="0" style="width:100%;max-width:${CARD_W}px;background-color:#ffffff;">

          <!-- ikon matahari (disematkan inline via cid:pm-sun) -->
          <tr>
            <td align="center" style="padding:40px 30px 0 30px;background-color:#ffffff;">
              <img src="cid:pm-sun" alt="" width="58" height="58" style="width:58px;height:58px;display:block;border:0;">
            </td>
          </tr>

          <!-- konten -->
          <tr>
            <td style="padding:18px 30px 4px 30px;background-color:#ffffff;font-family:${FONT};font-size:14px;line-height:1.7;color:${BRAND.ink600};text-align:center;">
              ${bodyHtml}
            </td>
          </tr>

          <!-- ornamen: gelombang + bubble Ka'bah + logo (cid:pm-band) -->
          <tr>
            <td style="font-size:0;line-height:0;background-color:#ffffff;">
              <img src="cid:pm-band" alt="Payung Madinah" width="${CARD_W}"
                   style="width:100%;max-width:${CARD_W}px;height:auto;display:block;border:0;">
            </td>
          </tr>

          <!-- footer: menyambung warna dasar ornamen -->
          <tr>
            <td bgcolor="${BRAND.sand}" style="background-color:${BRAND.sand};padding:0 28px 34px 28px;">
              <p style="margin:0;font-family:${FONT};font-size:11.5px;font-weight:600;line-height:1.7;color:#ffffff;text-align:center;">
                Email ini dikirim otomatis, mohon jangan membalas.<br>
                &copy; ${year} Payung Madinah. Seluruh hak cipta dilindungi.
              </p>
            </td>
          </tr>
        </table>

      </td>
    </tr>
  </table>
</body>
</html>`;
}

/**
 * Judul email. Argumen kedua (emoji) sengaja DIABAIKAN sejak desain baru: ikon
 * matahari di kepala kartu sudah jadi penanda visualnya (lihat mockup). Parameternya
 * dipertahankan supaya ±20 pemanggil lama tak perlu diubah.
 */
function heading(text, _emoji = '') {
  return `<h1 style="margin:0 0 14px 0;font-family:${FONT};font-size:19px;font-weight:700;line-height:1.35;color:${BRAND.ink900};text-align:center;">${esc(text)}</h1>`;
}

function paragraph(html) {
  return `<p style="margin:0 0 12px 0;text-align:center;">${html}</p>`;
}

// Kotak menampilkan link mentah (fallback bila tombol tak bisa diklik).
function linkBox(url) {
  return `<p style="margin:0;word-break:break-all;background-color:${BRAND.gold50};border:1px solid ${BRAND.gold100};border-radius:8px;padding:12px 14px;font-family:${FONT};font-size:12.5px;color:${BRAND.ink500};text-align:left;">${url}</p>`;
}

module.exports = { wrap, button, callout, heading, paragraph, linkBox, esc, BRAND, FONT, CARD_W };
