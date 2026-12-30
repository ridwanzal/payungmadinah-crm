# PRD 06: After-sales & customer lifecycle

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 1 (PMC status card), 2 (tasks and milestones), 3 (WABA reminders)
**Product owner:** CSO (with CX) · **Technical owner:** IT

> **Rule:** after closing, PMC owns the facts (payments, documents, departure). The CRM owns
> the **relationship**: it turns PMC events into the admin's next steps and into the next sale.

---

## 1. Summary

In a travel business the sale is not over at the DP. The admin chases pelunasan and documents,
invites the jamaah to manasik, answers "kapan berangkat?", and after the trip asks for a review,
a referral and the next umroh, possibly the parents' or a hajj registration. Today those steps are
spread over PMC screens (Track Tagihan, Sales Audit, Kelengkapan Dokumen, manasik) and WhatsApp.
The CRM shows one relationship view per customer and creates the right task at the right time,
**without recording payments or documents itself**.

## 2. PMC status card on the lead (phase 1)

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| AFT-01 | After handover, the lead shows **Status PMC** per registration (from I-10, refreshed on view and on webhooks): closing kode and approval (Menunggu ACC / ACC / Ditolak); **tagihan position** (Belum bayar · Cicilan DP n · Verifikasi Finance · Lunas · Tanpa tagihan, the PMC Track Tagihan vocabulary); total, paid, **sisa**, jatuh tempo; **document gaps** (KTP, paspor, tanggal lahir, HP, alamat, berkas KTP, berkas paspor, bukti TF, the PMC Sales Audit items); departure date and countdown "H-42" | P0 | 1 |
| AFT-02 | A **"Buka di PMC"** deep link per registration (jamaah detail page). The CRM never edits PMC data | P0 | 1 |
| AFT-03 | **"Jamaah Saya"** view: all my registrations (from PMC, by `marketing_id`) grouped by departure month, with filters "belum lunas", "dokumen kurang", "berangkat ≤ 30 hari". It covers jamaah whose closing came from before the CRM, too. Leaders (SPV and up) see it as **"Jamaah Tim"**: summary per branch and per sales, branch/sales filters, paginated | P1 | 1 |

## 3. Event-driven tasks (phase 2)

All rules are CSO-configurable (`crm_aturan_tugas`). Each creates **one** task per registration and
milestone (idempotent) and closes automatically when PMC reports the condition resolved.

| ID | Trigger (PMC event or schedule) | Task for the owner | Auto-close when |
|---|---|---|---|
| AFT-10 | `closing.approved` | "Ucapkan selamat & jelaskan langkah berikut" (welcome template) | Activity logged |
| AFT-11 | `closing.approved` + 1 day | **"Ajak pasang Portal Jamaah"** (the CTO plan's priority #3: ≥ 50 % of departing jamaah install it) with the share template; no credentials in the CRM | Admin marks done; phase 3: PMC reports installation |
| AFT-12 | `payment.confirmed` | "Terima kasih, DP/cicilan diterima" (thank-you template) | Activity logged |
| AFT-13 | Pelunasan deadline − 14 / − 7 / − 3 days (deadline from PMC `jatuh_tempo`, otherwise departure − 45 days, see S1) and `sisa > 0` | "Ingatkan pelunasan Rp {sisa}" (the Track Tagihan `pesanFollowup` text) | `piutang.lunas` |
| AFT-14 | Document gaps on registration with departure ≤ 60 days, re-checked daily | "Lengkapi dokumen: paspor, KTP…" | Gap list empty |
| AFT-15 | Passport expiring < 6 months before return date (if PMC exposes the expiry; otherwise not shown) | "Paspor perlu diperpanjang" | Updated in PMC |
| AFT-16 | Manasik scheduled for the trip (PMC manasik) | "Undang manasik {tanggal, tempat}" | Activity logged |
| AFT-17 | Departure − 7 days and − 1 day | "Pesan persiapan keberangkatan" (checklist template) | Activity logged |
| AFT-18 | `registration.cancelled` | "Catat alasan pembatalan" (reason list shared with lost reasons) | Reason saved |
| AFT-19 | `trip.returned` + 3 days | "Minta ulasan & testimoni" (link to PMC review / Portal Jamaah review) | Activity logged |
| AFT-20 | `trip.returned` + 30 days | "Tawarkan referral & umroh berikutnya" | Activity logged |

## 4. Alumni, referral & repeat

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| AFT-30 | After `trip.returned`, the kontak is tagged **alumni {batch}** (PMC `customer_status`, `alumni_batch`) | P0 | 2 |
| AFT-31 | **Repeat lead:** from AFT-20, or anytime, "Buat lead baru" on an alumni kontak creates a lead of type `repeat` with sumber organik / kanal `crm` (or `referral`), owned by the original admin if still active | P0 | 2 |
| AFT-32 | **Referral link** per alumni: `payungmadinah.id/r/<kode>` (via the website inbound API) or a WA template with the admin's number and the code. Referred leads carry `referrer_jamaah_id` and go to the referrer's original admin (assignment rule 1). Rewards stay in PMC (CX referral) | P1 | 2 |
| AFT-33 | **Alumni segments** for nurture: "Alumni 2025–2026 belum repeat", "Alumni dengan orang tua belum berangkat" (from the family relationship data PMC exposes) | P2 | 3 |
| AFT-34 | **Hajj interest:** a lead program `haji khusus` / `haji furoda` is tracked like any lead, with its own stages hidden behind a "program" filter. A separate pipeline is out of scope until the CSO defines the hajj sales flow | P2 | 3 |

## 5. Customer 360 (kontak page)

One page per kontak: identity and consent · all leads (open, won, lost) · registrations and trips
from PMC (with alumni batch) · payment summary per registration (position only, no transaction
lines) · referrals made · the combined timeline. Scope rules apply: the page is visible to whoever
can see at least one of the kontak's leads.

## 6. Out of scope

- Recording payments, issuing kwitansi, approving bukti transfer (PMC Finance, Portal Jamaah).
- Editing biodata or uploading documents (PMC / Portal Jamaah).
- Field operations during the trip (Portal TL). The CRM only shows "Sedang di Tanah Suci".
- Complaint handling workflow (PMC CX). The CRM shows complaint counts if PMC exposes them later.

## 7. Testing

- **Unit:** milestone date calculations (H-x, working-day shift not applied to customer milestones); the idempotency of event tasks; auto-close conditions.
- **E2E:** `payment.confirmed` closes the "DP" task; `piutang.lunas` closes the pelunasan reminders; `trip.returned` + 3 days creates the review task once.

## 8. Open questions

| # | Question | Default |
|---|---|---|
| S1 | Pelunasan deadline source when `jatuh_tempo` is empty | Departure − 45 days |
| S2 | Who owns after-sales when the original admin leaves: the new owner after pindah sales, or CX? | Follows `jamaah_trip.marketing_id` |
| S3 | Should CX staff get access to the after-sales views? | Yes via the ACL grant `crm:view` (viewer, read-only) |
