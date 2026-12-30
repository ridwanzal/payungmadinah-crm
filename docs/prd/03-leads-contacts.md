# PRD 03: Leads & contacts

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 1 (capture, dedupe, ownership), 2 (inbound and assignment), 3 (channel inbound)
**Product owner:** CSO · **Technical owner:** IT

> **Rule:** a lead is saved in **15 seconds or less**, belongs to **exactly one owner**, and is
> never created twice for the same phone number while an earlier lead is still open.

---

## 1. Summary

This module turns chats, walk-ins, forms and referrals into **leads**. A **kontak** is a person,
unique by normalised phone. A **lead** is one buying intent of that kontak: a person, family or
group interested in a departure month. A kontak can have several leads over the years, for
example umroh 2027 and then umroh plus Turki 2029 as an alumni repeat.

## 2. Concepts

| Concept | Definition |
|---|---|
| **Kontak** | A person, identified by `phone_e164` (UNIQUE when present) or, before a phone is known, a social handle (IG/TikTok) + kanal |
| **Lead** | An inquiry with interest, owner, stage, next action. Types: `individu`, `keluarga` (family), `rombongan` (group, community or majelis taklim), `repeat` (alumni), `referral` |
| **Anggota lead** | For family and group leads: members (name, relationship, optional phone), each later linked to a PMC jamaah |
| **Pemilik (owner)** | The sales user accountable for the lead. Exactly one per lead |
| **Pembantu (helper)** | A colleague who also served the lead (double chat). Recorded for bonus evidence, with no edit rights |
| **Lead bebas (free lead)** | An open lead whose ownership window has expired, or whose owner was deactivated. Claimable |

## 3. Lead capture

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| LEAD-01 | **Tambah Cepat** (quick add): a bottom sheet on phone, modal on desktop, opened by the floating **+** button and the `N` key. Fields: **Nomor WA** (required unless a handle is given), **Nama/panggilan** (optional, e.g. "Bu Siti"), **Sumber** + **Kanal** (required; chips from the PMC `asalkanal` registry: organik / haloai / mekari × instagram, tiktok, facebook, web, …), **Minat bulan** (multi-select chips for the next 18 months + "Belum tahu"), **Jumlah pax** (stepper, default 1), **Catatan** (one line). Save ≤ 500 ms. After saving, ask for the **next step** ([04](04-pipeline-followup.md) PIPE-10) | P0 | 1 |
| LEAD-02 | **Tempel Chat:** paste copied WhatsApp messages or a chat snippet. A rule-based parser (§4) proposes phone, name, months, pax, departure city, budget, program keywords and room type; the user confirms or corrects them as chips; the snippet is saved as the first activity (type `chat_wa`, source `tempel`). Never blocks: unknown fields stay empty | P0 | 1 |
| LEAD-03 | **Full form** for detailed entry: all fields in §7, grouped (Kontak · Minat · Sumber · Catatan) | P0 | 1 |
| LEAD-04 | **Visitor kantor** (walk-in) preset: sumber organik, kanal `visitor`, branch = user's branch, "hasil kunjungan" captured as the first activity. Replaces typing walk-ins into PMC `sales_visitor_report` (that report is fed from the CRM in phase 2) | P1 | 1 |
| LEAD-05 | **Import CSV/XLSX** (SPV+): template download; column mapping; preview with dedupe result per row (new / merged into an open lead / skipped: owned by someone else); batch saved in `crm_import` with an undo within 24 h. Uses: Halo AI or Mekari exports, event attendee lists, exhibition forms | P1 | 1 |
| LEAD-06 | **Family / group leads:** add members (nama, hubungan: suami/istri/anak/orang tua/saudara/teman/jamaah komunitas, optional phone). Pax = members count when members exist. Group lead fields: organisation name, PIC, estimated pax | P0 | 1 |
| LEAD-07 | **Referral:** a lead can carry a referrer: a PMC jamaah (lookup by phone) or a staff member. Phase 2: a referral link per alumni from [06](06-aftersales-lifecycle.md) pre-fills it. Reward handling stays in PMC (CX referral module) | P1 | 1–2 |
| LEAD-08 | **Website forms → CRM:** the website (`payungmadinah.id`) posts each form submission to the CRM inbound API (LEAD-11) with `external_ref` for idempotency, sumber/kanal, UTM, landing page and campaign. This consolidates the ~7 website lead tables into one list | P0 | 2 |
| LEAD-09 | **Sales Agent (`/tanya`) → CRM:** PMC `buat_prospek` posts to the inbound API instead of writing `sales_prospek`. Keeps its lead score, `minat_periode` and the "already a jamaah → CS" routing | P0 | 2 |
| LEAD-10 | **Halo AI → CRM:** the PMC "Jadikan Prospek" button posts to the inbound API (phase 2); in phase 3, Halo AI contacts with a new conversation create or attach leads automatically by phone match ([07](07-communication-whatsapp.md)) | P1 | 2–3 |
| LEAD-11 | **Inbound API** `POST /api/v1/inbound/leads` (CRM): API key per source (website, sales_agent, haloai, meta_leadads), HMAC signature, idempotent on `(source, external_ref)`, response `{lead_id, status: created / merged / ditolak, owner}`. Unassigned leads enter the assignment flow (§6) | P0 | 2 |
| LEAD-12 | **Meta Lead Ads** forms → inbound API (through PMC's Meta integration or a direct webhook), with `ad_id`/`adset_id`/`campaign_id` | P2 | 3 |
| LEAD-13 | **Offline-tolerant capture:** Tambah Cepat saves into the browser's local storage when offline and syncs when back online, showing "Menunggu sinyal (2)" | P1 | 2 |

### Acceptance criteria (LEAD-01, LEAD-02)

- With a valid phone, a sumber/kanal and nothing else, a lead is saved in ≤ 3 taps after typing the number.
- Phone input accepts `0812…`, `62812…`, `+62 812-…`, `812…`; it is stored as `+62812…`. Invalid input shows "Nomor belum valid" but can be saved as a handle-only lead if a handle is present.
- Pasting a WhatsApp export line such as `21/12/26 10.15 - Ibu Siti: Assalamualaikum, mau tanya umroh Maret berdua dari Palembang, budget 35an` proposes: name "Ibu Siti", minat **2027-03**, pax **2**, kota **Palembang** (suggested `kota_start` **SBM**), budget **≈ Rp 35.000.000**.
- The parser runs client-side and server-side with the same rules (shared pure module, unit-tested with ≥ 50 real anonymised samples).

## 4. Tempel Chat parser rules (phase 1, rule-based; AI-assisted in phase 4)

| Field | Recognised patterns (case-insensitive, Indonesian) |
|---|---|
| Phone | `+62`, `62`, `08` sequences of 9–13 digits, with spaces, dots or dashes; WA export headers |
| Name | Sender label in WA export lines (`[time, date] Name:` or `date time - Name:`); salutation + name ("Bu Siti", "Pak Ahmad", "Kak Rina") |
| Months | Full and short Indonesian month names (Januari…Desember, Jan, Feb, Mar, Apr, Mei, Jun, Jul, Agu/Agust, Sep/Sept, Okt, Nov, Des), with or without year; "bulan depan", "akhir tahun", "awal tahun (depan)"; **Islamic periods** ("Ramadhan", "Syawal", "Rajab", "Sya'ban", "musim haji") mapped through a yearly table maintained by the CSO (e.g. Ramadhan 1448 H → 2027-02/2027-03); "liburan sekolah" → June–July and December. A month without a year means the **next** occurrence |
| Pax | "berdua/bertiga/berempat…", "N orang/pax/jamaah/org", "saya dan istri/suami" (2), "sama ortu/orang tua" (+2), "sekeluarga" (asks for a number) |
| Departure city | Jakarta, Bandung, Palembang, other cities → `kota` (customer city). `kota_start` is suggested from PMC's codes: CGK (Jakarta), BDO (Bandung), SBM (Palembang); other cities → CGK |
| Budget | "30an juta", "35jt", "budget 40", "di bawah 30" → range |
| Program keywords | "plus Turki", "Dubai", "Thaif", "Aqsa/Palestina", "Mesir", "VIP", "hemat", "ekonomis", "haji furoda/khusus" → program and tier hints |
| Room | "quad / sekamar berempat", "triple / bertiga", "double / berdua sekamar" |
| Campaign code | A bracketed code from the pre-filled ad/website message (e.g. `[IG-MAR27]`) matched against Marketing's campaign list → sumber, kanal, `kampanye` ([07](07-communication-whatsapp.md) COMM-09) |

## 5. Ownership (anti double-chat)

| ID | Requirement | Pri |
|---|---|---|
| LEAD-20 | **Owner = the person who records the lead first** (or the assignee for inbound leads). The lead's `branch_id` is snapshotted from the owner at creation, as in PMC `sales_prospek` | P0 |
| LEAD-21 | **Ownership window:** an owner keeps protection while the lead has an activity within the last **N days** (default **14**, set by the CSO). After that the lead shows **"Bebas"** and any sales user can claim it; the claim is logged | P0 |
| LEAD-22 | **Duplicate on create:** if an **open** lead exists for the same phone: **mine** → open it and add the new info as an activity (no new lead); **someone else's and protected** → block creation, show "Lead ini milik {nama}, aktivitas terakhir {waktu}", with the actions **"Catat sebagai pembantu"** (records me as helper and logs my activity on their lead) and **"Minta alih"** (transfer request to the owner and their SPV, with a reason); **someone else's and bebas** → offer **"Ambil alih"** | P0 |
| LEAD-23 | **Transfers:** the owner can transfer; SPV (region), Manager and CSO can reassign. Every change goes to `crm_lead_owner_log` (from, to, reason, by, source: manual / klaim / penugasan / pmc_pindah_sales / nonaktif) | P0 |
| LEAD-24 | **Deactivated owner:** on `user.deactivated`, open leads go to a **reassignment queue** for the SPV of the branch (CSO for Jakarta) and stay visible there until reassigned | P0 |
| LEAD-25 | **Dispute queue** (SPV/CSO): transfer requests and auto-link conflicts ([02 §6](02-pmc-integration.md#6-matching-crm-leads-to-pmc-records)), with both timelines side by side and a decision: keep owner / transfer / owner + helper. Decisions are logged and are visible to Finance as bonus evidence | P1 |
| LEAD-26 | **Already a jamaah:** on create and on phone change, call PMC `GET /jamaah/lookup`. If there is an **active registration**, show the badge **"Sudah Jamaah · {trip} · Admin {nama}"** and suggest routing to after-sales instead of a new sales lead. If the person is **alumni**, the lead type becomes `repeat` and the alumni batch is shown | P0 |
| LEAD-27 | **Merge** (SPV+): merge two leads or two kontak; activities, tasks and members are moved; the losing record keeps a tombstone pointing to the winner | P1 |

## 6. Assignment of unowned leads (phase 2)

| ID | Requirement | Pri |
|---|---|---|
| LEAD-40 | Inbound leads without an owner enter **"Antrean Lead Baru"** (new-lead queue), visible to sales users of the matching branch | P0 |
| LEAD-41 | **Rules** (CSO-configurable, evaluated in order): (1) referral to a staff member → that staff member; (2) returning kontak with a recent lost/won lead → the previous owner if active; (3) customer city → branch (Jakarta, Bandung, Palembang; others → Jakarta); (4) **least-load round robin** in the branch: fewest new leads in the last 7 days, tie → longest since last assignment. This matches the Sales Agent owner rule (least prospects in the last 7 days by city, ties by lowest id) | P0 |
| LEAD-42 | Only **available** users get assignments: active, within their working hours, and not on approved leave (PMC cuti via `GET /users/:id/availability`, phase 2 addition to I-01) | P1 |
| LEAD-43 | **Claim SLA:** an assigned lead not touched within **15 working minutes** (configurable) is reassigned to the next user, and the SPV is notified after the second miss | P1 |
| LEAD-44 | Assignment explanation on the lead: "Ditugaskan ke Rina karena: cabang Bandung, beban 7 hari paling sedikit" | P1 |

## 7. Lead fields (data dictionary)

| Group | Field | Type / values | Required |
|---|---|---|---|
| Identity | `kode` | `LD-YYMM-NNNNN` | auto |
| | `tipe` | individu / keluarga / rombongan / repeat / referral | auto/edit |
| Kontak | `nama`, `panggilan` | text | — |
| | `phone_e164`, `phone2` | E.164 | phone or handle |
| | `ig_handle`, `tiktok_handle`, `email` | text | — |
| | `kota`, `wilayah_kode` | text; PMC region code | — |
| | `jenis_kelamin`, `rentang_usia` | L/P; <30, 30–45, 46–60, >60 | — |
| Minat | `minat_bulan[]` | YYYY-MM list (`crm_lead_minat_bulan`) | ≥1 or "belum tahu" |
| | `fleksibel` | bool ("bulan bisa geser") | — |
| | `program` | umroh reguler / umroh plus (Turki, Dubai, Thaif, Aqsa, Mesir) / haji khusus / haji furoda / lainnya | — |
| | `tier_minat` | from PMC tiers (ekonomis … platinum_vip, suite) | — |
| | `tipe_kamar` | quad / triple / double | — |
| | `pax_dewasa`, `pax_anak`, `pax_bayi` | int | pax ≥ 1 |
| | `kota_start` | CGK / SBM / BDO (PMC) | — |
| | `budget_min`, `budget_max` | rupiah | — |
| | `trip_diminati[]` | PMC trip ids (`crm_lead_trip`) | — |
| | `momen` | umrohkan orang tua / bulan madu / syukuran / ibadah pribadi / lainnya | — |
| | `rencana_bayar` | tunai / cicilan / tabungan umroh / belum tahu | — |
| | `pengambil_keputusan` | text ("menunggu suami") | — |
| Sumber | `sumber`, `kanal` | PMC asalkanal registry | **yes** |
| | `kampanye`, `ad_id`, `adset_id`, `utm_*`, `landing_page`, `referrer_jamaah_id`, `referrer_user_id`, `external_ref`, `inbound_source` | text/ids | — |
| Kepemilikan | `owner_id`, `branch_id`, `created_by`, helpers (`crm_lead_helper`) | ids | auto |
| Status | `stage_id`, `suhu` (dingin/hangat/panas), `skor` (0–100, phase 2), `alasan_gagal_id`, `ditunda_sampai` | — | stage auto |
| Waktu | `kontak_pertama_at` (= first chat; PMC `chat_mulai_at`), `respon_pertama_at`, `aktivitas_terakhir_at`, `tindak_lanjut_berikut_at` | datetime | auto |
| PMC | `pmc_jamaah_id`, `pmc_jamaah_trip_ids`, `pmc_closing_kode`, `pmc_prospek_id` (legacy) | ids | auto |
| Privasi | `wa_optin_at`, `opt_out_at`, `opt_out_alasan` | — | — |
| Lainnya | `tags[]`, `catatan` | — | — |

**Lost reasons** (`crm_alasan_gagal`, CSO-managed, required when moving to Gagal): Harga tidak
cocok · Jadwal/bulan tidak tersedia · Pilih travel lain (with a competitor field, linked to PMC
`kompetitor` names) · Dana belum siap · Tidak ada respon · Batal niat / kondisi kesehatan ·
Sudah daftar lewat admin/cabang lain · Spam / salah sambung · Lainnya (text required).

## 8. Lead list & lead detail

| ID | Requirement | Pri |
|---|---|---|
| LEAD-50 | **Daftar Lead** with tabs **Saya · Tim · Semua** (by scope, [01 §6](01-sso-identity-access.md#6-roles-and-permissions)); server-side pagination (25/page); search by name, phone (any format) or kode | P0 |
| LEAD-51 | Filters: stage, suhu, minat bulan, sumber × kanal, owner, branch, program, "tanpa langkah berikut", "terlambat", "bebas", created range, "trip cocok tersedia". Saved views per user | P0 |
| LEAD-52 | Columns (keeping the familiar PMC prospek layout): Nama + WA · Minat bulan · Sumber/Kanal · Suhu · Kontak pertama · Langkah berikut (with overdue badge) · Berjalan (days) · Stage · Wilayah · Owner. Optional grouping by week of first contact | P0 |
| LEAD-53 | Bulk actions (SPV+): reassign, add tag, change stage to Ditunda/Gagal (with reason), export | P1 |
| LEAD-54 | **Lead detail page:** a header with name, phone with a big **WhatsApp** button (template picker, [07](07-communication-whatsapp.md)), call button, stage chips, suhu, owner, "Sudah Jamaah" badge; then cards for **Langkah berikut** (task due, one-tap done/reschedule), **Minat** (months, pax, program, budget), **Trip cocok** (matching sellable trips, [05](05-packages-quotation-handover.md)), **Penawaran** (quotations), **Anggota**, **Status PMC** (after handover: closing, payment position, documents, departure, [06](06-aftersales-lifecycle.md)), and the **Timeline** (activities, stage changes, PMC events, ownership changes) | P0 |
| LEAD-55 | Every table can be exported (Excel/CSV/PDF), the same rule as PMC; exports respect scope and masking and are written to `crm_export_log` | P0 |

## 9. Privacy (UU PDP No. 27/2022)

| ID | Requirement | Pri |
|---|---|---|
| LEAD-60 | **Data minimisation:** the CRM never stores NIK/KTP, KK, passport numbers or images, bank accounts or health data. These are collected in PMC at closing | P0 |
| LEAD-61 | **Purpose and basis:** leads are processed to answer the person's own inquiry (legitimate interest / pre-contract). Marketing broadcasts need a recorded opt-in (`wa_optin_at`, [07](07-communication-whatsapp.md)) | P0 |
| LEAD-62 | **Opt-out:** "STOP / jangan hubungi lagi" → `opt_out_at`; the WA button shows a warning; the lead is excluded from broadcasts and nurture; the opt-out syncs to PMC's WA gateway in phase 3 | P0 |
| LEAD-63 | **Masking:** viewer roles see `+62 812-****-789`; a reveal (with `crm:detail`) is logged | P0 |
| LEAD-64 | **Retention:** lost and dormant leads are **anonymised 24 months** after the last activity (name → initials, phone hashed for dedupe, notes removed); aggregates are kept. Configurable; a monthly job writes a report | P1 |
| LEAD-65 | **Data subject requests:** the CSO/IT can export or delete a kontak's data on request, with a log entry | P1 |

## 10. Testing

- **Unit:** phone normaliser; Tempel Chat parser (≥ 50 anonymised real samples, including Islamic periods and relative months); ownership window and duplicate decision table (mine / other protected / other bebas / sudah jamaah / alumni); assignment rule order and ties.
- **E2E:** Tambah Cepat in ≤ 3 taps; duplicate blocked with "Catat sebagai pembantu"; import preview with mixed rows; inbound API idempotency (same `external_ref` twice → one lead).

## 11. Open questions

| # | Question | Default |
|---|---|---|
| L1 | Ownership window length | 14 days |
| L2 | Can a lead exist without a phone (IG DM only)? | Yes, with a handle; prompt "Minta nomor WA" as the default next step |
| L3 | Customers from Palembang (`kota_start` SBM) or Bandung (BDO): what to suggest when no trip starts from their city that month? | Show their city's trips first, then CGK (Jakarta) |
| L4 | Should helpers see the lead's full timeline? | Yes, read-only |
