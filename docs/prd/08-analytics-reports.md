# PRD 08: Analytics, targets & reports

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 1 (Analisa Minat Bulan, funnel, activity, targets), 2 (daily report auto-fill, lead stats → PMC), 3 (campaign attribution), 4 (forecast)
**Product owner:** CSO (CMO for §7) · **Technical owner:** IT

> **Rule:** the CRM measures what happens **before** closing. Every number about closings,
> targets, periode and ranking comes from PMC (D-03), so a figure in the CRM is never different
> from the same figure in PMC.

---

## 1. Summary

The flagship report is **Analisa Minat Bulan**: how many people want each departure month, and
whether PMC has trips and seats for them. It replaces the chain recap in the admin WhatsApp group
and feeds trip planning. Around it: the lead funnel, per-admin activity and response metrics,
target progress (from PMC), an auto-filled daily report, and lead/CPL numbers for marketing.

## 2. Definitions (single source)

Implemented once in `config/definisi.js` (pure, unit-tested) and printed in the "Cara hitung"
panel of every report.

| Term | Definition |
|---|---|
| **Lead baru** | A lead whose `kontak_pertama_at` falls in the period (not `created_at`, so back-filled leads count on the day the chat started). Merged duplicates are counted once |
| **Lead aktif** | Sifat `buka` (stages 1–6) |
| **Lead terlambat** | Lead aktif whose primary task is past due |
| **Tanpa langkah** | Lead aktif without an open primary task |
| **Respon pertama** | `respon_pertama_at − kontak_pertama_at`, in working minutes ([04](04-pipeline-followup.md) PIPE-43) |
| **Konversi lead → ACC** | Leads created in cohort month M that reach **closing ACC in PMC** within 90 days ÷ leads created in M |
| **ACC jamaah / closing** | From PMC: `approval_status = 'acc'` by `tanggal_closing` (I-12). Never computed in the CRM |
| **Periode** | PMC target cycle 29→28 (I-11); the bonus cut-off is separate and is used only where bonus is shown |
| **Minat pax** | Σ pax of leads interested in a month; a lead with 2 months counts in both (shown as "minat", not "permintaan pasti") |

## 3. Analisa Minat Bulan (phase 1, P0)

| ID | Requirement | Pri |
|---|---|---|
| RPT-01 | A matrix with **departure months** (next 18 months; earlier months toggle) as columns. Demand rows: leads interested · **pax interested** · panas · Penawaran sent · Siap Daftar · Terdaftar · ACC. Supply rows (PMC I-07): trips open · seats total · seats left. Then a **gap row** | P0 |
| RPT-02 | **Signals** per month: **"Minat > kursi"** (pax panas + Siap Daftar > seats left, i.e. consider opening a trip or adding seats) and **"Kursi > minat"** (seats left > 3 × pax interested within 60 days of departure, i.e. push promo). Thresholds are CSO-set | P0 |
| RPT-03 | Filters: lead created window (7 / 30 / 90 days / all open), sales (lead owner: leaders pick from their team, staff only themselves, viewer none), branch, `kota_start`, program, sumber × kanal, suhu. Default: all open leads, all branches | P0 |
| RPT-04 | Drill-down: tap a cell → the lead list with that filter (scope-limited: staff see only their own leads in drill-downs but national totals in the matrix) | P0 |
| RPT-05 | **Salin Ringkasan** ([07](07-communication-whatsapp.md) COMM-07) produces the WhatsApp text for the leadership group | P0 |
| RPT-06 | **Weekly snapshot** (`crm_minat_snapshot`, Monday 06:00) so the trend per month is visible ("Maret naik 40 % dalam 2 minggu") | P1 |
| RPT-07 | Visible to sales leaders, CEO, CMO and Product/Tour Planner (viewer, aggregates only) | P0 |

## 4. Funnel & conversion

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| RPT-10 | **Funnel** by stage for a lead cohort (created in period): Baru → Dihubungi → Konsultasi → Penawaran → Siap Daftar → Terdaftar → ACC, with conversion between steps and median time in stage | P0 | 1 |
| RPT-11 | Breakdowns: sumber × kanal (PMC vocabulary), branch, owner, program, minat month distance (0–1, 2–3, 4–6, > 6 months ahead) | P0 | 1 |
| RPT-12 | **Lost reasons** Pareto by period, branch, channel; "Pilih travel lain" broken down by competitor | P0 | 1 |
| RPT-13 | **Cohort table:** month created × conversion at 30 / 60 / 90 days | P1 | 2 |

## 5. Performance & targets

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| RPT-20 | **"Kinerja Saya"** (staff): this periode's ACC jamaah vs target and national rank, with "kurang N jamaah untuk naik peringkat", **exactly as PMC shows it** (I-12; PMC never shows revenue to staff and neither does the CRM). Plus CRM activity: leads baru, median respon pertama, tugas tepat waktu %, penawaran sent, handovers | P0 | 1 |
| RPT-21 | **Team performance** (SPV region / Manager / CSO): per admin, the same CRM activity metrics + PMC ACC numbers (I-13); sortable; drill to the admin's lead list | P0 | 1 |
| RPT-22 | **Discipline view:** follow-up compliance %, leads tanpa langkah, overdue > 2 days, Baru past SLA, per admin per day. This is the data an SPV needs for coaching, as opposed to the self-reported daily report | P0 | 1 |
| RPT-23 | Omzet (revenue) and bonus figures are **not** shown in the CRM in phase 1–2. Those stay in PMC with PMC's access rules | P0 | 1 |

## 6. Daily report auto-fill

**Goal G6:** ≥ 60 % of PMC `sales_daily_report` fields are pre-filled from CRM activity, so
admins confirm instead of counting.

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| RPT-30 | Hourly (and on demand), the CRM computes a draft per admin per day and sends it via I-14. PMC shows the pre-filled fields with a **"dari CRM"** marker; the admin reviews, completes the manual fields and submits **in PMC as today** | P0 | 2 |
| RPT-31 | A submitted report is never overwritten; corrections to past dates go through PMC's koreksi flow (`sales_daily_report_koreksi`) | P0 | 2 |
| RPT-32 | Mapping (proposed; **validate with the CSO before build**): | P0 | 2 |

| `sales_daily_report` field(s) | Source in the CRM | Fill |
|---|---|---|
| `chat_masuk` | Lead baru today + existing leads with an inbound activity today | auto |
| `chat_follow_up` | Leads with an outgoing follow-up activity today (not first response) | auto |
| `chat_lama` | Activities today on leads first contacted > 30 days ago (definition to confirm) | auto |
| `konsultasi` | Leads entering Konsultasi today, or with a Konsultasi-type activity | auto |
| `chat_ke_wa` | Handle-only leads (IG/TikTok) that got a WA number today | auto |
| `jamaah_prospek` | Leads in Penawaran / Pertimbangan / Siap Daftar at end of day | auto |
| `asal_*` matrix (sumber × kanal) | Lead baru today grouped by sumber × kanal | auto |
| `visitor_kantor` | Leads with kanal `visitor` created today + Kunjungan activities | auto |
| `plus_dubai`, `plus_turki`, `plus_thoif` | Lead baru today with that program interest | auto |
| `tanya_*` | Activities tagged with the question topic (tag chips in the quick log) | auto when tagged |
| `jumlah_closing`, `closing_*` matrix | Already synced by PMC from ACC closings | PMC (unchanged) |
| `closing_paket_trip`, `closing_tipe_kamar` | From the handover payload of today's closings | auto |
| `closing_sebab` | — | manual |
| `jumlah_upload_status`, `sudah_update_closing` | — | manual |
| `jumlah_complain`, `complain_detail`, `catatan` | — | manual |

## 7. Marketing: lead stats & attribution

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| RPT-40 | **Lead stats push** (I-15): hourly aggregates per day × branch × sumber × kanal × campaign (new leads, panas, handed over, ACC) into PMC `crm_lead_harian`. PMC Dashboard CMO and Leads/CPL switch from `MAX(marketing_lead, sales_prospek)` to this table | P0 | 2 |
| RPT-41 | **CMO view in the CRM** (viewer): leads per channel and campaign, lead quality (% panas, % Penawaran+, % ACC within 90 days), first-response median per channel | P1 | 2 |
| RPT-42 | **Campaign attribution:** `ad_id` / `adset_id` / `campaign_id` captured from the website (UTM), Halo AI `utm-raw` and Meta Lead Ads; joined to PMC Meta Ads spend for **CPL and cost per ACC jamaah per campaign**. Requires PMC to store ad-level entities (today `meta_ads_entity` stores campaign and adset only) and the Meta account to be linked in Halo AI | P0 | 3 |
| RPT-44 | **Manual-mode attribution** (no WhatsApp API, [07 §1a](07-communication-whatsapp.md#1a-manual-mode-no-whatsapp-api)): leads per campaign come from campaign codes and chips (COMM-09/10). When a campaign code carries its Meta campaign id, CPL and cost per ACC jamaah per campaign use PMC's existing Meta spend sync, with no ad-level data needed | P1 | 1–2 |
| RPT-43 | **Meta Conversions API lead events** ("Lead", "QualifiedLead" at Penawaran, "Purchase" at ACC) sent via PMC's Meta integration, hashed phone only (raker priority #4) | P1 | 3 |

## 8. Exports & access

- Every table is exportable (Excel/CSV/PDF) with the same scope and masking as on screen; each export is logged in `crm_export_log` (user, report, filter, row count).
- Viewer roles (CMO, Product, Finance) get aggregates; lead-level rows need `crm:detail` and show masked phones.
- Report queries run on summary tables refreshed every 15 min (`crm_ringkasan_*`) when live queries exceed 1 s p95.

## 9. Forecast (phase 4)

Demand forecast per departure month from lead inflow, historical conversion by month distance,
seasonality (Ramadhan, school holidays, year end) and the snapshot trend. It shows expected
ACC pax per month with a range, and is used in the trip-opening meeting (raker priority #10).
The model is explainable, and its error is tracked against actual ACC.

## 10. Testing

- **Unit:** `config/definisi.js` (lead baru by `kontak_pertama_at`, merged duplicates, working-minute response time, cohort window); daily report mapping per field; signal thresholds.
- **Reconciliation test:** for a periode, CRM I-12 numbers = PMC Top 5 / Monthly Target numbers (guardrail, 0 difference).
- **E2E:** an Analisa Minat Bulan cell drill-down count equals the lead list count; Salin Ringkasan text equals the matrix.

## 11. Open questions

| # | Question | Default |
|---|---|---|
| R1 | Exact meaning of `chat_lama`, `chat_ke_wa` and `tanya_*` in today's daily report | Confirm with the CSO before phase 2 |
| R2 | Should the daily report eventually be submitted from the CRM instead of PMC? | No; keep PMC as the system of record |
| R3 | Signal thresholds for "Minat > kursi" / "Kursi > minat" | CSO to set in the pilot |
