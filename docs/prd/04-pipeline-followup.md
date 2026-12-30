# PRD 04: Pipeline & follow-up

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 1 (stages, Hari Ini, tasks, reminders), 2 (cadence, scoring, SLA, nurture)
**Product owner:** CSO · **Technical owner:** IT

> **Rule:** every open lead has **one next step with a due date**. Saving an activity without
> choosing the next step (or closing the lead) is not possible.

---

## 1. Summary

Travel sales are slow and seasonal. A family asks in December about Ramadhan, discusses it for
weeks, waits for a bonus or a THR, and pays the DP in February. The pipeline makes that waiting
explicit: each lead sits in a stage, has a temperature, and has a next action that surfaces on the
owner's **Hari Ini** screen at the right moment. Nothing depends on the admin's memory or on
scrolling WhatsApp.

## 2. Stages

Stages are a CSO-editable registry (`crm_stage`) with a fixed **sifat** (nature), the same pattern
as PMC `sales_prospek_status`. Code reads the sifat, never the stage code. Invariants: at least
one active stage for each of `buka`, `menang` and `gagal`.

| # | Stage (UI label) | Sifat | Meaning | Required to enter | Default next step |
|---|---|---|---|---|---|
| 1 | **Baru** | buka | Recorded, not yet answered | phone or handle, sumber/kanal | "Balas chat" within the SLA |
| 2 | **Dihubungi** | buka | First reply sent | — | Follow up +1 day |
| 3 | **Konsultasi** | buka | Needs discussed: month, pax, budget, program | ≥ 1 minat bulan or "belum tahu" + pax | Send a matching trip +1 day |
| 4 | **Penawaran** | buka | A concrete trip, tier, room and price was sent | ≥ 1 quotation or a trip marked "ditawarkan" | Follow up +2 days |
| 5 | **Pertimbangan** | buka | Deciding (family, funds, leave from work) | — | Follow up +3 days, then +7 |
| 6 | **Siap Daftar** | buka | Committed; preparing DP and data | trip chosen, pax members named | Handover today |
| 7 | **Terdaftar** | menang | Handed over to PMC. Sub-status from PMC: *Menunggu ACC → ACC* (or *Ditolak*, which returns the lead to Siap Daftar with a flag) | handover done ([05](05-packages-quotation-handover.md)) | After-sales tasks ([06](06-aftersales-lifecycle.md)) |
| 8 | **Ditunda** | tunda | Interested but later (e.g. "tahun depan", waiting for a new trip) | `ditunda_sampai` date + reason | Reactivation task at that date minus 30 days |
| 9 | **Gagal** | gagal | Will not buy now | lost reason ([03 §7](03-leads-contacts.md#7-lead-fields-data-dictionary)) | none; may be re-opened |

- "Won" for every report means **closing ACC in PMC** (D-03). Terdaftar · Menunggu ACC is not counted as won in conversion metrics.
- Moving backwards is allowed (e.g. Penawaran → Konsultasi) and is logged.

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PIPE-01 | Stage registry with label, sifat, order, colour (badge token from the PMC ui-spec), required fields to enter, default next-step rule, active flag. CSO-editable; changes logged | P0 | 1 |
| PIPE-02 | **Board view** (kanban, desktop) and **stage-chip list** (phone). Drag or tap to move; required fields are asked in a small sheet when entering a stage | P0 | 1 |
| PIPE-03 | Every stage change writes a timeline entry (from → to, by, at) for time-in-stage analytics | P0 | 1 |
| PIPE-04 | **Re-open** a Gagal or Ditunda lead: it returns to Konsultasi and requires a new next step; ownership rules apply ([03 §5](03-leads-contacts.md#5-ownership-anti-double-chat)) | P0 | 1 |

## 3. Temperature & score

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PIPE-05 | **Suhu** (dingin / hangat / panas): set manually, the same vocabulary as PMC prospek kategori. A one-tap chip on the lead and in the activity log | P0 | 1 |
| PIPE-06 | **Skor 0–100** computed by code (never by an AI model), explained on the lead ("Panas karena: bulan ≤ 3 bulan lagi, sudah tanya DP, membalas < 1 jam"). Initial rules (weights CSO-tunable): minat month within 3 months **+20**; pax ≥ 2 **+10**; asked about price/DP/seats **+20**; a quotation was opened **+10**; office visit **+15**; replied within 24 h **+10**; budget fits the tier price **+10**; no reply for 7 days **−20**; "Belum tahu" month **−10**. Bands: ≥ 70 panas, 40–69 hangat, < 40 dingin (same bands as Sales Agent PRD §8) | P1 | 2 |
| PIPE-07 | When the score band and the manual suhu disagree, show both; the manual value wins in lists | P1 | 2 |

## 4. Next step, tasks and activities

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PIPE-10 | **Mandatory next step.** After creating a lead, logging an activity or changing stage, the user must pick a next step: chips **Hari ini nanti · Besok · 3 hari · Minggu depan · Pilih tanggal**, plus a type (Chat WA · Telepon · Kirim penawaran · Kunjungan · Lainnya). The only alternatives are moving to Ditunda (with a date) or Gagal (with a reason) | P0 | 1 |
| PIPE-11 | **Tasks** (`crm_task`): lead, owner, type, due date/time (date-only allowed), note, status (terbuka / selesai / dibatalkan / terlewat), source (manual / aturan / pmc). Exactly one *primary* open task per open lead (the "next step"); extra tasks are allowed | P0 | 1 |
| PIPE-12 | **Quick log** in ≤ 3 taps from the Hari Ini list or the lead: type (Chat WA, Telepon, Kunjungan kantor, Kirim penawaran, Kirim brosur/flyer, Video call, Catatan) + outcome chips (**Dibalas · Tidak dibalas · Minta dihubungi lagi · Tertarik · Belum tertarik · Minta penawaran · Mau DP**) + optional note → next step (PIPE-10) | P0 | 1 |
| PIPE-13 | Logging the first outgoing activity on a **Baru** lead sets `respon_pertama_at` and moves it to Dihubungi | P0 | 1 |
| PIPE-14 | System activities are written automatically: stage changes, ownership changes, quotation sent/opened, handover, every PMC webhook event (closing, payment, cancel, departure) | P0 | 1 |

## 5. "Hari Ini" workspace (the home screen)

The first screen after login, built for one-thumb use between chats.

| Section (in order) | Contents | Sort |
|---|---|---|
| **Perlu dibalas** | New leads assigned or created and not yet answered; SLA countdown | Oldest first |
| **Terlambat** | Primary tasks past due | Most overdue first, then suhu |
| **Hari ini** | Tasks due today | Due time, then suhu (panas first) |
| **Kabar PMC** | Events needing action: closing ditolak, DP diterima (say thanks), pelunasan due, documents missing ([06](06-aftersales-lifecycle.md)) | Newest first |
| **Peluang** | Demand-match alerts: a new trip opened for a month your leads want, seats low on a trip your leads were offered ([05 §3](05-packages-quotation-handover.md)) | Newest first |

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PIPE-20 | Each row: name, minat bulan, stage, suhu, last activity snippet, and actions **WA** (opens the template picker), **Log**, **Tunda** (snooze: +2 h / tomorrow / pick a date; counts as rescheduling) | P0 | 1 |
| PIPE-21 | Header counters: "12 tugas · 3 terlambat · 2 lead baru" and the target strip from PMC: "ACC periode ini 23/60 · Peringkat 4" (I-12) | P0 | 1 |
| PIPE-22 | Works at 360 px; loads in < 1.5 s p95 on 4G; pull to refresh | P0 | 1 |

## 6. Reminders & notifications

PMC's notification rules apply: **one summary per person**, no duplicates, `priority` is one of
low/medium/high/critical, and no mass email.

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PIPE-30 | In-app bell plus **Web Push** (CRM PWA, its own VAPID keys) for: new lead assigned, a task due in 15 min (only for tasks with a time), transfer request received or decided, closing ditolak | P0 | 1 |
| PIPE-31 | **Morning digest 08:00 WIB** (one push + bell): "Assalamualaikum Rina, hari ini 12 tindak lanjut, 3 terlambat, 2 lead baru." Skipped on non-working days per branch calendar | P0 | 1 |
| PIPE-32 | **SPV/Manager digest 09:00**: team overdue counts, leads without a next step, unclaimed queue, pending disputes | P1 | 1 |
| PIPE-33 | **Escalation:** a primary task overdue by more than **2 working days** appears on the SPV's "Lead terbengkalai" list (CSO for Jakarta); more than 5 days → a CSO summary line | P1 | 2 |
| PIPE-34 | Quiet hours 21:00–07:00 WIB for pushes (except critical) | P0 | 1 |

## 7. Cadences & nurture (phase 2)

| ID | Requirement | Pri |
|---|---|---|
| PIPE-40 | **Default cadence per stage** (CSO-editable): when a follow-up gets **Tidak dibalas**, the next task is proposed automatically: Dihubungi +1 d → +2 d → +4 d; Penawaran +2 d → +5 d → +10 d; Pertimbangan +3 d → +7 d → +14 d. After the last step without a reply the CRM proposes **Ditunda** or **Gagal (Tidak ada respon)** | P0 |
| PIPE-41 | **Ditunda reactivation:** at `ditunda_sampai − 30 days`, a task "Hubungi kembali: minat {bulan}" with the trips now open for that month | P0 |
| PIPE-42 | **Nurture suggestions** for Ditunda and dingin leads: when PMC opens a trip for their month, or a manasik akbar or promo campaign is scheduled, suggest a templated message (sent by the owner, not automatically, until WABA is live, [07](07-communication-whatsapp.md)) | P1 |
| PIPE-43 | **Working hours & first-response SLA** per branch (default 08:00–20:00, Mon–Sat); first response time = `respon_pertama_at − kontak_pertama_at`, counting working minutes only | P0 |

## 8. Leader tools

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PIPE-50 | **Papan Tim** (team board): per member, open leads by stage, overdue, without next step, new today, first-response median; tap through to their list (read-only unless reassigning) | P0 | 1 |
| PIPE-51 | **Lead terbengkalai** list: no next step, overdue > 2 days, Baru older than the SLA, owner inactive; bulk reassign | P0 | 1 |
| PIPE-52 | **Coaching note** on a lead (visible to owner and leaders, not exported) | P2 | 2 |

## 9. Testing

- **Unit:** stage invariants (sifat registry), cadence calculator (working days, branch calendar), score rules and explanations, SLA working-minute calculation across a weekend.
- **E2E:** activity cannot be saved without a next step; Tidak dibalas proposes the next cadence step; overdue lead appears on the SPV list after 2 working days; Hari Ini order is correct.

## 10. Open questions

| # | Question | Default |
|---|---|---|
| P1 | Working days and hours per branch (Saturday? Sunday?) | Mon–Sat 08:00–20:00 |
| P2 | Escalation threshold | 2 working days |
| P3 | Should Terdaftar · Menunggu ACC count as "won" on the admin's own dashboard? | Shown separately; only ACC counts as won |
