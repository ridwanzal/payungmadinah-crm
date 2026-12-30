# PRD 02: PMC integration & architecture

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 0 (API v1), 1 (handover, migration), 2–3 (extensions)
**Product owner:** CSO · **Technical owner:** IT · **Touches PMC:** yes (new integration API + webhooks)

> **Rule:** the CRM owns the lead until handover. PMC owns everything from pendaftaran onward,
> plus users, trips, prices and seats. **Neither app re-implements the other's rules.** If a
> number exists in PMC, the CRM asks PMC for it.

---

## 1. Summary

The CRM is a separate Express app with its **own database** on the same VPS and MariaDB server.
It talks to PMC through three channels only:

1. **SSO** for identity ([01](01-sso-identity-access.md));
2. **Integration API** `https://app.payungmadinah.id/api/crm/v1/*`, server-to-server, CRM → PMC: reads (users, trips, seats, targets, registration status) and a few writes (handover, daily report draft, lead stats);
3. **Webhooks** PMC → CRM: closing, registration, payment, trip and user events.

**Built (28 Dec 2026):** I-01 (without `updated_since`; inactive users are included with `aktif: false`), I-02, I-13 (SPV scope = branch city, `salesReportScope`) and a basic I-19. The Paket page uses `GET /trips/occupancy` (every Occupancy Trip column, same function as PMC's page) and `GET /trips/:id/jamaah` (names only); I-05/I-06 are still to be built. The CRM uses I-02 for session revalidation (AUTH-22, 29 Dec 2026). The other endpoints are not built yet.

There are no direct reads of PMC tables from CRM code, and the CRM's database user has no grant on the PMC database.

## 2. Architecture

```
                         ┌───────────────────────────── VPS (PM2, nginx, Let's Encrypt) ─────────────────────────────┐
  Phone / PC browser     │                                                                                            │
  ─────────────────┐     │  crm.payungmadinah.id                         app.payungmadinah.id                        │
  CRM PWA          │────▶│  ┌───────────────────────┐   /sso (OIDC)      ┌────────────────────────────┐             │
                   │     │  │  CRM app (crm-pm)     │◀──────────────────▶│  PMC app (app-pm)          │             │
  PMC (browser)  ──┼────▶│  │  Express + hbs        │  /api/crm/v1 (key) │  + SSO module (new)        │             │
                   │     │  │  :3910                │───────────────────▶│  + Integration API (new)   │             │
                   │     │  │                       │◀───────────────────│  + Webhook outbox (new)    │             │
                   │     │  └──────────┬────────────┘  POST /hooks/pmc   └───────────┬────────────────┘             │
                   │     │             │ db_payungmadinah_crm                         │ db_payungmadinah_internal    │
                   │     │             ▼                                              ▼                              │
                   │     │        ┌──────────── MariaDB 10.4 (separate DBs, separate users) ────────────┐           │
                   │     │        └─────────────────────────────────────────────────────────────────────┘           │
                   │     └────────────────────────────────────────────────────────────────────────────────────────────┘
                   │            ▲ inbound leads (phase 2–3)                    ▲ existing syncs (unchanged)
                   │            │ website forms · Sales Agent /tanya            │ Halo AI pull · Meta Ads · website analytics
```

### Why a separate database plus an API (D-01)

| Alternative | Verdict | Reason |
|---|---|---|
| Module inside PMC | Rejected | The CRM is requested as a separate platform; PMC already has ~120 route files and ~255 controllers; the CRM needs its own release cadence, mobile-first shell and smaller attack surface |
| Separate app, **shared DB** (CRM reads PMC tables directly) | Rejected | Couples the CRM to PMC's schema and would make the CRM re-implement `config/sales.js`, `config/seat.js`, `config/targetclosing.js` and `config/tracktagihan.js`. Numbers would drift, which is the exact problem PMC's single-source registries exist to prevent |
| **Separate app, separate DB, PMC API** | **Chosen** | PMC computes every business number with its own registries; the CRM stays loosely coupled; the API is reusable for Portal and Umroh Mandiri later |

## 3. Source of truth

| Data | Owner | How the CRM gets it | Freshness |
|---|---|---|---|
| Staff identity, role, branch, supervisor | PMC | SSO claims + `GET /users` (nightly full, `updated_since` hourly) + webhook `user.*` | ≤ 60 s for status |
| Branches / cities | PMC | `GET /branches` | Daily |
| Trips, sellable state, prices (`harga_publish` only), seats, hotels, itinerary, flyers | PMC | `GET /trips`, `GET /trips/:id`; cache 5 min; webhook `trip.*` invalidates | ≤ 5 min |
| Lookups: sumber/kanal registry, asal closing, tiers, room types, add-on codes | PMC | `GET /lookups` | Daily + on deploy |
| Targets, periode boundaries, ranking | PMC | `GET /sales/:id/performance`, `GET /periods/current` | 5 min |
| **Leads, contacts, activities, tasks, quotations, stages, ownership** | **CRM** | — | — |
| Jamaah, pendaftaran, closing, approval | PMC | Created via `POST /handover` + PMC UI; status via webhooks + `GET /registrations/:id` | Real time (webhook) |
| Payment position, sisa, jatuh tempo, document completeness | PMC | `GET /registrations/:id` (on view) + webhooks `payment.*` | Real time / on view |
| Daily sales report | PMC (`sales_daily_report`) | CRM **pushes a draft** of derivable fields (phase 2) | Hourly |
| Lead counts for CMO dashboards (leads, CPL) | CRM | CRM **pushes daily aggregates** to PMC (phase 2) | Hourly |
| Halo AI conversations and contacts | PMC (already synced every 15 min) | `GET /haloai/*` via PMC (phase 3). The CRM never pulls Halo AI directly, which would double the 60 req/min budget | 15 min |
| WhatsApp official sending (Qontak) | PMC (`wa_outbox`) | `POST /wa/outbox` (phase 3) | Queue |

## 4. Integration API (PMC → served to the CRM)

### 4.1 Conventions

- Base `https://app.payungmadinah.id/api/crm/v1`, mounted **before the session middleware** (like `api.publik`).
- **Authentication:** a dedicated API client key (reuse `middleware/apiKunci.js` hashing and prefix lookup) with scope set `crm:*`. Plus an **IP allowlist** (localhost or the VPS address, since both apps share the server). Plus an HMAC request signature `X-CRM-Signature: t=<unix>,v1=<hmac(body)>` for write calls.
- **Acting user:** write calls carry `X-CRM-Actor: <users.id>`. PMC re-checks that this user may perform the action **with PMC's own rules** (`canKelolaClosing`, `config/pindahsales.js`, …). The CRM key alone never authorises an action a user could not do in PMC.
- **Responses:** PMC house shape `{ success, data?, message?, errors? }`; field errors keyed by field name; times in ISO 8601 with `+07:00`; money as integers in rupiah.
- **Field whitelist** in `config/crmintegrasi.js` (pure). It **never** exposes `hpp`, COGS, margins, NIK/KTP, passport numbers, bank account numbers or other staff members' salaries or bonuses.
- **Idempotency:** writes accept an `Idempotency-Key` header and return the same result for the same key for 24 h.
- **Versioning:** breaking changes go to `/v2`; additive fields are allowed in v1.
- **Performance:** p95 ≤ 300 ms for reads (localhost); list endpoints are paginated (`limit` ≤ 200, cursor).

### 4.2 Endpoints

| # | Method & path | Purpose | Notes | Phase |
|---|---|---|---|---|
| I-01 | `GET /users?updated_since=&dept=9` | Staff mirror | id, nama, email, phone, foto, dept, level (`name`, `level_order`), branch (`id`, `city`), `supervisor_id`, `sales_senior`, status, `is_resigning` | 0 |
| I-02 | `GET /users/:id/status` | Revalidation ([01](01-sso-identity-access.md) AUTH-22) | `{aktif, is_resigning, level_id, department_id, branch_id, subdivisi, supervisor_id, session_reauth_at}` | 0 |
| I-03 | `GET /branches` | Branch list | id, city, province, phone | 0 |
| I-04 | `GET /lookups` | Shared vocabularies | `asalkanal` SUMBER/KANAL_ASAL/KANAL_CLOSING, `asal_closing` values, tiers, room types, `kota_start`, `status_penjualan` labels, add-on codes | 0 |
| I-05 | `GET /trips?layak_jual=1&bulan=YYYY-MM&kota_start=&program=` | Sellable catalog | Applies the **Trip Layak Jual** gate (§4.3). Seats from `config/seat.js` (**never `trip.seat_terisi`**) | 0 |
| I-06 | `GET /trips/:id` | Trip detail | Plus hotels (`trip_hotel`), flights summary, itinerary (`CogsItinerary.resolveForTrip`), flyer URLs, `link_grup_wa` excluded | 0 |
| I-07 | `GET /supply?dari=YYYY-MM&sampai=YYYY-MM` | Supply side for Analisa Minat Bulan | Per month: trips open, total seats, filled, remaining, by `kota_start` and program | 1 |
| I-08 | `GET /jamaah/lookup?phone=+62…` | Dedupe and "Sudah Jamaah" badge | `{ada, jamaah_id, nama_samaran ("Ah***d S."), pendaftaran_aktif:[{trip, berangkat, marketing_id}], alumni:{batch, terakhir}}`. Phone only, no NIK | 1 |
| I-09 | `POST /handover` | Start a booking from a CRM lead | See [05 §5](05-packages-quotation-handover.md#5-booking-handover-daftarkan-ke-pmc). Validates the actor, sellability and seats, then stores a **handover draft**. Returns a `lanjut_url` (one-time, 10 min, same user) that opens PMC Tambah Closing pre-filled. PMC's normal closing path creates jamaah, pendaftaran (`marketing_id` = owner) and closing, and stamps `jamaah_trip.crm_lead_ref` | 1 |
| I-10 | `GET /registrations/:jamaah_trip_id` | Status card | `status_pendaftaran`; closing `{kode, approval_status, tanggal_closing}`; tagihan position (`config/tracktagihan.js`: belum_bayar / cicilan n / verifikasi / lunas / tanpa_tagihan); `total_tagihan`, `sisa`, `jatuh_tempo`; document gaps (`config/salesaudit.js` items); departure date; `phase` | 1 |
| I-11 | `GET /periods/current` | Periode boundaries | Target cycle 29→28 (`config/targetclosing.js`) and bonus cut-off (`config/periodebonus.js`) | 1 |
| I-12 | `GET /sales/:id/performance?periode=` | Same numbers as PMC | ACC jamaah, closings, target (`sales_target`, default 60), national rank (`peringkatNasional`), gap to next rank. **No revenue for staff** | 1 |
| I-13 | `GET /sales/team-performance?periode=&scope=` | Leader dashboards | Applies PMC `salesScope` for the actor | 1 |
| I-14 | `POST /daily-report/draft` | Pre-fill the daily report | Upsert of derivable fields for (user, date), flagged `sumber_isian = 'crm'`. Never overwrites a submitted report; past dates go through PMC's koreksi flow | 2 |
| I-15 | `POST /lead-stats` | Daily lead aggregates for CMO, Leads/CPL and the daily report "Data Prospek" | Per day × branch × sumber × kanal × campaign: new leads, hot, converted | 2 |
| I-16 | `POST /pengajuan-diskon` | Discount request to Tour Planner from a quotation | Same table and flow as PMC `pengajuan_diskon` | 2 |
| I-17 | `GET /haloai/kontak?phone=` · `GET /haloai/percakapan/:id/pesan` | Halo AI data through PMC | Read-only; respects PMC Halo AI access rules | 3 |
| I-18 | `POST /wa/outbox` | Official WA template send via PMC gateway | Template code, variables, recipient, `lead_ref`; PMC enforces provider, opt-out and rate | 3 |
| I-19 | `GET /health` | Monitoring | Version, DB ok, SSO on, outbox backlog | 0 |

### 4.2a CRM endpoints called by PMC and other sources

| # | Method & path (CRM) | Caller | Purpose | Phase |
|---|---|---|---|---|
| C-01 | `GET /api/v1/pmc/ringkasan/:user_id` | PMC dashboard card ([01](01-sso-identity-access.md) AUTH-12) | `{tugas_hari_ini, terlambat, lead_baru}`; PMC caches 5 min and hides the card on error | 0 |
| C-02 | `POST /hooks/pmc` | PMC webhook worker | Events (§5) | 0 |
| C-03 | `POST /auth/backchannel-logout` | PMC SSO | Logout token ([01 §8](01-sso-identity-access.md#8-logout-deactivation-and-role-changes)) | 0 |
| C-04 | `POST /api/v1/inbound/leads` | Website, Sales Agent, Halo AI button, Meta Lead Ads | Lead intake ([03](03-leads-contacts.md) LEAD-11) | 2 |
| C-05 | `GET /api/v1/health` | Monitoring | Version, DB, PMC reachability, inbox lag | 0 |

The same rules apply: per-caller API key, HMAC signature on writes, IP allowlist where the caller
is on the VPS, idempotency on writes. CRM env keys: `PMC_API_BASE`, `PMC_API_KEY`,
`PMC_WEBHOOK_SECRET`, `CRM_INBOUND_KEYS` (hashed in the DB, not env, once the admin UI exists).

### 4.3 Trip Layak Jual gate (single definition)

A trip is sellable when all of the following hold. This is the same gate as the Sales Agent PRD
§5, implemented once in PMC (`config/tripjual.js` + the Sales Agent gate) and reused by I-05:

- `status_produk = 'final'` and `deleted_at IS NULL`;
- `tanggal_berangkat` > today (today from DB `CURDATE()`);
- at least one `trip_tier_price` row with `harga_publish > 0`;
- `status_tiket = 'confirm'`;
- remaining seats > 0 by `config/seat.js`;
- `status_penjualan` in the "aktif" family and `penjualan_ditutup_at IS NULL`.

The CRM may also show **non-sellable** trips (full, closed, draft) as read-only context when
`layak_jual=0` is requested, with a clear badge; they cannot be quoted or handed over.

## 5. Webhooks (PMC → CRM)

- **Delivery:** `POST https://crm.payungmadinah.id/hooks/pmc`; headers `X-PMC-Event`, `X-PMC-Event-Id` (UUID), `X-PMC-Signature: t=…,v1=HMAC-SHA256(secret, t + "." + body)`; reject anything with skew over 5 min.
- **Reliability:** PMC writes events to `crm_webhook_outbox` **inside the same transaction** as the business change, and a worker sends them (retries at 1 m, 5 m, 30 m, 2 h, 12 h, then dead-letter shown on the IT board). The CRM stores `event_id` in `crm_webhook_inbox` (UNIQUE) and processes each event once.
- **Ordering:** events carry `terjadi_at` and the entity version; the CRM ignores stale versions.

| Event | Fired when (PMC) | CRM reaction |
|---|---|---|
| `closing.created` | Closing saved (menunggu) | Lead → "Terdaftar · Menunggu ACC"; timeline entry |
| `closing.approved` | `approval_status → acc` | Lead won (ACC); records closing kode, pax, `harga_paket`; after-sales tasks start ([06](06-aftersales-lifecycle.md)); **auto-link** (§6) |
| `closing.rejected` | `→ ditolak` | Task to the owner "Perbaiki closing: {alasan}"; lead back to Siap Daftar with a flag |
| `closing.deleted` | Closing removed | Lead link cleared; task to the owner |
| `registration.cancelled` | `status_pendaftaran → cancelled` | Timeline; task "Catat alasan batal"; feeds lost/cancel analytics |
| `registration.owner_changed` | Pindah sales (`jamaah_pindah_sales_log`) | Lead owner follows the new `marketing_id`; ownership log entry `sumber = pmc` |
| `registration.trip_changed` | Pindah trip | Updates the linked trip and departure milestones |
| `payment.confirmed` | `pembayaran → confirmed` | Timeline "DP diterima Rp…"; updates the status card; closes matching payment tasks |
| `piutang.lunas` | `ar_piutang → lunas` | Timeline; payment tasks done |
| `trip.created` / `trip.updated` | Trip becomes sellable; price, seat or `status_penjualan` changes | Catalog cache invalidated; **demand-match alerts** ([05 §3](05-packages-quotation-handover.md)); quotation price-change flags |
| `trip.seat_low` | Remaining seats ≤ threshold (default 10) | Badge "Sisa N kursi"; optional alert to owners of leads interested in that trip |
| `trip.departed` / `trip.returned` | `phase` changes | Departure and post-trip milestones ([06](06-aftersales-lifecycle.md)) |
| `user.updated` / `user.deactivated` | HR or IT changes | Mirror updated; deactivated user's open leads go to the SPV/CSO **reassignment queue**; sessions killed (also via SSO back-channel) |

## 6. Matching CRM leads to PMC records

1. **By handover:** PMC stamps `jamaah_trip.crm_lead_ref` when the closing is saved from a handover draft, and includes it in `closing.*` events. The CRM stores the returned `jamaah_id` / `jamaah_trip_id` on the lead. Exact.
2. **Auto-link for closings made directly in PMC** (without a handover): on `closing.approved`, for each jamaah in the closing, the CRM looks for an **open lead with the same normalised phone**.
   - Same owner (`marketing_id` = lead owner): link it and mark it won automatically.
   - Different owner: link it, mark it won, and raise an **ownership conflict** in the SPV/CSO dispute queue, with both timelines side by side. This is the evidence for the double-chat bonus split (`sales_bonus_double_chat`).
3. **Nightly reconciliation:** compares ACC closings of the last 45 days with CRM links and lists unlinked or mismatched items on the integration health page.

## 7. Legacy `sales_prospek` migration

| Step | What | When |
|---|---|---|
| 1 | One-time import from `sales_prospek`, `sales_prospek_followup` and `sales_prospek_status` (through the existing API Publik `prospek` dataset or a read-only DB export run by IT) | End of phase 1 |
| 2 | Mapping: `owner_id` → owner; `sumber` → sumber/kanal (`crm` stays `crm`; `NULL` → `lainnya`); `kategori` → temperature; `status_closing` **by `sifat`** (proses → open stage by follow-up evidence, closing → won, gagal → lost with reason "Migrasi: tidak closing"); `minat_trip` free text → interest note + parsed months where recognisable; `minat_periode` → interest month; follow-ups → activities; `jamaah_id`/`jamaah_trip_id`/`trip_id`/`handover_at` → PMC links; `pmc_prospek_id` kept | — |
| 3 | Dry run with a reconciliation report: counts per owner, status and month must match; unparseable rows listed | Pilot week |
| 4 | **Cut-over day:** PMC `/sales/prospek` shows a banner "Prospek sekarang dikelola di CRM Payung Madinah" with a button, and the create/edit routes are disabled (read-only). Feature flag `PROSPEK_PINDAH_CRM` in PMC `config/features.js` | Rollout |
| 5 | Re-point producers: Sales Agent `buat_prospek` and Halo AI "Jadikan Prospek" call the CRM inbound API ([03](03-leads-contacts.md) LEAD-09/10); the website forms follow in phase 2 | Phase 2 |
| 6 | Re-point consumers: Dashboard CMO Leads/CPL and Laporan Harian "Data Prospek" read the CRM aggregates (I-15) instead of `sales_prospek`; the API Publik `prospek` dataset is marked deprecated | Phase 2 |

## 8. Failure handling

| Failure | Behaviour |
|---|---|
| PMC API down | Capture, activities, tasks and the lead list keep working (CRM-owned). Catalog served from cache with the badge **"Data paket per HH:MM"**. Handover and quotation creation blocked with "PMC sedang tidak bisa dihubungi, coba lagi" and the lead stays in Siap Daftar |
| Webhook missed | Outbox retries; nightly reconciliation (§6.3); manual "Sinkron ulang" per lead for SPV+ |
| Handover not completed | The draft writes nothing to PMC transaction tables; it expires after 7 days. The idempotency key prevents duplicate drafts on retry; the closing save itself is PMC's existing single transaction |
| Schema change in PMC | The integration API is the contract; PMC changes to fields used by `config/crmintegrasi.js` must keep v1 working. A unit test in PMC locks the v1 field list |

## 9. PMC implementation checklist

Following PMC conventions (`CLAUDE.md`, skills `new-module`, `migrasi-db`, `gerbang-akses`, `selesai-fitur`):
- `routes/api.crm.routes.js` (mounted pre-session), `controllers/apicrm.controller.js`, `controllers/apicrm.handler.controller.js`, `config/crmintegrasi.js` (scopes, field whitelist, event names; pure, unit-tested).
- `services/crmwebhook.service.js` + worker; migration for `crm_webhook_outbox`, `crm_handover_draft`, the nullable column `jamaah_trip.crm_lead_ref` (guarded), `crm_lead_harian` (I-15), and an API client row for the CRM.
- Tambah Closing reads `?draft=<token>` to pre-fill, and stamps `crm_lead_ref` on save ([05 §5.3](05-packages-quotation-handover.md#53-pmc-changes)).
- Emit events from the existing single-source places: `Closing.approve/reject/remove`, `JamaahTrip` cancel, pindah sales, `pembayaran` confirm, `recalcPiutang` → lunas, trip save, user save/deactivate.
- Reuse `config/seat.js`, `config/sales.js`, `config/targetclosing.js`, `config/tracktagihan.js`, `config/salesaudit.js`, `config/asalkanal.js`, `config/tripjual.js` and the Sales Agent sellable-trip gate. **Do not copy their logic into the API controller.**
- Register new child tables in `services/dataintegritas.service.js` `REGISTRI`.
- Changelog entry per release (`docs/CHANGELOG/changelog_<bulan>.md`).

## 10. Testing

- **PMC unit:** the field whitelist never contains forbidden columns (`hpp`, `no_ktp`, `no_paspor`, `rekening`); the Trip Layak Jual gate table; webhook signature.
- **PMC e2e:** a handover draft pre-fills Tambah Closing; saving creates jamaah + pendaftaran with the right `marketing_id` and `crm_lead_ref`; an approved closing emits exactly one `closing.approved`; actor permission is enforced (a staff actor cannot hand over another owner's lead).
- **CRM contract tests** against a PMC dev instance (`app-pm-dev` :3901) for every endpoint used.
- **Reconciliation test:** ACC count for a periode is identical in CRM I-12 and the PMC Top 5 page.

## Implementation notes (29 Dec 2026)

- Webhooks sent: `closing.created/approved/rejected/deleted`, `user.logout`. Payload is ids only; the CRM re-reads the closing through the API.
  `payment.*`, `trip.*` and `user.*` are not sent: tagihan is read on view and offers are checked against PMC prices every 5 minutes.
- Reconciliation runs every 5 minutes over `GET /closings?sejak=`, instead of nightly.
- `sales_prospek` import reads `GET /prospek`; follow `npm run impor:prospek` (dry run), then `-- --jalan`. Cut-over of PMC
  `/sales/prospek` (step 4) and re-pointing producers/consumers (steps 5–6) are not done.
