# PRD 09: Non-functional requirements, security & operations

**Status:** Draft v1.0 · **Date:** 21 Dec 2026 · **Phase:** all
**Technical owner:** IT

> **Rule:** build it the way PMC is built (same stack, conventions and design language) so a
> 1.5-person team can run both, but hold the CRM to a stricter security baseline from day one.

---

## 1. Technology stack (D-07)

| Layer | Choice | Reason |
|---|---|---|
| Runtime | **Node.js 22 LTS** (Volta-pinned, same as PMC) | One runtime on the server and in CI |
| Web | **Express** + **Handlebars (hbs)** server-rendered MVC | Same patterns as PMC: `routes/*.routes.js` → `controllers/*.controller.js` (reads) and `*.handler.controller.js` (mutations) → `models/*.model.js` (all SQL) |
| UI | **Tailwind v4** (CSS-first, `tailwindcss` binary) + **Alpine.js** + **Lucide** | The PMC design system and `pm-*` component classes can be shared |
| DB | **MariaDB 10.4** (production) / MySQL 5.7+, database `db_payungmadinah_crm`, its own DB user | Same server as PMC, isolated by database and grants |
| Migrations | `migrations/NNN_name.sql`, idempotent, `schema_migrations` table, `npm run migrate` | PMC convention; no seed data in migrations (dev seed separate) |
| Sessions | `express-session` + MySQL store in the CRM DB | |
| Policies | Pure modules in `config/*.js` (role, scope, definitions, ownership, cadence, parser), unit-tested | PMC pattern: rules live in one registry |
| Process | PM2 `crm-pm`, **1 instance, fork mode** (cron jobs run in-process), port **3910**; dev `crm-pm-dev` :3911 | Same as PMC `app-pm` |
| Proxy / TLS | Apache vhost `crm.payungmadinah.id` (`deploy/pasang-vhost.sh`), Let's Encrypt | |

Not chosen: SPA frameworks (Next.js, React) or a different DB. They would give the team a
second stack to maintain with no user benefit at this size.

## 2. UI & UX

| ID | Requirement | Pri |
|---|---|---|
| NFR-01 | Follow PMC `docs/claude/ui-spec.md`: gold/ink palette (cream + gold on phones), Google Sans, `rounded-2xl` cards, `rounded-xl` inputs and buttons, one `pm-btn-gold` primary per screen, semantic badges (emerald success, amber pending, rose error, sky info, violet escalation), Lucide icons and no emoji in the UI | P0 |
| NFR-02 | **Mobile-first:** designed at 360 px first. Bottom navigation on phones: **Hari Ini · Lead · (+) Tambah · Paket · Saya**; sidebar on desktop. Forms become bottom sheets; tapping the backdrop does not close a form | P0 |
| NFR-03 | **PWA:** installable as "CRM PM" (manifest, icons, service worker for the shell only; data pages are network-first, and the cache never serves another user's data after logout) | P0 |
| NFR-04 | All UI copy in **Bahasa Indonesia**, short and polite; dates `id-ID` and WIB (`Asia/Jakarta`), "today" from the DB; money `Rp 32.900.000` | P0 |
| NFR-05 | Every screen has designed **empty, loading, error and "PMC sedang tidak bisa dihubungi"** states | P0 |
| NFR-06 | Accessibility basics: 4.5:1 contrast in both palettes, 44 px touch targets, labelled inputs, keyboard use on desktop (`N` = Tambah Cepat, `/` = search) | P1 |
| NFR-07 | In-app **Panduan** (short how-to cards per screen) and an "Apa yang baru" page fed from the changelog, as in PMC | P1 |

## 3. Performance & capacity

| Metric | Target |
|---|---|
| Hari Ini page, p95 server time / full load on 4G | ≤ 300 ms / ≤ 1.5 s |
| Tambah Cepat save, p95 | ≤ 500 ms |
| Lead search (name/phone) on 200k leads, p95 | ≤ 500 ms |
| Reports (summary tables), p95 | ≤ 1 s |
| SSO round trip with a PMC session, p95 | ≤ 2 s |
| Capacity plan (3 years) | 100 users, 200k leads, 3M activities, 1M tasks |
| Current scale (dev DB snapshot) | ~31 active sales users; ~130–200 ACC closings / ~350–560 pax per month (Jul–Dec 2026) |

## 4. Availability & resilience

- **Availability:** 99.5 % during 07:00–22:00 WIB; planned maintenance outside those hours with a banner 24 h ahead.
- **Degradation:** when PMC is unreachable, the CRM keeps working for capture, follow-up and lists; the catalog is served from cache with a timestamp; handover and quotation creation are paused ([02 §8](02-pmc-integration.md#8-failure-handling)).
- **Jobs:** cron jobs (digests, cadences, snapshots, retention, reconciliation) are idempotent and record their last run on the health page.

## 5. Security

| ID | Requirement | Pri |
|---|---|---|
| SEC-01 | HTTPS only, HSTS, secure cookies; `trust proxy` set correctly behind nginx | P0 |
| SEC-02 | **No hard-coded secrets or fallbacks.** The app refuses to start when `SESSION_SECRET`, `SSO_CLIENT_SECRET`, `PMC_API_KEY` or `PMC_WEBHOOK_SECRET` is missing | P0 |
| SEC-03 | CSRF tokens on all state-changing requests; `SameSite=Lax` cookies; POST for every mutation, including logout | P0 |
| SEC-04 | Security headers (CSP with nonces for inline Alpine data islands, `X-Frame-Options: DENY`, `Referrer-Policy: strict-origin-when-cross-origin`, `Permissions-Policy`) | P0 |
| SEC-05 | Parameterised SQL only (`?` placeholders, as in PMC); rich text sanitised; uploads (imports, chat exports) parsed in memory or in a private temp folder, never served from `public/` | P0 |
| SEC-06 | **Authorization on every query:** scope clauses come from one function (`config/lingkup.js`), applied in the model layer; tests assert a staff user cannot read another owner's lead by id, export, search or API | P0 |
| SEC-07 | Rate limits: inbound API per key, quotation page per IP, search per user | P0 |
| SEC-08 | Least privilege: the CRM DB user has no grants on the PMC DB; the PMC API key for the CRM only has `crm:*` scopes | P0 |
| SEC-09 | Dependency audit in CI (`npm audit --omit=dev` must have no high/critical), lockfile committed | P1 |
| SEC-10 | Annual external pentest or a review against PMC's `SECURITY_HOLE_ANALYSIS.md` checklist before go-live | P1 |

## 6. Privacy & UU PDP (Law No. 27 of 2022)

| ID | Requirement | Pri |
|---|---|---|
| PDP-01 | Payung Madinah is the **data controller**. Halo AI, Mekari Qontak and Meta are processors or independent controllers; their data processing terms are on file (Legal/IT) | P0 |
| PDP-02 | **Minimisation:** no identity documents, bank accounts or health details in the CRM ([03](03-leads-contacts.md) LEAD-60) | P0 |
| PDP-03 | **Lawful basis** recorded per lead source (responding to an inquiry; opt-in for broadcasts) | P0 |
| PDP-04 | **Access control and masking** by role; reveal and export actions logged | P0 |
| PDP-05 | **Retention:** anonymise lost and dormant leads after 24 months; chat bodies trimmed after 12 months; session and audit logs kept per §7 | P1 |
| PDP-06 | **Data subject rights:** access, correction and deletion requests handled by the CSO/IT through an admin action with a log | P1 |
| PDP-07 | **Breach procedure:** detect → contain → notify affected people and the authority **within 3 × 24 hours** as the law requires; runbook in `docs/runbook/insiden-data.md` | P0 |
| PDP-08 | A short privacy notice line in quotation pages and website forms that feed the CRM | P1 |

## 7. Audit logging

- `crm_audit`: every create, update and delete on leads, kontak, tasks, quotations, stages, templates, settings and ownership (who, when, what changed, before/after for key fields, IP, user agent). Append-only; kept **24 months**.
- `crm_export_log`, the masking reveal log, `sso_log` (PMC) and the webhook inbox/outbox together give the full trail.
- IT can view the audit log; the CSO can view audit entries for sales data.

## 8. Backup & recovery

- Daily compressed dump of `db_payungmadinah_crm` (reuse PMC's backup script approach and `BACKUP_*` settings), kept **2 months**, mirrored off the repo directory; weekly copy off-server.
- **RPO ≤ 24 h** in phase 1 (consider binlog-based ≤ 1 h in phase 2). **RTO ≤ 4 h.**
- Monthly restore test into a scratch database, recorded on the health page.

## 9. Observability

- Structured request log (no tokens or phone numbers in URLs or logs), error log with stack traces, slow query log (> 500 ms).
- **Health page** (IT, CSO): SSO status, PMC API latency and error rate, webhook inbox lag, outbox dead letters, last run of each job, reconciliation differences.
- Alerts to IT via PMC's existing Telegram channel: app down, SSO failures > 5 % in 10 min, webhook lag > 15 min, reconciliation difference ≠ 0.

## 10. Quality gates & testing

| Gate | Rule |
|---|---|
| Unit tests | `npm test` (Node test runner), required for every `config/*.js` policy, the parsers and the definitions |
| E2E | Playwright suites per feature (`npm run test:e2e:<fitur>`) against CRM dev + PMC dev |
| Lint | ESLint, 0 errors |
| CI | GitHub Actions: install, lint, unit, build CSS; e2e nightly |
| Pre-push | Changelog entry required for code changes, the same as PMC's `pre-push` rule |
| Contract | CRM ↔ PMC contract tests for every I-xx endpoint used ([02 §10](02-pmc-integration.md#10-testing)) |

## 11. Deployment & release

- GitHub Actions → SSH → `git pull` → `npm ci` → `npm run migrate` → `npm run tw:build` → `pm2 restart crm-pm`, the same as PMC's deploy.
- Feature flags in `config/features.js` for each phase feature; PMC side flags `SSO_AKTIF` and `PROSPEK_PINDAH_CRM`.
- Version derived from the monthly changelog (`docs/CHANGELOG/changelog_<bulan>.md`), shown in the footer and on "Apa yang baru".

## 12. Rollout, training & support

| Step | Detail |
|---|---|
| Champions | One champion per branch (Jakarta, Bandung, Palembang), trained first; collects feedback |
| Training | 45-minute hands-on session per branch, using the admins' own phones and real leads; a one-page cheat sheet ("3 ketukan untuk mencatat") |
| Pilot | Admin CS Jakarta → Jakarta sales (2 weeks), alongside the daily report |
| Adoption tracking | Daily: active users, capture rate, leads without a next step; reviewed by the CSO in the weekly sales meeting |
| Support | In-app "Laporkan masalah" (screenshot + context) → PMC bug report module or GitHub issue; response in 1 working day |
| Cut-over | PMC prospek read-only when the [00 §9](00-overview.md#9-release-plan) criteria are met |

## 13. Open questions

| # | Question | Default |
|---|---|---|
| N1 | Separate staging server, or the same VPS with `crm-pm-dev`? | Same VPS, separate DB `db_payungmadinah_crm_dev` |
| N2 | Does Payung Madinah need a formal Data Protection Officer under UU PDP (large-scale processing)? | Legal to assess; IT acts as contact in the meantime |
| N3 | Off-server backup destination | Same as PMC's mirror plan |
