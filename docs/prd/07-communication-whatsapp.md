# PRD 07: Communication & WhatsApp

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 1 (click-to-chat, templates, Salin Ringkasan), 2 (chat import), 3 (Halo AI, WABA via PMC, broadcast)
**Product owner:** CSO (templates: CSO + CMO) · **Technical owner:** IT

> **Rule:** the CRM helps the admin **say the right thing and record it**. It does not become a
> second WhatsApp sender. Official sending goes through PMC's single gateway, and only once that
> gateway is healthy (D-06).

---

## 1. Reality today

| Channel | Where conversations live | Notes |
|---|---|---|
| Halo AI (Jakarta, Bandung numbers) | Halo AI inbox | PMC pulls rooms, messages and UTM every 15 min (read-only; limit 60 req/min); campaign names are empty because the Meta account isn't linked in Halo AI |
| Mekari Qontak (WABA) | Qontak inbox | PMC uses it for **outbound** only; no inbound sync |
| Personal / branch WhatsApp | Admins' phones | No record at all |
| Instagram / TikTok DMs | Apps | No record |
| PMC outbound WA (`wa_outbox`) | — | **`WHATSAPP_ENABLED=false`; 356 of 474 messages failed (75 %)** in the integration analysis |

## 1a. Manual mode (no WhatsApp API)

**Decision D-08 (21 Dec 2026):** the CRM launches and runs **without any WhatsApp API integration**
(no WABA, no Halo AI sync). Phases 1–2 do not depend on one. Phase 3 (§4–§5) starts only after
an explicit decision to integrate.

How leads and closings are recorded in manual mode:

| Step | What the admin does | Where |
|---|---|---|
| 1. Chat comes in | Reply in WhatsApp / WA Business / Halo AI inbox as today | WhatsApp |
| 2. Record the lead | **Tambah Cepat** (number + source + month, ≤ 15 s) or **Tempel Chat** (copy the chat, paste, confirm the chips) | CRM |
| 3. Follow up | Tap **WA** on the lead → template opens in WhatsApp → send → back in the CRM, quick log (≤ 3 taps) + next step | CRM ↔ WhatsApp |
| 4. Offer | Build a quotation, send its link with the "Kirim penawaran" template | CRM → WhatsApp |
| 5. Book | **Daftarkan ke PMC** → finish Tambah Closing in PMC (as today) | CRM → PMC |
| 6. Closing status | Updates automatically from PMC (Menunggu ACC → ACC). This is the PMC ↔ CRM integration, **not** a WhatsApp integration | Automatic |
| 7. Payment, documents | Reminder tasks appear in Hari Ini; the admin sends them by WA button | CRM → WhatsApp |

What manual mode costs, and how the PRD compensates:

| Limitation | Effect | Compensation |
|---|---|---|
| Leads exist only if the admin records them | Capture rate depends on discipline | Capture in ≤ 15 s; SPV compliance list; capture rate is reviewed weekly against `chat_masuk` (G1) |
| Message times are typed or pasted, not measured | First-response time (G5) is **self-reported** | Tempel Chat and chat import (COMM-20) take timestamps from the WhatsApp text; report labels it "dicatat admin" |
| Campaign/ad not captured automatically | Weaker attribution (G7) | Campaign code in the pre-filled ad/website message, parsed by Tempel Chat (COMM-09); source chips kept by Marketing (COMM-10) |
| No automatic reminders to customers | Every reminder needs a tap | Tasks are pre-written with the template and the right numbers; one tap to open WhatsApp |

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| COMM-09 | **Campaign code parsing:** Click-to-WhatsApp ads, landing pages and website buttons pre-fill a short code in the customer's first message (e.g. `[IG-MAR27]`, matching the website's existing source labels). Tempel Chat detects it and sets sumber, kanal and `kampanye` | P1 | 1 |
| COMM-10 | **Campaign list:** Marketing maintains the active campaign codes (code, channel, Meta campaign id if any, period) in the CRM, so admins pick from chips instead of typing | P1 | 1 |

## 2. Phase 1: click-to-chat with templates

| ID | Requirement | Pri |
|---|---|---|
| COMM-01 | The **WA button** on every lead/task row opens a template picker, then `https://wa.me/<phone>?text=<filled template>`. That opens the WhatsApp or WhatsApp Business app on a phone, or WhatsApp Web on desktop. Returning to the CRM shows the quick-log sheet pre-set to "Chat WA" ([04](04-pipeline-followup.md) PIPE-12) | P0 |
| COMM-02 | **Template library** (`crm_template`): name, stage/purpose, body with variables `{sapaan}` (Bapak/Ibu/Kak + name), `{nama_admin}`, `{trip}`, `{tanggal_berangkat}`, `{harga}`, `{sisa_kursi}`, `{link_penawaran}`, `{sisa_tagihan}`, `{jatuh_tempo}`, `{tanggal_manasik}`. Missing variables are highlighted before sending, never sent as raw `{…}` | P0 |
| COMM-03 | Starter set (written with the CSO): Salam pembuka · Tanya kebutuhan · Kirim penawaran · Follow-up 1/2/3 · Trip baru dibuka · Sisa kursi sedikit · Konfirmasi daftar · Terima kasih DP · Pengingat pelunasan · Dokumen kurang · Undangan manasik · Persiapan H-7 · Selamat datang kembali · Minta ulasan · Referral. Islamic greeting first, short, polite, one call to action | P0 |
| COMM-04 | Templates are managed by the CSO (and the CMO for campaign templates), with an active flag and usage counts. Admins can keep **personal** variants that are not shared | P1 |
| COMM-05 | **Opt-out guard:** the WA button on an opted-out kontak asks for confirmation ("Kontak ini minta tidak dihubungi") and logs the override reason | P0 |
| COMM-06 | **Share assets:** the trip flyer image and itinerary PDF can be shared through the phone share sheet (Web Share API) together with the template text | P1 |
| COMM-07 | **Salin Ringkasan:** on Analisa Minat Bulan and the team board, a button copies a WhatsApp-ready summary such as `Rekap minat 21/12: Jan 27 · 14 lead (31 pax) · Feb 27 · 22 lead (48 pax)…`. This replaces the chain messages in the admin WA group | P0 |
| COMM-08 | **Call button** (`tel:`) followed by the quick-log sheet with type "Telepon" | P0 |

## 3. Phase 2: chat import

| ID | Requirement | Pri |
|---|---|---|
| COMM-20 | **Import a WhatsApp chat export** (`.txt`, or `.zip` without media) on a lead: parse messages (both Indonesian and English export formats), store them as `chat_wa` activities (deduplicated by timestamp + sender + hash), and set `kontak_pertama_at` and `respon_pertama_at` from the first customer and first admin messages | P0 |
| COMM-21 | **Bulk import** (SPV+): several exports at once; each file is matched to a lead by phone in the file name or contents, otherwise listed as "belum cocok" for manual matching | P1 |
| COMM-22 | Media is not stored; a placeholder line "[gambar]" keeps the conversation readable | P0 |
| COMM-23 | Retention: message bodies older than 12 months are trimmed to the first 200 characters (configurable); metadata stays for metrics | P1 |

## 4. Phase 3: Halo AI through PMC

| ID | Requirement | Pri |
|---|---|---|
| COMM-30 | The CRM reads Halo AI contacts and conversations **through PMC** (I-17). It never pulls Halo AI directly, so the 60 req/min budget is not doubled | P0 |
| COMM-31 | **Auto-capture:** a new Halo AI conversation with an unknown phone creates a lead (sumber `haloai`, kanal from Halo AI channel/UTM, `ad_id` when present) in the assignment queue; a known phone attaches to the open lead. This depends on the **Halo AI agent → admin mapping** (open item Q4) for ownership | P0 |
| COMM-32 | The lead timeline shows the Halo AI conversation read-only, with a deep link **"Balas di Halo AI"** | P0 |
| COMM-33 | First-response time for Halo AI leads uses the Halo AI message timestamps (measured, not self-reported) | P1 |

## 5. Phase 3: official WhatsApp (Qontak WABA) through PMC

**Dependency:** PMC's WA gateway must be fixed and enabled first (`WHATSAPP_ENABLED=true`,
templates approved by Meta, failure rate < 5 % for 2 weeks). Until then, phase 3 sending stays off.

| ID | Requirement | Pri |
|---|---|---|
| COMM-40 | Business-initiated messages outside the 24-hour window use **Meta-approved templates only**, enqueued via PMC `POST /wa/outbox` (I-18). PMC remains the single sender per number and holds provider config (`/pengaturan/qontak`) | P0 |
| COMM-41 | Allowed automated sends (each one opt-in by the CSO per rule): pelunasan reminders (AFT-13), document reminders (AFT-14), manasik invitations (AFT-16), H-7 preparation (AFT-17). **Sales follow-ups stay human-initiated** | P0 |
| COMM-42 | **Frequency caps:** at most 1 automated message per kontak per 3 days and 4 per 30 days; no sends 21:00–07:00 WIB or during Friday prayer (11:30–13:00 WIB); opt-out honoured on both sides (CRM ↔ PMC sync) | P0 |
| COMM-43 | **Segment broadcast** (Manager/CSO/CMO, with approval by a second leader): a segment (minat bulan, stage, alumni, branch) + a WABA template. Shows the audience size, excluded (opt-out, capped) count and estimated cost before sending. Never from personal numbers | P1 |
| COMM-44 | Delivery and read status from PMC's outbox are shown on the lead timeline | P1 |
| COMM-45 | **Out-of-hours auto-reply** (recommendation A1 in the integration analysis) is configured in Halo AI or Qontak, not built in the CRM. The CRM records such leads with `kontak_pertama_at` set to the customer's message time so the SLA is measured fairly | P1 |

## 6. Internal communication

- In-app bell + Web Push + morning digest ([04 §6](04-pipeline-followup.md#6-reminders--notifications)).
- **Mentions** in a lead note (`@nama`) notify that colleague (helpers, SPV); visible only to people who can see the lead.
- **Staff email per event** (added 30 Dec 2026): lead assigned, transfer request received or decided, closing ditolak. Own queue with an hourly cap; each category can be switched off in Pengaturan → Email.
- No email to customers; no email digests for staff in phase 1 (PMC's mail queue has had a backlog problem).

## 7. Testing

- **Unit:** template variable filling and missing-variable detection; `wa.me` URL encoding (emoji, newlines, Arabic text); WhatsApp export parser for both locale formats; frequency cap calculator.
- **E2E:** WA button → returns → quick log pre-set; an opted-out kontak needs confirmation; Salin Ringkasan text equals the table numbers.

## 8. Open questions

| # | Question | Default |
|---|---|---|
| W1 | Which number appears to customers: the admin's personal WA, a branch WA Business number, or Halo AI numbers? | As today (admin's work number); revisit with Halo AI mapping |
| W2 | Who approves new templates? | CSO; CMO for campaign templates |
| W3 | Budget per month for WABA template messages | CMO/Finance to set before phase 3 |
