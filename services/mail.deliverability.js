/**
 * Penjaga keterkiriman email (anti-spam / anti-blokir).
 *
 * Dipakai worker antrian (services/mail.queue.js) SEBELUM menembak SMTP dan SESUDAH
 * SMTP menjawab. Tiga tugas:
 *
 *  1. checkRecipient() — tolak alamat yang PASTI bounce sebelum menyentuh SMTP:
 *     format ngawur, atau domain tanpa MX/A (mis. "gmail.ccom" salah ketik).
 *     Hard bounce beruntun = cara tercepat membuat akun SMTP ditandai spam lalu
 *     dimatikan penyedia. Ini yang terjadi pada 11 Juli 2026.
 *
 *  2. classifySmtpError() — bedakan TIGA jenis kegagalan, karena penanganannya beda:
 *     - sender_blocked      : AKUN KITA yang ditolak/diblokir (mis. "554 5.7.1 Disabled
 *                             by user from hPanel", kuota habis, rate limit). Retry =
 *                             menambah tumpukan penolakan → memperburuk reputasi.
 *                             Worker membuka circuit breaker: berhenti mengirim.
 *     - recipient_permanent : mailbox tujuan tidak ada (5.1.x). Alamatnya diblokir
 *                             permanen (mail_suppression) — tak pernah dicoba lagi.
 *     - temporary           : gangguan sesaat (4xx, jaringan) → retry dengan backoff.
 *     Salah golong di sini fatal: menandai "Disabled by user" sebagai masalah PENERIMA
 *     akan memblokir seluruh staf satu per satu padahal yang bermasalah akun pengirim.
 *
 *  3. htmlToText() — fallback teks untuk email yang cuma punya HTML. Email HTML-only
 *     dinilai lebih spammy oleh filter; multipart (text + html) lebih aman.
 */

const dns = require('dns').promises;

// Format alamat: cukup ketat untuk menangkal data sampah, tanpa mengejar RFC 5322
// sepenuhnya (regex RFC penuh justru rawan salah tolak alamat sah).
const EMAIL_RE = /^[^\s@,;:<>"'()[\]\\]+@[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?(?:\.[A-Za-z0-9](?:[A-Za-z0-9-]*[A-Za-z0-9])?)*\.[A-Za-z]{2,}$/;

const normalizeEmail = (e) => String(e || '').trim().toLowerCase();
const domainOf = (e) => normalizeEmail(e).split('@')[1] || '';
const isValidFormat = (e) => EMAIL_RE.test(normalizeEmail(e));

// --- Cache hasil lookup DNS ------------------------------------------------
// Domain penerima berulang (gmail.com, payungmadinah.id) → cache agar tidak
// menghajar resolver tiap email. Dibatasi jumlahnya supaya tak jadi kebocoran memori.
const MX_CACHE = new Map(); // domain -> { ok, detail, exp }
const MX_CACHE_MAX = 500;
const TTL_OK_MS = 24 * 60 * 60 * 1000; // domain sehat: cache 24 jam
const TTL_BAD_MS = 60 * 60 * 1000;     // domain mati: cache 1 jam (beri ruang perbaikan DNS)

function cacheGet(domain) {
    const hit = MX_CACHE.get(domain);
    if (!hit) return null;
    if (Date.now() > hit.exp) { MX_CACHE.delete(domain); return null; }
    return hit;
}

function cacheSet(domain, ok, detail) {
    if (MX_CACHE.size >= MX_CACHE_MAX) {
        // buang entri terlama (Map menjaga urutan sisip)
        const oldest = MX_CACHE.keys().next().value;
        if (oldest !== undefined) MX_CACHE.delete(oldest);
    }
    MX_CACHE.set(domain, { ok, detail, exp: Date.now() + (ok ? TTL_OK_MS : TTL_BAD_MS) });
}

// Error DNS yang berarti "domain memang tidak ada" (vs. resolver lagi ngambek).
const DNS_NXDOMAIN = new Set(['ENOTFOUND', 'ENODATA', 'NXDOMAIN']);

/**
 * Apakah domain bisa menerima email? Punya MX, atau (sesuai RFC 5321) punya A/AAAA
 * sebagai MX implisit.
 *
 * FAIL-OPEN: kalau resolver DNS sendiri yang bermasalah (timeout/SERVFAIL), kembalikan
 * ok=true. Lebih baik email lolos ke SMTP daripada seluruh antrian diblokir gara-gara
 * DNS lokal ngadat sebentar.
 * @returns {Promise<{ok: boolean, detail: string}>}
 */
async function domainHasMx(domain) {
    if (!domain) return { ok: false, detail: 'domain kosong' };
    const cached = cacheGet(domain);
    if (cached) return { ok: cached.ok, detail: cached.detail };

    let result;
    try {
        const mx = await dns.resolveMx(domain);
        result = mx && mx.length
            ? { ok: true, detail: 'MX ' + mx[0].exchange }
            : { ok: false, detail: 'domain tidak punya MX' };
    } catch (err) {
        if (DNS_NXDOMAIN.has(err.code)) {
            // Tidak ada MX → coba A/AAAA (MX implisit) sebelum memvonis mati.
            try {
                await dns.lookup(domain);
                result = { ok: true, detail: 'tanpa MX, pakai A/AAAA (MX implisit)' };
            } catch (err2) {
                if (!DNS_NXDOMAIN.has(err2.code)) return { ok: true, detail: 'DNS bermasalah (' + err2.code + ') — dilewatkan' };
                result = { ok: false, detail: 'domain tidak ada (' + err2.code + ')' };
            }
        } else {
            // Resolver bermasalah, bukan domainnya → jangan cache, jangan blokir.
            return { ok: true, detail: 'DNS bermasalah (' + err.code + ') — dilewatkan' };
        }
    }

    cacheSet(domain, result.ok, result.detail);
    return result;
}

/**
 * Kelayakan satu alamat penerima (format + domain). TIDAK memeriksa daftar blokir —
 * itu urusan model (mail_suppression), karena butuh DB.
 * @returns {Promise<{ok: boolean, reason: string|null, detail: string}>}
 */
async function checkRecipient(email) {
    const addr = normalizeEmail(email);
    if (!addr) return { ok: false, reason: 'invalid_format', detail: 'alamat kosong' };
    if (!isValidFormat(addr)) return { ok: false, reason: 'invalid_format', detail: 'format alamat tidak sah' };

    const dom = await domainHasMx(domainOf(addr));
    if (!dom.ok) return { ok: false, reason: 'invalid_domain', detail: dom.detail };
    return { ok: true, reason: null, detail: dom.detail };
}

// --- Klasifikasi error SMTP ------------------------------------------------
// URUTAN PENTING: pola pengirim diperiksa DULU. "554 5.7.1 Disabled by user from
// hPanel" mengandung kode 5xx — kalau langsung digolongkan permanen-penerima, kita
// akan memblokir alamat staf yang sebenarnya baik-baik saja.
const SENDER_BLOCK_RE = new RegExp([
    'disabled by user',              // Hostinger hPanel: pengiriman akun dimatikan
    'account (is )?(disabled|suspended|blocked)',
    'sender (address )?(rejected|denied|blocked)',
    'not allowed to send',
    'authentication (failed|required)',
    'quota exceeded',
    'sending limit',
    'rate limit',
    'too many (messages|emails|connections)',
    'spam(my)? (content|detected)?',
    'blacklist',
    'blocked using',
].join('|'), 'i');

const RECIPIENT_PERMANENT_RE = new RegExp([
    'user unknown',
    'no such user',
    'does not exist',
    "doesn't exist",
    'recipient (address )?rejected',
    'mailbox (unavailable|not found)',
    'invalid (recipient|address|mailbox)',
    'address (rejected|not found)',
    'unrouteable address',
].join('|'), 'i');

/**
 * Golongkan kegagalan SMTP → menentukan tindakan worker.
 * @param {Error|Object} err - error nodemailer (punya responseCode/response/code/message)
 * @returns {{kind: 'sender_blocked'|'recipient_permanent'|'temporary', detail: string}}
 */
function classifySmtpError(err) {
    // Cocokkan pola ke response + message sekaligus (jawaban server bisa nangkring di
    // salah satunya), tapi TAMPILKAN response saja — nodemailer mengulang teks server
    // di message, jadi menggabung keduanya menghasilkan keterangan kembar.
    const haystack = [err && err.response, err && err.message].filter(Boolean).join(' ');
    const detail = String((err && err.response) || (err && err.message) || '').slice(0, 300);
    const code = Number(err && err.responseCode) || 0;

    if (SENDER_BLOCK_RE.test(haystack)) return { kind: 'sender_blocked', detail };
    // 5.7.x = kebijakan/otorisasi → hampir selalu soal pengirim, bukan mailbox tujuan.
    if (/\b5\.7\.\d+\b/.test(haystack)) return { kind: 'sender_blocked', detail };
    if (RECIPIENT_PERMANENT_RE.test(haystack) || /\b5\.1\.\d+\b/.test(haystack)) {
        return { kind: 'recipient_permanent', detail };
    }
    // Sisa 5xx: permanen menurut SMTP, tapi sebabnya tak jelas. Perlakukan sebagai
    // masalah penerima (jangan retry) — kecuali sudah tertangkap pola pengirim di atas.
    if (code >= 500 && code < 600) return { kind: 'recipient_permanent', detail };

    return { kind: 'temporary', detail: detail || String((err && err.code) || 'error tidak diketahui') };
}

/**
 * Turunkan versi teks dari body HTML (fallback multipart). Sederhana saja —
 * cukup agar email tidak HTML-only (nilai spam lebih buruk) dan tetap terbaca
 * di klien teks.
 */
function htmlToText(html) {
    if (!html) return '';
    return String(html)
        .replace(/<style[\s\S]*?<\/style>/gi, '')
        .replace(/<script[\s\S]*?<\/script>/gi, '')
        .replace(/<br\s*\/?>/gi, '\n')
        .replace(/<\/(p|div|tr|h[1-6]|li)>/gi, '\n')
        .replace(/<li[^>]*>/gi, '- ')
        .replace(/<a[^>]+href="([^"]+)"[^>]*>([\s\S]*?)<\/a>/gi, '$2 ($1)')
        .replace(/<[^>]+>/g, '')
        .replace(/&nbsp;/gi, ' ')
        .replace(/&amp;/gi, '&')
        .replace(/&lt;/gi, '<')
        .replace(/&gt;/gi, '>')
        .replace(/&quot;/gi, '"')
        .replace(/&#39;/gi, "'")
        .replace(/[ \t]+\n/g, '\n')
        .replace(/\n{3,}/g, '\n\n')
        .trim();
}

module.exports = {
    normalizeEmail,
    domainOf,
    isValidFormat,
    domainHasMx,
    checkRecipient,
    classifySmtpError,
    htmlToText,
};
