# CRM Payung Madinah: Product Requirements

**Status:** Draft v1.0 · **Date:** 21 December 2026
**Product owner:** CSO (Sales, dept 9) · **Technical owner:** IT (dept 7)
**Platform:** `crm.payungmadinah.id` (separate app) · **Integrated with:** PMC internal app `app.payungmadinah.id` (`payungmadinah-app-internal`)

> **Rule that holds across every document:** every inquiry becomes a lead with **one owner** and **one next step**.
> The CRM owns the lead *until handover*. PMC stays the source of truth for sales staff, trips,
> prices, seats, closings, payments and documents. Neither app re-implements the other's rules.

CRM Payung Madinah is the sales workspace for Admin Sales and Admin CS. It covers the part of
the jamaah journey that has no system today: first chat → consultation → quotation → booking.
It then follows the jamaah through payment, departure and repeat business. Sales staff sign in
with their existing PMC account and never enter a second password.

## Document map

| # | Document | What it decides | Phase |
|---|---|---|---|
| 00 | [Overview & strategy](00-overview.md) | Problem, goals, personas, scope, success metrics, release plan, risks, open questions | All |
| 01 | [SSO, identity & access](01-sso-identity-access.md) | Seamless login through PMC (OIDC), role mapping, data scope, logout and deactivation | 0 |
| 02 | [PMC integration & architecture](02-pmc-integration.md) | System boundary, source of truth, integration API, webhooks, legacy `sales_prospek` migration | 0–3 |
| 03 | [Leads & contacts](03-leads-contacts.md) | Lead capture (Tambah Cepat, Tempel Chat, imports, forms), dedupe, ownership, assignment, privacy | 1–2 |
| 04 | [Pipeline & follow-up](04-pipeline-followup.md) | Travel sales stages, the Hari Ini workspace, tasks, reminders, cadence, scoring | 1–2 |
| 05 | [Packages, quotations & booking handover](05-packages-quotation-handover.md) | Sellable trip catalog, trip matching, quotation builder, waitlist, handover to PMC closing | 1–2 |
| 06 | [After-sales & customer lifecycle](06-aftersales-lifecycle.md) | Payment and document follow-up, departure milestones, review, referral, repeat and alumni | 2 |
| 07 | [Communication & WhatsApp](07-communication-whatsapp.md) | Click-to-chat templates, chat import, Halo AI, Qontak WABA, consent and broadcast rules | 1–3 |
| 08 | [Analytics, targets & reports](08-analytics-reports.md) | Analisa Minat Bulan, funnel, per-admin performance, auto-filled daily report, CMO attribution | 1–3 |
| 09 | [Non-functional, security & operations](09-nfr-security-ops.md) | Stack, UI, performance, security, UU PDP, backup, observability, testing, rollout | All |
| 10 | [Data model](10-data-model.md) | CRM database tables, PMC-side additions, enums, conventions | All |

**Reading order:**
- Leadership (CEO, CSO, CMO): 00 → 08 → 04.
- Sales leads (Manager, SPV): 00 → 04 → 03 → 05 → 06.
- Developers: 00 → 02 → 01 → 10 → then the module documents.

## Requirement conventions

- **IDs:** `AREA-NN`, for example `LEAD-04` or `AUTH-12`. IDs are stable; a dropped requirement is marked *Dihapus* and its ID is never reused.
- **Priority:** **P0** is required for the phase to ship. **P1** should ship in the phase. **P2** is welcome if capacity allows.
- **Phase:** 0 Fondasi · 1 CRM inti · 2 Otomasi · 3 Integrasi kanal · 4 AI (see [00 §9](00-overview.md#9-release-plan)).
- **Language:** this document set is in English. Every screen, button and message the user sees is in **Bahasa Indonesia**, the same as PMC. UI copy in these documents is quoted in Indonesian.

## Glossary

| Term | Meaning |
|---|---|
| **PMC** | The internal app (`payungmadinah-app-internal`) at `app.payungmadinah.id` |
| **Admin Sales / Admin CS** | Sales staff in dept 9 (Sales Executive, Senior Sales Executive, Admin Customer Service), `level_order ≥ 5` |
| **SPV / Branch Manager** | `level_order = 4`. Scope is the branch city (Bandung, Palembang). Jakarta reports directly to the CSO |
| **Sales Manager / CSO** | `level_order = 3` / `≤ 2`. Scope is all branches |
| **Lead** | An inquiry from a person or group, with an interest, an owner and a next step. Replaces PMC `sales_prospek` |
| **Kontak** | A person, unique by normalised phone (+62). One contact can have several leads over time |
| **Jamaah** | A registered pilgrim/customer (PMC `jamaah`) |
| **Pendaftaran** | A registration of a jamaah on a trip (PMC `jamaah_trip`). Its owner is `jamaah_trip.marketing_id` |
| **Closing** | A sales batch on a trip (PMC `trip_closing`). It counts only once `approval_status = 'acc'` |
| **Trip** | A departure package (PMC `trip`), with per-tier, per-room prices in `trip_tier_price` |
| **Trip Layak Jual** | A trip that can be offered: product final, not departed, priced, ticket confirmed, seats left, sales status active |
| **Minat bulan** | The departure month(s) a lead is interested in (`YYYY-MM`) |
| **Sumber × Kanal** | Lead source (organik / haloai / mekari) × channel (instagram, tiktok, web, …), the PMC `config/asalkanal.js` vocabulary |
| **Handover** | "Daftarkan ke PMC": the lead becomes jamaah + pendaftaran in PMC |
| **Periode** | The sales target cycle, the 29th to the 28th (PMC `config/targetclosing.js`) |
| **Halo AI** | Third-party AI sales agent and WhatsApp CRM. Numbers: CRM Halo AI Jakarta and Bandung |
| **Mekari Qontak** | Official WhatsApp Business API (WABA) provider configured in PMC |

## Key decisions (summary)

| # | Decision | Where |
|---|---|---|
| D-01 | The CRM is a **separate app and database** on the same VPS. It talks to PMC only through an integration API and webhooks; there are no cross-database queries | [02](02-pmc-integration.md) |
| D-02 | **PMC is the identity provider.** Login uses an OIDC authorization code flow with PKCE. Every first-party login is approved automatically. The CRM never stores passwords | [01](01-sso-identity-access.md) |
| D-03 | Business definitions such as closing = ACC, the 29→28 periode, seat counts and role scopes are **computed by PMC and served to the CRM**. The CRM never recomputes them | [02](02-pmc-integration.md), [08](08-analytics-reports.md) |
| D-04 | **The closing is still made in PMC.** The CRM hands over and deep-links into a pre-filled PMC "Tambah Closing" | [05](05-packages-quotation-handover.md) |
| D-05 | **PMC `sales_prospek` is migrated into the CRM once,** then PMC's prospek screens become read-only | [02](02-pmc-integration.md) |
| D-06 | WhatsApp starts as **click-to-chat with templates**. Official sending goes through PMC's single WA gateway (Qontak) in phase 3. The CRM never runs a second sender on the same number | [07](07-communication-whatsapp.md) |
| D-07 | The CRM uses the **same stack and UI language as PMC:** Express, Handlebars, Tailwind v4, Alpine.js, MariaDB, `pm-*` design tokens | [09](09-nfr-security-ops.md) |
| D-08 | **Manual mode first:** leads are recorded with Tambah Cepat / Tempel Chat and messages go out by click-to-chat. Phases 1–2 need no WhatsApp API; WhatsApp integration (phase 3) is optional | [07 §1a](07-communication-whatsapp.md#1a-manual-mode-no-whatsapp-api) |

## Relationship to earlier planning

The CTO's 2027 plan (`payungmadinah-app-internal/docs/analisis/raker_cto_2027/04_ekosistem_aplikasi_payung_madinah.md`)
lists a CRM PRD "completed 10 Dec 2026". That document was not found in any repository or in the
dev database's PRD Management table. This set **adopts its phases, targets and feature names**:
Tambah Cepat, Tempel Chat, Analisa Minat Bulan, Salin Ringkasan and handover. It adds the
separate-platform SSO and the integration design. If the 10 Dec document turns up, reconcile it
against [00 §11 Open questions](00-overview.md#11-open-questions).
