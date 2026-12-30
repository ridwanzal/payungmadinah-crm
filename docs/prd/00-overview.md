# PRD 00: CRM Payung Madinah, overview & strategy

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Product owner:** CSO · **Technical owner:** IT
**Related:** all module PRDs in this folder · CTO 2027 plan `raker_cto_2027/04_ekosistem_aplikasi_payung_madinah.md` §5

> **Rule:** every inquiry becomes a lead with one owner and one next step, and no sales admin
> types the same number twice.

---

## 1. Summary

CRM Payung Madinah is a mobile-first sales workspace for Payung Madinah's umroh and hajj sales
team. It gives the part of the sale *before* closing a home: chats, interest per departure
month, follow-ups and quotations. Today that part lives in WhatsApp groups, Halo AI, personal
phones and memory. The CRM connects to PMC so that:

- sales staff sign in with their PMC account, with no second password ([01](01-sso-identity-access.md));
- trips, prices, seats, targets and closings come **live from PMC** and are never re-typed ([02](02-pmc-integration.md));
- a won lead is handed over to PMC as jamaah + pendaftaran, and PMC's closing, payment and document events flow back into the lead's timeline ([05](05-packages-quotation-handover.md), [06](06-aftersales-lifecycle.md)).

## 2. Background & problem

PMC is strong *after* closing: closing → seat → manifest → piutang → kwitansi → departure.
The CTO's 2027 plan puts it this way: **"the lead before closing has no home."**

| Evidence | Source |
|---|---|
| About **19,908 chats in ~2 months**, handled by ~20 admins, produced only **15 recorded prospects** and 221 approved closings, a **1.11 %** conversion. "Chats that don't close that day vanish without a trace." | `docs/references/Analisis_Integrasi_Otomasi_PayungMadinah.html` |
| Demand per departure month is recapped with **chain messages in the admin WhatsApp group**, copied by hand by each admin. The numbers are not stored, cannot be summed and cannot be analysed. | `raker_cto_2027/04_ekosistem…md` §5 |
| Prospek has **no scheduled follow-up column**. "Overdue" only means untouched for more than 3 days. | `models/prospek.model.js:486-490` |
| Website leads are spread over **~7 tables**. `marketing_lead` has **0 rows**, so CPL, CAC and ROAS per campaign cannot be answered. | `04_ekosistem…md` §1; `docs/claude/sales-marketing.md:1626-1630` |
| The daily sales report has **~100 mandatory numeric fields** typed by hand each day. Its adendum and correction workflows exist to patch the gaps between reported and system numbers. | `docs/claude/sales-marketing.md:453-512, 1495-1515, 1639-1654` |
| Ownership disputes ("double chat") are fixed after the fact: pindah sales, double-chat bonus splits, corrections. | migrations 573, 704, 772 |
| **1,420 of 1,475 seats unsold** (~Rp 64.2 billion) at the time of the analysis. Demand signals do not reach trip planning. | Integration analysis, recommendation A3 |

**Why now:** the 2027 company goal is 10,000 jamaah. The CTO plan ranks *"CRM Phase 0–1 used by
Admin CS Jakarta, then all branches"* as **priority #1 for Q1 2027**. The integration analysis
estimates that tiered automatic follow-up plus an out-of-hours auto-reply alone move conversion
from 1.11 % to ~1.31 %, **about +20 pax per month**.

### Don't confuse with

| Existing thing | What it is | Relationship to the CRM |
|---|---|---|
| PMC **Prospek** (`/sales/prospek`, `sales_prospek`) | Manual prospect list with kategori, status and a handover button | **Replaced.** Data migrated once, then read-only ([02 §7](02-pmc-integration.md#7-legacy-sales_prospek-migration)) |
| **Halo AI** | Third-party AI agent and WhatsApp inbox (Jakarta and Bandung numbers). PMC already pulls its data | **Source of conversations.** The CRM reads them through PMC in phase 3 and does not replace the inbox |
| **Mekari Qontak** | Official WABA provider configured in PMC | **Sending gateway** for template messages in phase 3, through PMC |
| **Sales Agent** (`/tanya`) | PMC's public AI chat that creates prospects | **Lead source.** It posts leads to the CRM inbound API |
| **Portal Jamaah** / **Umroh Mandiri** | Apps for registered jamaah / B2C self-booking | **Out of scope.** The CRM only nudges jamaah to install Portal Jamaah ([06](06-aftersales-lifecycle.md)) |
| PMC **Laporan Harian Sales** | Daily report per admin | **Fed by the CRM.** Derivable fields are pre-filled in phase 2 ([08 §6](08-analytics-reports.md#6-daily-report-auto-fill)) |

## 3. Product principles

1. **A lead has a home within 15 seconds.** Capture must be faster than writing the WhatsApp group recap (Tambah Cepat, Tempel Chat).
2. **One owner, one next step.** No open lead is without a next action and a due date.
3. **PMC is the truth after the lead.** Trips, prices, seats, closings, payments and documents are read from PMC and never re-entered.
4. **Numbers must agree with PMC.** Closing counts, periode, ranking and scope come from PMC's own definitions through the API.
5. **Built for the phone next to WhatsApp.** Most work happens on a phone between chats: one thumb, three taps to log, works on a weak signal.
6. **Seamless and safe identity.** A single PMC login, the same roles and scopes as PMC, and a deactivated account loses access within a minute.
7. **Respect the customer.** Data minimisation under UU PDP, opt-out honoured, no spam and no blasting from personal numbers.

## 4. Goals & non-goals

### Goals

| # | Goal | Success measure | Phase |
|---|---|---|---|
| G1 | Every new inquiry is recorded | **≥ 95 %** of new leads recorded. Measured: CRM new leads ÷ `chat_masuk` (daily report) and ÷ Halo AI new conversations | 1 |
| G2 | No lead is forgotten | **≤ 5 %** of open leads with no scheduled next action; **≥ 85 %** of follow-up tasks done on or before the due day | 1 |
| G3 | Demand per month is known without counting by hand | Analisa Minat Bulan live; **zero manual recaps** in the WA group from week 4 after rollout | 1 |
| G4 | Conversion improves | Lead → ACC-jamaah conversion up by **≥ 20 % relative** within 6 months of full rollout (baseline taken in the first 4 weeks) | 1–2 |
| G5 | Fast first response | Median first response **≤ 15 min** in working hours; **≥ 90 %** of new leads answered the same day. In manual mode this is self-reported (logged or pasted times) | 2 |
| G6 | Less manual reporting | **≥ 60 %** of daily report fields pre-filled from CRM activity | 2 |
| G7 | Marketing spend is accountable | Leads, CPL and lead → closing conversion per channel and campaign, from one lead list | 3 |
| G8 | Seamless access | **≥ 99 %** of CRM sign-ins succeed without a password prompt when a PMC session exists | 0 |

### Non-goals

- Replacing PMC closing approval, finance (kwitansi, piutang, setoran), operations, manifest or documents.
- Replacing the Halo AI inbox or Mekari's chat UI in phases 1–2. Conversations stay where they are; the CRM records and links them.
- Running its own WhatsApp sender, or blasting from personal or unofficial numbers.
- Taking payments or issuing invoices.
- B2C self-booking (Umroh Mandiri) and the PMC ↔ Umroh Mandiri integration (2028).
- Email marketing or newsletters.
- Storing identity documents (KTP/NIK, passport, KK) at lead stage. These go into PMC at closing.
- Agent/reseller (mitra) management. A lead source "agen" is tracked; agent portals are out of scope.

## 5. Personas

| Persona | Count (dev DB snapshot) | Jobs to be done | Pains today |
|---|---|---|---|
| **Admin Sales**: Sales Executive / Senior Sales Executive (Jakarta, Bandung, Palembang) | ~26 | Answer chats fast, remember who to chase, send the right trip and price, close, chase DP and pelunasan | Leads live in WhatsApp and memory; re-typing for the daily report; disputes over who owns a jamaah |
| **Admin CS** (Jakarta) | 1+ | First response, qualify, hand to sales; pilot user group | No shared queue; chain messages to recap demand |
| **Branch Manager / SPV** (Bandung, Palembang) | 2 | Coach the team, unblock stuck leads, approve closings, keep the region on target | No view of pipeline before closing; chasing reports |
| **Sales Manager** | 1 | Team pipeline across branches, assignment fairness | Same as SPV, nationally |
| **CSO** | 1 | Target, conversion, demand signals for opening trips, ownership rules | Demand per month known only from WA chains; numbers disagree between reports |
| **CEO** | 1 | Is demand converting? Where are we losing? | No funnel before closing |
| **CMO / Marketing** (read) | — | Leads and CPL per channel and campaign, lead quality | `marketing_lead` empty; attribution broken |
| **Product / Tour Planner** (read, aggregated) | — | Which months to open, where to add seats | No demand data |
| **Finance** (read, narrow) | — | Verify bonus evidence and ownership | Disputes resolved by chat history |
| **IT / system account** | — | Operate SSO and integration, support | — |

Counts come from active dept 9 users in the dev database on 21 Dec 2026 and should be confirmed against production.

## 6. The journey and who owns each stage

```
 Awareness      Inquiry        Consultation   Quotation      Booking         Closing ACC    Payments & docs   Departure    Return & repeat
 (ads, IG,  →   (chat WA/IG, → (needs, month, → (trip, tier,  → (DP, data,    → (SPV/Mgr/CSO → (DP n, lunas,  → (manasik,  → (review, referral,
  web, KOL)      Halo AI, web)  pax, budget)     room, price)    handover)       approve)       berkas)           perlengkapan)  alumni, haji)
 ───────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────────
 Website/Meta   ████████████████ CRM (owner of the lead) ████████████████│
                                                                   PMC (source of truth) ████████████████████████████████████████
                                       CRM keeps the relationship view, tasks and reminders →→→→→→→→→→→→→→→→→→→→→→→→→→→→→→→→→→→→→
```

## 7. Scope by module

| Module | Phase 1 (core, P0/P1) | Later phases |
|---|---|---|
| [01 SSO & access](01-sso-identity-access.md) | OIDC through PMC, role mapping, scope, back-channel logout | Impersonation support, extra apps on the same IdP |
| [02 Integration](02-pmc-integration.md) | Integration API (users, trips, seats, lookups, jamaah lookup, handover, registration status), webhooks, `sales_prospek` migration | Daily report draft push, lead stats push, Halo AI via PMC, WA outbox via PMC |
| [03 Leads](03-leads-contacts.md) | Tambah Cepat, Tempel Chat, list and detail, dedupe, ownership window, lost reasons, import | Website forms, Sales Agent and Halo AI inbound, round-robin assignment, scoring |
| [04 Pipeline](04-pipeline-followup.md) | Stages, board, **Hari Ini**, mandatory next step, reminders, SPV views | Cadences, nurture sequences, SLA escalation |
| [05 Packages & handover](05-packages-quotation-handover.md) | Sellable catalog, trip matching, quotation link/PDF, handover → PMC Tambah Closing | Demand-match alerts, waitlist, discount request via API |
| [06 After-sales](06-aftersales-lifecycle.md) | PMC status card on the lead | Payment/document tasks, milestones, review, referral, alumni leads |
| [07 Communication](07-communication-whatsapp.md) | Click-to-chat with templates, Salin Ringkasan | Chat import, Halo AI conversations, WABA templates via PMC, broadcast |
| [08 Analytics](08-analytics-reports.md) | Analisa Minat Bulan, funnel, per-admin activity, target progress from PMC | Daily report auto-fill, lead stats to PMC, campaign attribution, forecast |

## 8. Success metrics

**North star:** **ACC jamaah per 100 leads**, by month of lead creation and measured within 90 days.

| Type | Metric | Target |
|---|---|---|
| Adoption | Active sales users per working day ÷ active dept 9 sales users | ≥ 90 % by week 4 |
| Capture | New CRM leads ÷ chat masuk | ≥ 95 % (G1) |
| Hygiene | Open leads without a next action | ≤ 5 % (G2) |
| Discipline | Follow-up tasks done by their due day | ≥ 85 % |
| Speed | Median first response, working hours | ≤ 15 min (G5) |
| Outcome | Lead → ACC conversion | +20 % relative (G4) |
| Efficiency | Daily report fields pre-filled | ≥ 60 % (G6) |
| **Guardrail** | ACC closings and jamaah shown in the CRM vs PMC for the same periode | **0 difference** |
| **Guardrail** | SSO sign-in success | ≥ 99 % (G8) |
| **Guardrail** | Opt-out complaints and WhatsApp number restrictions caused by the CRM | 0 |
| Speed of use | Tambah Cepat median time to save | ≤ 15 s |

## 9. Release plan

Phases follow the CTO 2027 plan and are adjusted for the separate-platform SSO and integration work.

| Phase | Content | Estimate | Target window |
|---|---|---|---|
| **0 · Fondasi** | Repo scaffold, CRM DB and migrations, **PMC SSO module**, **PMC integration API v1** (users, branches, trips, lookups), webhook outbox, deploy `crm.payungmadinah.id`, "CRM" link in PMC sidebar | 2 weeks | Jan 2027, weeks 1–2 |
| **1 · CRM inti** | Tambah Cepat, Tempel Chat, lead list/detail/board, dedupe and ownership, Hari Ini and reminders, sellable catalog and trip matching, quotation, handover → PMC, PMC status card, **Analisa Minat Bulan** and Salin Ringkasan, `sales_prospek` migration | 5–6 weeks | Jan wk 3 → end Feb 2027 |
| **Pilot** | Admin CS Jakarta, then the Jakarta sales team, running alongside the daily report | 2 weeks | Early Mar 2027 |
| **Rollout** | Bandung and Palembang; PMC prospek becomes read-only | 2 weeks | By 31 Mar 2027 (Q1) |
| **2 · Otomasi** | Website forms and Sales Agent → CRM, round-robin assignment and SLA, lead scoring, cadences, after-sales tasks, waitlist, demand-match alerts, **daily report auto-fill**, lead stats → PMC, WhatsApp chat import | 4–6 weeks | Q2 2027 |
| **3 · Integrasi kanal** (optional) | Halo AI conversations and contacts through PMC, Qontak WABA templates through PMC's gateway, Meta lead events and campaign attribution, segment broadcast. **Starts only after a decision to integrate WhatsApp;** until then the CRM runs in manual mode (D-08, [07 §1a](07-communication-whatsapp.md#1a-manual-mode-no-whatsapp-api)) | 6–8 weeks | Q3–Q4 2027 at the earliest |
| **4 · AI & prediksi** | Conversation summaries, reply suggestions, demand forecast per month | Gradual | 2028 |

**Cut-over criteria for leaving the pilot:** SSO success ≥ 99 % for 5 working days; no ACC
mismatch with PMC; ≥ 80 % capture in the pilot group; the CSO signs off on Analisa Minat Bulan
replacing the WA recap.

**Capacity note:** with the current 1.5-person IT team, phases 0–1 are feasible in Q1. Phase 2
onward assumes the "2+1" team formation in the CTO plan (`08_skema_tim_2plus1_2027_2028.md`).

## 10. Risks & mitigations

| Risk | Likelihood / impact | Mitigation |
|---|---|---|
| Sales staff don't log leads ("one more app") | High / High | Capture in ≤ 15 s; the CRM **feeds** the daily report (less typing, not more); lead timestamps become the **evidence in ownership disputes and double-chat bonus splits**; SPV reviews the Hari Ini compliance list daily |
| CRM numbers disagree with PMC | Medium / High | PMC serves definitions and counts (D-03); daily reconciliation job; guardrail metric |
| Small IT team | High / Medium | Same stack and conventions as PMC; reuse PMC's OAuth server code, API key middleware and policy configs; phase gates |
| A PMC outage blocks CRM login and catalog | Low / Medium | CRM sessions last 12 h; catalog cached with a "data per HH:MM" badge; capture and follow-up work offline from PMC |
| WhatsApp gateway unreliable (75 % of PMC WA messages failed; `WHATSAPP_ENABLED=false`) | High / Medium | Phase 1 uses click-to-chat only; official sending waits until the PMC gateway is fixed (dependency in [07](07-communication-whatsapp.md)) |
| Privacy breach or over-collection | Low / High | No identity documents at lead stage, masking per role, export audit, retention and anonymisation ([09](09-nfr-security-ops.md)) |
| Ownership rules spark conflict | Medium / Medium | The CSO approves the rules before phase 1; the ownership window is configurable; a dispute queue for SPVs; full ownership history |
| Two lead lists during migration | Medium / Medium | One-time import, PMC prospek read-only on cut-over day, sources re-pointed to the CRM inbound API |

## 11. Open questions

| # | Question | Owner | Proposed default |
|---|---|---|---|
| Q1 | Should logging out of the CRM also log the user out of PMC (single logout)? | CSO + IT | **Yes**, because shared office PCs are common ([01 §8](01-sso-identity-access.md)) |
| Q2 | Ownership protection window after the last activity | CSO | **14 days**, configurable ([03 §5](03-leads-contacts.md#5-ownership-anti-double-chat)) |
| Q3 | Should the CRM create the PMC closing directly instead of deep-linking to PMC Tambah Closing? | CSO + IT | **No for phase 1–2**; revisit once the closing form stabilises ([05 §5](05-packages-quotation-handover.md)) |
| Q4 | Mapping of Halo AI accounts → offices → admins (PMC open item Q-P3) | CSO + Marketing | Needed before phase 3 |
| Q5 | Which non-sales roles get CRM access (CMO, Product, Finance) and with what masking? | CEO + CSO | As in [01 §6](01-sso-identity-access.md#6-roles-and-permissions) |
| Q6 | Retention for lost and dormant leads | CEO + Legal | Anonymise **24 months** after the last activity |
| Q7 | Can Admin CS own leads, or only qualify and assign? | CSO | **Can own**; may transfer with a log |
| Q8 | Payment deadline rules (H-x for pelunasan) for after-sales reminders | Finance | Read from PMC if a rule exists, otherwise H-45 before departure |
| Q9 | Whether the 10 Dec 2026 CRM PRD exists and differs from this set | CTO | Reconcile if found |

## 12. Decision log

| Date | Decision | By |
|---|---|---|
| 21 Dec 2026 | Separate platform at `crm.payungmadinah.id` with seamless login from PMC | Requester (IT) |
| 21 Dec 2026 | D-01 to D-07 proposed (see [README](README.md#key-decisions-summary)) | Draft, pending CSO and CTO review |
| 21 Dec 2026 | D-08: launch in manual mode with no WhatsApp API integration; phase 3 optional | Requester (IT) |
