# PRD 05: Packages, quotations & booking handover

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 1 (catalog, matching, quotation, handover), 2 (demand alerts, waitlist, discount request)
**Product owner:** CSO · **Technical owner:** IT · **Touches PMC:** yes (I-05/06/07, I-09, Tambah Closing pre-fill)

> **Rule:** the CRM only offers what PMC says is sellable, at PMC's published price, and the
> closing itself is still made in PMC (D-04).

---

## 1. Summary

Sales admins answer the same questions all day: which trips leave in March, how much is a
quad, are there seats, what is the itinerary. Today they open PMC, the website and old flyers
to find out. The CRM puts the **live sellable catalog** next to the lead, matches trips to the
lead's interest, builds a **quotation link** the customer can open on a phone, and hands the
booking to PMC's Tambah Closing with the data already filled in.

## 2. Package catalog ("Paket")

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PKG-01 | Catalog from PMC `GET /trips?layak_jual=1` ([02 §4.3](02-pmc-integration.md#43-trip-layak-jual-gate-single-definition)), cached 5 min, invalidated by `trip.*` webhooks. Badge **"Data paket per HH:MM"** when served from a stale cache | P0 | 1 |
| PKG-02 | Card per trip: name, program (e.g. Umroh Plus Turki), departure and return dates, duration, airline, `kota_start` (CGK Jakarta / BDO Bandung / SBM Palembang), Makkah and Madinah hotels (+ plus-destination hotels), **lowest `harga_publish`**, seats left with an urgency badge (**"Sisa 8 kursi"** at ≤ 10, **"Hampir penuh"** at ≤ 5), `status_penjualan` badge | P0 | 1 |
| PKG-03 | Filters: month, `kota_start`, program, price range, tier, "masih ada kursi untuk N pax" | P0 | 1 |
| PKG-04 | Trip detail: the price table **tier × room type** (quad / triple / double; `harga_publish` only, **never HPP**), hotels, flight summary, itinerary (PMC `CogsItinerary`), flyers (share as image to WhatsApp, download), and "Lead yang tertarik" (my leads with this trip or this month) | P0 | 1 |
| PKG-05 | **Month view** "Kalender Keberangkatan": months × trips with seats left; the same month axis as Analisa Minat Bulan ([08](08-analytics-reports.md)) | P1 | 1 |
| PKG-06 | Non-sellable trips (full, closed, draft) can be shown with "Tampilkan yang tidak dijual" as read-only context; they cannot be quoted or handed over | P1 | 1 |

## 3. Matching, demand alerts & waitlist

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| PKG-10 | **Trip cocok** on each lead: sellable trips in the lead's minat months (± 1 month when `fleksibel`), with enough seats for the pax, from the lead's `kota_start` first, within budget when given. Each with a reason ("Maret · dari SBM · kuad Rp 32,9 jt · sisa 12") | P0 | 1 |
| PKG-11 | Lead list filter "trip cocok tersedia" and a count chip on rows | P1 | 1 |
| PKG-12 | **Demand-match alerts:** on `trip.created` (a trip becomes sellable) or a price drop, find open and Ditunda leads whose minat month matches. Each owner gets **one** summary in Hari Ini › Peluang: "Trip baru Maret 2027 dari CGK, 5 lead Anda berminat". There is a bulk action to open each lead with the "Trip baru dibuka" template | P0 | 2 |
| PKG-13 | **Seats-low alert:** on `trip.seat_low`, notify owners of leads in Penawaran or Pertimbangan offered that trip: "Sisa 6 kursi, kabari Bu Siti" | P1 | 2 |
| PKG-14 | **Waitlist:** a lead can join the waitlist of a full trip (pax count). When seats are released (pindah or batal → `trip.updated`), waitlisted owners are notified in waitlist order | P2 | 2 |

## 4. Quotation ("Penawaran")

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| QUO-01 | Create a quotation from a lead with **1–3 trip options**. Per option: trip, tier, room type, pax breakdown (dewasa / anak / bayi), price per pax from PMC `harga_publish` (snapshot with the PMC `updated_at`), optional add-ons (from PMC add-on codes, priced as in PMC), and a total | P0 | 1 |
| QUO-02 | **Pricing integrity:** the admin cannot type a price below `harga_publish`. A lower price needs a discount request: phase 1 links to PMC Pengajuan Diskon; phase 2 sends it via I-16 and shows its status on the quotation. Child pricing uses the PMC tier when one exists; otherwise it is a manual line that requires a note and is marked "perlu konfirmasi" | P0 | 1 |
| QUO-03 | Payment terms block from a CSO-managed setting (e.g. DP amount per pax, pelunasan deadline H-x before departure, bank instructions **not** included; payment goes through official kwitansi/Portal Jamaah). Validity date (default 3 days or until seats run out) | P0 | 1 |
| QUO-04 | **Output:** a mobile web page `crm.payungmadinah.id/p/<token>` (no login; 128-bit token; expires at validity + 30 days; `noindex`) styled in the PMC gold/ink palette. It shows the options, hotels, itinerary summary, flyer, terms, and a **"Tanya Admin {nama}"** WhatsApp button. Also downloadable as PDF. The lead's phone and personal data are **not** shown on the page beyond the greeting name | P0 | 1 |
| QUO-05 | **Send** via WhatsApp: the template "Kirim penawaran" with `{link_penawaran}` pre-filled ([07](07-communication-whatsapp.md)); sending logs an activity and moves the lead to Penawaran | P0 | 1 |
| QUO-06 | **Tracking:** opens are recorded (first open, count; no IP stored beyond 30 days). An open bumps the score (phase 2) and shows "Dilihat 2× · terakhir 19.40" on the lead | P1 | 1 |
| QUO-07 | **Status:** draf · terkirim · dilihat · diterima (set by the admin) · kedaluwarsa · diganti (a newer version). Versions are kept | P0 | 1 |
| QUO-08 | **Price change guard:** when PMC changes a quoted trip's price or the trip stops being sellable, the quotation shows **"Harga/ketersediaan berubah"** and the owner gets a Kabar PMC item | P0 | 1 |

## 5. Booking handover ("Daftarkan ke PMC")

### 5.1 Design

The closing stays in PMC (D-04) because PMC's Tambah Closing holds the mandatory per-jamaah
fields (KTP, address, bank, outfit size, data order, family links), the seat checks and the
approval chain. The CRM's job is to **carry the lead's data into that form** and to **link the
result back**.

**Chosen mechanism: a handover draft, not pre-created rows.**
1. The CRM calls PMC `POST /api/crm/v1/handover` (I-09) with the lead and members.
2. PMC validates (actor may sell, trip sellable, seats ≥ pax), stores a **handover draft** (`crm_handover_draft`), and returns a one-time `lanjut_url` (10 min, bound to the same user's PMC session).
3. The CRM opens `lanjut_url`. PMC's **Tambah Closing** opens with the trip, members (names, phones, relationships, room type, tier) and `asal_closing` (mapped from the lead's sumber/kanal) pre-filled.
4. The admin completes the PMC-only fields and saves. PMC's **normal closing path** creates jamaah, jamaah_trip and trip_closing, and stores `crm_lead_ref` on each new `jamaah_trip`.
5. PMC emits `closing.created` with `crm_lead_ref` → the CRM moves the lead to **Terdaftar · Menunggu ACC** → `closing.approved` → **ACC**.

*Considered and rejected:* reusing PMC `Prospek.handover()`, which creates jamaah + jamaah_trip
with `closing_id = NULL` before any closing exists. It reuses existing code, but it leaves hanging
registrations when the admin never finishes the closing, and it splits one booking over two
screens. The draft approach keeps the single, already-guarded closing path.

### 5.2 Requirements

| ID | Requirement | Pri | Phase |
|---|---|---|---|
| HO-01 | The **"Daftarkan ke PMC"** button is available in Siap Daftar for the owner (and SPV region / Manager / CSO on their behalf). Preconditions are checked with clear messages: trip chosen and still sellable; each member has a full name (as on KTP) and the room type/tier; PIC phone present | P0 | 1 |
| HO-02 | Handover request payload: `lead_ref`, `idempotency_key`, actor, owner, `trip_id`, members `[{nama, phone?, hubungan, tipe_kamar, tier, jamaah_id_existing?}]`, `asal_closing` (mapped from sumber/kanal per the PMC registry), `quotation_ref`, the agreed price snapshot, note | P0 | 1 |
| HO-03 | **Existing jamaah / alumni:** members matched by PMC (phone lookup) are passed as `jamaah_id_existing` so PMC does not create duplicate jamaah | P0 | 1 |
| HO-04 | **Partial group booking:** the admin selects which members book now; the remaining members move to a new linked lead ("Lanjutan dari LD-…") in Pertimbangan, same owner | P1 | 1 |
| HO-05 | Draft not completed within **24 h** → task "Selesaikan closing di PMC" for the owner. Drafts expire after 7 days (logged; nothing is written to PMC transaction tables) | P0 | 1 |
| HO-06 | `closing.rejected` → the lead returns to Siap Daftar with the rejection reason and a task "Perbaiki closing" | P0 | 1 |
| HO-07 | Closings made in PMC **without** a CRM handover are auto-linked by phone ([02 §6](02-pmc-integration.md#6-matching-crm-leads-to-pmc-records)) | P0 | 1 |
| HO-08 | Phase 3 option (open question Q3): the CRM creates the closing directly through the API once PMC's closing form is stable. Requires the full mandatory field set and document uploads in the CRM | P2 | 3+ |

### 5.3 PMC changes

- `crm_handover_draft` table (id, token hash, lead_ref, actor_id, owner_id, trip_id, payload JSON, expires_at, dipakai_at, closing_id).
- Tambah Closing reads `?draft=<token>` and pre-fills the form; on save it sets `jamaah_trip.crm_lead_ref` (new nullable column, guarded migration) and attaches the event payload.
- `closing.created/approved/rejected` events include `crm_lead_ref` per registration.

## 6. Data (CRM)

`crm_quotation`, `crm_quotation_option`, `crm_quotation_view`, `crm_handover` (lead, idempotency key,
request, response, PMC draft id, status: draf / dibuka / closing_dibuat / acc / ditolak / kedaluwarsa),
`crm_waitlist`, `crm_lead_trip`. See [10](10-data-model.md).

## 7. Testing

- **Unit:** trip matching (month ± flex, seats ≥ pax, kota_start ordering, budget); quotation total calculator; price-floor validation; sumber/kanal → `asal_closing` mapping table.
- **E2E (CRM + PMC dev):** a quotation link opens on a phone without login; handover → PMC Tambah Closing is pre-filled → save → the lead is Terdaftar · Menunggu ACC → approve → ACC; rejection returns the lead with a task; a price change flags the quotation; an expired `lanjut_url` is refused.

## 8. Open questions

| # | Question | Default |
|---|---|---|
| K1 | Standard DP amount and pelunasan deadline per program | CSO/Finance to provide; shown as text from settings |
| K2 | Child pricing rules where PMC has no tier | Manual line marked "perlu konfirmasi" |
| K3 | Quotation validity default | 3 days |
| K4 | May the quotation page show the admin's WhatsApp number or only the branch number? | Admin's work number from PMC `nomor_handphone` |

## Implementation notes (29 Dec 2026)

- Only the **lead owner** can use "Daftarkan ke PMC": PMC records the closing under the signed-in user, so a manager doing it would take the closing.
- Quotations use one table, `crm_penawaran` (options as a JSON price snapshot). PDF is the browser's print-to-PDF.
- Infant price comes from the trip's infant tier; when PMC has none, the page says it follows and leaves it out of the total.
- Not built: demand alerts, waitlist, discount request (phase 2).
