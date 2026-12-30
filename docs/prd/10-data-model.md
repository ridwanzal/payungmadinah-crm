# PRD 10: Data model

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** 0–3
**Technical owner:** IT

> **Rule:** the CRM database holds what the CRM owns (leads and everything around them) plus
> **thin mirrors and references** to PMC. It never copies PMC business data it can ask for.

---

## 1. Conventions

- Database `db_payungmadinah_crm`, `utf8mb4` / `utf8mb4_unicode_ci`, InnoDB, all times `DATETIME` in WIB (`Asia/Jakarta`, matching PMC); "today" from `CURDATE()`.
- Table prefix `crm_`; column names in Bahasa Indonesia where PMC uses them (`nama`, `catatan`, `alasan`), English where it is clearer for technical columns (`created_at`, `updated_at`, `deleted_at`).
- **Foreign keys are allowed inside the CRM DB** (it is new, so idempotent migrations can create them from the start). References to PMC ids are plain `INT` columns named `pmc_*`, never FKs.
- Soft delete (`deleted_at`) on leads, kontak, quotations and templates; hard delete only through the retention job.
- Status columns use `VARCHAR` + a registry table or a pure `config/` registry, not `ENUM`, where admins may add values (the PMC lesson from `sales_prospek_status`, migration 324).
- Money: `BIGINT` rupiah. Phone: `VARCHAR(16)` E.164 (PMC stores `BIGINT` without the leading 0; the API converts).

## 2. Entity overview

```
crm_user (mirror of PMC users) ─┐
crm_branch (mirror)             │ owner / created_by / helper
                                ▼
crm_kontak 1 ──── n crm_lead n ──── 1 crm_stage
   │                 │  ├── n crm_lead_minat_bulan (YYYY-MM)
   │                 │  ├── n crm_lead_anggota ──(pmc_jamaah_id, pmc_jamaah_trip_id)
   │                 │  ├── n crm_lead_trip (pmc_trip_id, peran)
   │                 │  ├── n crm_lead_helper
   │                 │  ├── n crm_lead_owner_log
   │                 │  ├── n crm_activity
   │                 │  ├── n crm_task
   │                 │  ├── n crm_quotation 1 ── n crm_quotation_option
   │                 │  │                    └── n crm_quotation_view
   │                 │  ├── n crm_handover ──(PMC handover draft / closing)
   │                 │  ├── n crm_pmc_link (registration snapshot)
   │                 │  └── n crm_waitlist
   └── referrer of crm_lead (referrer_kontak_id / pmc jamaah)

crm_alasan_gagal · crm_template · crm_aturan_tugas · crm_aturan_penugasan · crm_setting
crm_webhook_inbox · crm_import · crm_notifikasi · crm_push_subscription
crm_minat_snapshot · crm_ringkasan_* · crm_audit · crm_export_log · sessions
```

## 3. CRM tables

### 3.1 Identity mirrors

| Table | Key columns | Notes |
|---|---|---|
| `crm_user` | `id` (= PMC `users.id`, PK), `nama`, `email`, `phone`, `foto_url`, `department_id`, `level_id`, `level_nama`, `level_order` (NULL allowed), `peran` (staff/spv/manager/cso/viewer/qa/admin), `branch_id`, `branch_kota`, `supervisor_id`, `sales_senior`, `aktif`, `acl` JSON, `synced_at` | Upserted at login and by the I-01 sync. `peran` is recomputed, never edited |
| `crm_branch` | `id` (= PMC), `kota`, `provinsi`, `telepon`, `jam_kerja` JSON, `hari_libur` JSON | Working hours for SLA and digests |

### 3.2 Leads

| Table | Key columns | Indexes |
|---|---|---|
| `crm_kontak` | `id`, `phone_e164` (UNIQUE, nullable), `phone2`, `ig_handle`, `tiktok_handle`, `email`, `nama`, `panggilan`, `kota`, `wilayah_kode`, `jenis_kelamin`, `rentang_usia`, `pmc_jamaah_id`, `alumni_batch`, `wa_optin_at`, `opt_out_at`, `opt_out_alasan`, `dianonimkan_at`, timestamps | `(ig_handle)`, `(pmc_jamaah_id)` |
| `crm_lead` | `id`, `kode` UNIQUE (`LD-YYMM-NNNNN`), `kontak_id` FK, `tipe`, `owner_id`, `branch_id` (snapshot), `created_by`, `stage_id` FK, `suhu`, `skor`, `skor_alasan` JSON, `program`, `tier_minat`, `tipe_kamar`, `pax_dewasa`, `pax_anak`, `pax_bayi`, `kota_start`, `budget_min`, `budget_max`, `fleksibel`, `momen`, `rencana_bayar`, `pengambil_keputusan`, `sumber`, `kanal`, `kampanye`, `ad_id`, `adset_id`, `campaign_id`, `utm` JSON, `landing_page`, `inbound_source`, `external_ref`, `referrer_kontak_id`, `referrer_user_id`, `organisasi`, `alasan_gagal_id`, `alasan_gagal_teks`, `ditunda_sampai`, `kontak_pertama_at`, `respon_pertama_at`, `aktivitas_terakhir_at`, `tindak_lanjut_berikut_at`, `menang_at`, `gagal_at`, `pmc_prospek_id`, `lanjutan_dari_lead_id`, `merged_into_id`, `catatan`, `tags` JSON, timestamps, `deleted_at` | `(owner_id, stage_id)`, `(branch_id, stage_id)`, `(kontak_id)`, `(tindak_lanjut_berikut_at)`, `(kontak_pertama_at)`, `(sumber, kanal)`, UNIQUE `(inbound_source, external_ref)` |
| `crm_lead_minat_bulan` | `lead_id`, `periode` CHAR(7) | PK `(lead_id, periode)`, index `(periode)`. Drives Analisa Minat Bulan |
| `crm_lead_anggota` | `id`, `lead_id`, `nama`, `hubungan`, `phone_e164`, `tipe_kamar`, `tier`, `pmc_jamaah_id`, `pmc_jamaah_trip_id`, `status` (calon/didaftarkan/batal) | `(lead_id)` |
| `crm_lead_trip` | `lead_id`, `pmc_trip_id`, `peran` (diminati/ditawarkan/dipilih), `created_at` | PK `(lead_id, pmc_trip_id, peran)`, `(pmc_trip_id)` |
| `crm_lead_helper` | `lead_id`, `user_id`, `alasan`, `created_at` | PK `(lead_id, user_id)` |
| `crm_lead_owner_log` | `id`, `lead_id`, `dari_user_id`, `ke_user_id`, `sumber` (manual/klaim/penugasan/pmc_pindah_sales/nonaktif/sengketa), `alasan`, `oleh`, `created_at` | `(lead_id)` |
| `crm_sengketa` | `id`, `lead_id`, `jenis` (minta_alih/konflik_pmc), `pemohon_id`, `status` (terbuka/diputus), `keputusan` (tetap/alih/pemilik_plus_pembantu), `diputus_oleh`, `diputus_at`, `catatan` | Dispute queue |
| `crm_stage` | `id`, `kode` UNIQUE, `label`, `sifat` (buka/menang/tunda/gagal), `urutan`, `warna`, `wajib` JSON, `langkah_bawaan` JSON, `aktif`, `bawaan` | Invariants in `config/tahap.js` |
| `crm_alasan_gagal` | `id`, `kode`, `label`, `butuh_teks`, `urutan`, `aktif` | |

### 3.3 Work

| Table | Key columns | Indexes |
|---|---|---|
| `crm_activity` | `id`, `lead_id`, `jenis` (chat_wa/telepon/kunjungan/penawaran/brosur/video_call/catatan/sistem/pmc/haloai), `arah` (masuk/keluar/-), `hasil`, `isi` (TEXT, trimmed by retention), `tags` JSON, `terjadi_at`, `sumber` (manual/tempel/impor/sistem/webhook/haloai), `external_id`, `created_by`, `created_at` | `(lead_id, terjadi_at)`, UNIQUE `(sumber, external_id)` |
| `crm_task` | `id`, `lead_id`, `owner_id`, `jenis`, `judul`, `jatuh_tempo_at`, `hanya_tanggal`, `utama` (primary flag), `status` (terbuka/selesai/dibatalkan/terlewat), `aturan_kode`, `kunci_idempoten` UNIQUE, `selesai_at`, `created_by`, timestamps | `(owner_id, status, jatuh_tempo_at)`, `(lead_id, status)` |
| `crm_aturan_tugas` | `kode`, `pemicu` (event/jadwal), `kondisi` JSON, `offset`, `template_kode`, `aktif` | After-sales and cadence rules |
| `crm_aturan_penugasan` | `id`, `urutan`, `jenis` (referral/pemilik_lama/kota_cabang/beban_minimum), `parameter` JSON, `aktif` | Phase 2 |

### 3.4 Sales documents & PMC links

| Table | Key columns | Notes |
|---|---|---|
| `crm_quotation` | `id`, `lead_id`, `versi`, `token_hash` UNIQUE, `status`, `berlaku_sampai`, `syarat` TEXT, `total_min`, `total_max`, `dikirim_at`, `diganti_oleh_id`, `created_by`, timestamps | |
| `crm_quotation_option` | `id`, `quotation_id`, `pmc_trip_id`, `tier`, `tipe_kamar`, `pax` JSON, `harga_per_pax`, `harga_sumber_updated_at`, `addons` JSON, `diskon_ref`, `subtotal`, `berubah_flag` | Price snapshot from PMC |
| `crm_quotation_view` | `id`, `quotation_id`, `dilihat_at`, `ua_ringkas` | No IP after 30 days |
| `crm_handover` | `id`, `lead_id`, `kunci_idempoten` UNIQUE, `payload` JSON, `pmc_draft_id`, `status` (draf/dibuka/closing_dibuat/acc/ditolak/kedaluwarsa), `pmc_closing_kode`, `galat`, `oleh`, timestamps | |
| `crm_pmc_link` | `lead_id`, `pmc_jamaah_trip_id`, `pmc_jamaah_id`, `pmc_closing_kode`, `approval_status`, `posisi_tagihan`, `sisa`, `jatuh_tempo`, `kurang_dokumen` JSON, `tanggal_berangkat`, `fase`, `synced_at` | PK `(lead_id, pmc_jamaah_trip_id)`. Snapshot for lists; detail reads live from I-10 |
| `crm_waitlist` | `id`, `lead_id`, `pmc_trip_id`, `pax`, `urutan`, `status`, timestamps | Phase 2 |

### 3.5 Communication, integration, system

| Table | Purpose |
|---|---|
| `crm_template` | WA templates: `kode`, `nama`, `tujuan`, `isi`, `variabel` JSON, `pemilik_id` (NULL = shared), `aktif`, `dipakai` count |
| `crm_webhook_inbox` | `event_id` UNIQUE, `jenis`, `payload`, `diterima_at`, `diproses_at`, `galat` |
| `crm_import` | Import batches: file name, type, counts (baru/gabung/lewati), `dibatalkan_at`, `oleh` |
| `crm_notifikasi`, `crm_push_subscription` | Bell items (one summary per person, anti-duplicate key) and Web Push endpoints |
| `crm_minat_snapshot` | Weekly: `tanggal`, `periode`, `branch_id`, `lead`, `pax`, `panas`, `siap_daftar`, `acc`, `kursi_sisa` |
| `crm_ringkasan_*` | 15-minute summary tables for heavy reports |
| `crm_setting` | Key-value settings (ownership window, SLA, quiet hours, thresholds, DP text, Islamic period table) |
| `crm_audit`, `crm_export_log`, `crm_ungkap_log` | Audit trail, exports, masked-data reveals |
| `sessions` | `express-mysql-session` store |

## 4. PMC-side additions (in `payungmadinah-app-internal`)

All via new numbered, idempotent migrations with column/table guards, registered in
`services/dataintegritas.service.js` `REGISTRI`.

| Table / column | Purpose | PRD |
|---|---|---|
| `sso_klien`, `sso_kode`, `sso_token`, `sso_log`, `sso_logout_outbox` | Identity provider | [01 §9](01-sso-identity-access.md#9-data-model) |
| `crm_webhook_outbox` | Transactional event outbox | [02 §5](02-pmc-integration.md#5-webhooks-pmc--crm) |
| `crm_handover_draft` | Pre-fill for Tambah Closing | [05 §5.3](05-packages-quotation-handover.md#53-pmc-changes) |
| `jamaah_trip.crm_lead_ref` (nullable VARCHAR) | Link from registration to CRM lead | [05 §5.3](05-packages-quotation-handover.md#53-pmc-changes) |
| `crm_lead_harian` | Lead aggregates for Dashboard CMO and Leads/CPL | [08 §7](08-analytics-reports.md#7-marketing-lead-stats--attribution) |
| `sales_daily_report` + `sumber_isian` per field (JSON or a side table) | Marks fields pre-filled by the CRM | [08 §6](08-analytics-reports.md#6-daily-report-auto-fill) |
| ACL feature `crm` (`view`, `detail`) in `config/acl.js` | Access for non-sales roles | [01 §6](01-sso-identity-access.md#6-roles-and-permissions) |
| API client row for the CRM (`crm:*` scopes) | Integration key | [02 §4](02-pmc-integration.md#4-integration-api-pmc--served-to-the-crm) |

## 5. Migration of legacy data

See [02 §7](02-pmc-integration.md#7-legacy-sales_prospek-migration). Imported leads keep
`pmc_prospek_id`; activities from `sales_prospek_followup` keep `external_id = 'spf:<id>'`, so a
re-run is idempotent.

## 6. Data volume estimates (3 years)

| Table | Rows |
|---|---|
| `crm_kontak` | ~150k |
| `crm_lead` | ~200k |
| `crm_activity` | ~3M (chat import is the main driver; bodies trimmed after 12 months) |
| `crm_task` | ~1M |
| `crm_audit` | ~5M (partition by year or archive after 24 months) |
