# PRD 01: SSO, identity & access

**Status:** v1.1, implemented 29 Dec 2026 (see "Implementation notes") · **Date:** 21 Dec 2026 · **Phase:** 0 (Fondasi)
**Product owner:** CSO · **Technical owner:** IT · **Touches PMC:** yes (new SSO module)

> **Rule:** sales staff sign in **once, at PMC**. The CRM opens without another password, shows
> exactly what PMC's role rules allow, and loses access within a minute of the account being
> deactivated in PMC.

---

## 1. Summary

PMC becomes an **OpenID Connect identity provider (IdP)** for its first-party apps, and the CRM is
the first client. The flow is the standard authorization code flow with PKCE, a confidential client
and automatic approval (no consent screen) for first-party clients. A user with an active PMC
session is redirected straight into the CRM in about a second. A user without one sees the normal
PMC login, including its rate limiting and email 2FA, and is returned to the page they asked for.

PMC already runs an OAuth 2.1 authorization server for the "Konektor AI" (MCP) feature. The SSO
module reuses its proven parts as a **separate module with its own policy**, because the MCP policy
is CEO-only and switched off by default.

## 2. Goals & non-goals

| # | Goal | Measure |
|---|---|---|
| G1 | No second credential | 0 password fields in the CRM |
| G2 | Seamless entry | With an active PMC session, "Buka CRM" → CRM page in **≤ 2 s** p95, with no prompt |
| G3 | Same identity, same roles | CRM role and scope derived from PMC `users`, `levels` and `branches` using the same rules as `config/sales.js` |
| G4 | Fast revocation | Deactivated, resigning or force-logged-out users lose CRM access in **≤ 60 s** |
| G5 | Reusable | The same IdP can later serve other first-party apps (Umroh Mandiri admin, Portal TL web) without redesign |

**Non-goals:** social login for staff; CRM-local accounts; sharing PMC's session cookie across
subdomains; customer (jamaah) login.

## 3. Current state in PMC (what we build on)

| Area | Today | Reference |
|---|---|---|
| Login | `credential` (username) **or email or phone** + bcrypt; rejects `status != 1` and `is_resigning = 1`; identical message for unknown user and wrong password | `models/auth.model.js:45-65`, `services/auth.service.js:39-56` |
| Brute force | Per account 5 / 15 min, per IP 20 / 15 min, escalating lock | `config/loginlaju.js` |
| 2FA | Optional 6-digit email code (`login_2fa_email` setting, per-user opt-out) | `config/login2fa.js` |
| Session | `express-session` + MySQL store, **30-day non-rolling, host-only cookie** on `app.payungmadinah.id`, `sameSite=lax` | `app.js:365-380` |
| Long-session guard | Re-reads the user row every 60 s. Inactive or resigning → logout; role, department, branch or credential change → re-login | `middleware/sessionReauth.js`, `services/sessionreauth.service.js:93-129` |
| `?next=` | Same-site paths only (`nextAman`), so external return URLs are rejected | `controllers/auth.controller.js:36-44` |
| OAuth server (MCP) | Auth code + PKCE S256, dynamic client registration, hashed codes and tokens, 1 h access, 60-day rotating refresh, redirect-host allowlist. **CEO/system only**, `MCP_AKTIF` switch, **no `id_token`, no userinfo**, owns `/.well-known/openid-configuration` | `routes/mcp.routes.js`, `config/mcpgpt.js`, `services/mcpgpt.service.js`, migration 550 |
| Impersonation | "Lihat sebagai" swaps `req.session.user` and keeps `req.session.impersonator` | `middleware/impersonation.js` |
| Kill switch | IT force logout deletes session rows by user id | `models/usersession.model.js:368` |

## 4. Decision & options considered

**Decision (D-02):** OIDC authorization code + PKCE with PMC as the IdP. The SSO module is a new
module in PMC, cloned from the MCP OAuth code paths.

| Option | Verdict | Why |
|---|---|---|
| **A. OIDC code flow, PMC as IdP** | **Chosen** | Standard and auditable; reuses PMC login, 2FA and rate limiting for free; works for direct visits and deep links; serves future apps |
| B. Signed one-time hand-off link from a PMC "Buka CRM" button | Rejected as the main path | Simpler at first, but direct visits to the CRM still need a redirect back to PMC, which grows into option A; tokens in URLs leak through logs and referrers |
| C. Shared parent-domain cookie (`.payungmadinah.id`) and shared session store | Rejected | Requires changing PMC's cookie domain (logs everyone out, leaks the 30-day staff/jamaah cookie to every subdomain), couples the CRM to PMC's session format and secret, and widens CSRF across subdomains |
| D. The CRM checks bcrypt against PMC `users` | Rejected | Not seamless, duplicates rate limiting and 2FA, and puts a second password form in front of staff |

## 5. User flows

### F1: From PMC ("Buka CRM")
1. A sales user in PMC taps **"CRM Payung Madinah"** in the sidebar (or the dashboard card). It is shown only if the SSO policy allows the user.
2. The link opens `https://crm.payungmadinah.id/` (a new tab on desktop, the same tab on a phone).
3. The CRM has no session, so it redirects to `https://app.payungmadinah.id/sso/authorize?...`.
4. PMC sees an active session and allowed policy and approves automatically → `302` to `https://crm.payungmadinah.id/auth/callback?code&state`.
5. The CRM exchanges the code server-to-server, verifies the `id_token`, creates its session and lands on **Hari Ini**.

### F2: Direct visit or bookmark, PMC session active
Same as F1 from step 3. The user sees a brief "Menghubungkan akun PMC…" state only if the round trip takes longer than 600 ms.

### F3: No PMC session
1. The CRM redirects to `/sso/authorize`. PMC stores the pending request in the session (the `mcpPending` pattern) and redirects to `/auth/login?next=/sso/authorize/lanjut`.
2. The PMC login page shows a banner: **"Masuk dengan akun PMC untuk membuka CRM Payung Madinah."**
3. Normal login, plus the email 2FA code if it is on.
4. `/sso/authorize/lanjut` resumes the pending request → callback → the CRM opens the **originally requested CRM URL** (carried in `state`).

### F4: Deep links
A link such as `crm…/lead/LD-2701-00042` from a push notification or a WA message to a colleague
survives login: the CRM keeps the target path in a signed `state` entry (max 2 KB, same-origin
paths only).

### F5: Access denied
A PMC user who is not allowed (for example HR staff without a grant) gets a CRM page reading
**"Akun Anda belum punya akses ke CRM."** It shows who can grant access ("Hak Akses PMC → fitur
CRM") and a link back to PMC. The attempt is logged in `sso_log`.

### F6: Logout and revocation: see [§8](#8-logout-deactivation-and-role-changes).

### F7: Installed CRM PWA on a phone
The PWA keeps its own cookie on `crm.payungmadinah.id`. When the CRM session expires, the silent
round trip to PMC works if the browser has a PMC session. On iOS a standalone PWA has a separate
cookie jar, so the user may need to sign in to PMC once inside the PWA. The PMC login page must
work inside that context (no pop-ups).

## 6. Roles and permissions

### 6.1 Who may enter (PMC-side policy, `config/ssocrm.js`, pure and unit-tested)

Access is allowed when **all** of these hold:
- `users.status = 1` and `is_resigning = 0`;
- the session is not an impersonation session (P0; see AUTH-19);
- and **one of:** `department_id = 9` (Sales); `isSuperadmin(user)` (`services/superadmin.service.js`); or an ACL grant of the new feature **`crm` / action `view`**, through Hak Akses per jabatan, per-person ACL or Cross Functional ACL. This is how the CMO, Product and Finance get access.

### 6.2 CRM role derivation (CRM-side, `config/peran.js`, pure and unit-tested)

The rules mirror PMC `config/sales.js`. **An empty `level_order` is treated as staff (fail narrow):**
`Number(null) === 0` must never read as "highest rank".

| CRM role | Rule (from claims) | Default data scope |
|---|---|---|
| `staff` | dept 9 and `level_order ≥ 5`, or empty | **Own leads** (`owner_id = me`) + leads where I am a helper |
| `spv` | dept 9 and `level_order = 4` | **Region:** leads whose owner's branch city = my branch city (PMC "tim wilayah"). An SPV without a city sees only their own leads |
| `manager` | dept 9 and `level_order = 3` | All |
| `cso` | dept 9 and `level_order ≤ 2` | All, plus settings; lands on Papan Tim |
| `ceo` | dept 3 (Executive Office) and `level_order = 1` | All, **read-only monitoring**; lands on Papan Tim |
| `pantau` | any other dept and `level_order` 1–3 (CTO, CFO, COO, CMO, CHRO, managers) | All, **read-only monitoring**; lands on Papan Tim |
| `pantau_wil` | any other dept and `level_order = 4` (SPV) | **Region:** own branch, **read-only**; without a branch sees nothing |
| `viewer` | ACL `crm:view` without dept 9 (CMO, Product, Finance) | Aggregates for all; lead rows read-only with **masked phone** unless also granted `crm:detail` |
| `qa` | `is_qa = 1` with sales (9) in `qa_access` | Read-only, scope as granted in PMC |
| `admin` | `is_system` (IT) | Settings and integration health; data read-only unless break-glass |

Jakarta has no SPV; its staff report directly to the CSO (`CSO_DIRECT_CITIES`). The role is
recomputed on every login and on every revalidation (§8).

### 6.3 Permission matrix (CRM)

| Action | staff | spv | manager | cso | viewer | qa |
|---|---|---|---|---|---|---|
| Create lead, log activity, create task | ✓ | ✓ | ✓ | ✓ | — | — |
| View leads | own | region | all | all | masked | scoped |
| Edit lead fields / move stage | own | region | all | all | — | — |
| Claim a free lead | ✓ | ✓ | ✓ | ✓ | — | — |
| Request transfer from another owner | ✓ | ✓ | ✓ | ✓ | — | — |
| Reassign / resolve ownership dispute | — | region | all | all | — | — |
| Merge duplicate leads | — | region | all | all | — | — |
| Handover to PMC | own | region | all | all | — | — |
| Create and send quotation | own | region | all | all | — | — |
| Analisa Minat Bulan | own + national totals | region + national | all | all | all | scoped |
| Team dashboards | — | region | all | all | aggregated | scoped |
| Export lists (logged, see [09](09-nfr-security-ops.md)) | own | region | all | all | aggregated only | — |
| Manage stages, lost reasons, templates, ownership window, assignment rules | — | — | propose | ✓ | — | — |
| Integration health, SSO log | — | — | — | view | — | — |

"Proposes" means a change request that the CSO approves.

## 7. Functional requirements

### 7.1 PMC side (identity provider)

| ID | Requirement | Pri |
|---|---|---|
| AUTH-01 | New module: `routes/sso.routes.js`, `controllers/sso.controller.js`, `services/sso.service.js`, `models/sso.model.js`, `config/ssocrm.js`. The public parts (`/sso/token`, `/sso/jwks.json`, discovery) are mounted **before the session middleware**, next to `api.publik` at `app.js:276-281`; the session parts (`/sso/authorize`, `/sso/logout`) are mounted in `routes/index.js` | P0 |
| AUTH-02 | Discovery at **`/sso/.well-known/openid-configuration`** (issuer `https://app.payungmadinah.id/sso`). It must **not** collide with MCP's `/.well-known/openid-configuration` | P0 |
| AUTH-03 | Client registry `sso_klien`: **pre-registered only** (no dynamic registration); `client_id`; `client_secret` stored as a hash; **exact-match** `redirect_uris`; `post_logout_redirect_uris`; `backchannel_logout_uri`; `first_party` flag (auto-approve); allowed scopes; `aktif` | P0 |
| AUTH-04 | `GET /sso/authorize`: requires `response_type=code`, `client_id`, exact `redirect_uri`, `state`, `nonce`, `code_challenge` with **S256 only**, scope `openid profile pmc`. Unknown client or bad redirect → error page, **never redirect**. Not logged in → stash the request and go to the login page (F3). Policy denied → redirect with `error=access_denied` | P0 |
| AUTH-05 | Authorization codes: 256-bit random, stored as SHA-256 hash, **single use, 60 s TTL**, bound to client, redirect URI, PKCE challenge, nonce and user. Reuse of a code revokes the tokens issued from it | P0 |
| AUTH-06 | `POST /sso/token`: `client_secret_basic` + `code_verifier`. Returns an `id_token` (JWT **RS256**, 5 min, `kid` header) and an opaque `access_token` (15 min, hashed in `sso_token`). No refresh token in phase 0 | P0 |
| AUTH-07 | `id_token` claims: `iss`, `aud`, `sub` (= `users.id` as string), `iat`, `exp`, `nonce`, `auth_time`, `sid` (PMC session id hash, for back-channel logout), `name` (`nama_lengkap`), `preferred_username` (`credential`), `email`, `phone_number` (E.164), `picture` (absolute URL to `foto_profile`), and a `pmc` object: `department_id`, `department_name`, `level_id`, `level_name`, `level_order`, `branch_id`, `branch_city`, `subdivisi`, `supervisor_id`, `is_superadmin` (from `isSuperadmin`), `is_system`, `is_qa`, `sales_senior`, `acl` (CRM feature grants only) | P0 |
| AUTH-08 | `GET /sso/userinfo` (Bearer access token) returns the same claims, re-read live from the DB | P1 |
| AUTH-09 | `GET /sso/jwks.json`: public keys with `kid`. Key rotation keeps the previous key published for 24 h. The private key is loaded from a file path in env and never stored in the DB or repo | P0 |
| AUTH-10 | Policy `config/ssocrm.js` (§6.1) is pure and unit-tested; the policy is checked at authorize **and** at token exchange | P0 |
| AUTH-11 | New ACL feature `crm` with actions `view`, `detail` in `config/acl.js`, available in Hak Akses and Cross Functional ACL. `npm run acl:check` passes | P0 |
| AUTH-12 | Sidebar item **"CRM Payung Madinah"** in `views/partials/tw/sidebar.hbs` (Lucide `handshake`), shown only when the policy allows. A dashboard card for sales staff: "Buka CRM: X tindak lanjut hari ini" (count from the CRM API, cached 5 min; the card is hidden if the CRM is unreachable) | P0 |
| AUTH-13 | Login page banner when the login was started by an SSO request (F3) | P1 |
| AUTH-14 | `sso_log`: every authorize, deny, token issue, token failure and logout, with user, client, IP and user agent. Visible on IT's security board. Retention 180 days | P0 |
| AUTH-15 | Rate limit on `/sso/token`: 30/min per client and 10/min per IP for failures | P0 |
| AUTH-16 | Kill switch `SSO_AKTIF` (default **false** until go-live). When off, authorize shows "SSO sedang dinonaktifkan" | P0 |

### 7.2 CRM side (relying party)

| ID | Requirement | Pri |
|---|---|---|
| AUTH-17 | `/auth/login` builds the authorize request (state, nonce, PKCE verifier) and stores it in a short-lived (10 min), signed, httpOnly pre-auth cookie. `/auth/callback` validates `state`, exchanges the code, and verifies the `id_token` (signature through cached JWKS, `iss`, `aud`, `exp` with 60 s skew, `nonce`) | P0 |
| AUTH-18 | On success: upsert the `crm_user` mirror from the claims, derive the role (§6.2), **regenerate the session id**, and set a session cookie that is host-only on `crm.payungmadinah.id`, `Secure`, `HttpOnly`, `SameSite=Lax`, **absolute lifetime 12 h**. Sessions are stored in the CRM DB | P0 |
| AUTH-19 | If the PMC session is impersonating (`req.session.impersonator` set), PMC refuses with `access_denied` and reason `impersonation`. **P2:** allow with an `act` claim; CEO inspection becomes read-only | P0 / P2 |
| AUTH-20 | No local passwords and no "remember me" beyond 12 h | P0 |
| AUTH-21 | CSRF tokens on every state-changing request (PMC relies on an Origin guard; the CRM does better) | P0 |
| AUTH-22 | Revalidation: at most every **60 s** per user (cached), the CRM checks `GET /api/crm/v1/users/:id/status` (see [02](02-pmc-integration.md)). Inactive, resigning or missing → destroy the session. Role-relevant change (`level_id`, `department_id`, `branch_id`, `subdivisi`, `supervisor_id`, `session_reauth_at`) → silent re-login through SSO, so the role is recomputed | P0 |
| AUTH-23 | When PMC is unreachable at revalidation, keep the session until its 12 h expiry, mark the user's status "belum terverifikasi" in the logs, and retry. Login for new sessions shows "PMC sedang tidak bisa dihubungi" | P0 |
| AUTH-24 | Profile chip: name, photo, role badge ("Sales Executive · Bandung") and **"Buka PMC"** (back link) | P1 |

## 8. Logout, deactivation and role changes

| Event | Behaviour | Pri |
|---|---|---|
| User taps **Keluar** in the CRM | Destroy the CRM session → redirect to `PMC /sso/logout?client_id=crm&post_logout_redirect_uri=https://crm…/keluar` → PMC ends its own session (**single logout**, proposed default Q1) → the CRM page "Anda sudah keluar" with a "Masuk lagi" button | P0 |
| User logs out in PMC | PMC sends a **back-channel logout** (OIDC Back-Channel Logout 1.0: signed `logout_token` with `sub` and `sid`) to `https://crm…/auth/backchannel-logout`. The CRM destroys matching sessions | P0 |
| IT force logout (`forceLogoutUser`), HR deactivation or resignation, `sessionreauth.markUsers` | Same back-channel call, by `sub`, for all sessions | P0 |
| Back-channel delivery fails | PMC retries through an outbox (`sso_logout_outbox`: 1 min, 5 min, 30 min). The CRM's 60 s revalidation (AUTH-22) is the safety net, so the worst case is 60 s | P0 |
| Role or branch changes in PMC | Next revalidation forces a silent re-login; the new role applies immediately; open screens get a toast "Peran Anda berubah, halaman dimuat ulang" | P0 |
| PMC `GET /auth/logout` | Out of scope here, but IT should change it to POST (CSRF hardening) | P2 |

## 9. Data model

**PMC (new migration, idempotent, following skill `migrasi-db`):**
- `sso_klien` (id, client_id UNIQUE, nama, secret_hash, redirect_uris JSON, post_logout_redirect_uris JSON, backchannel_logout_uri, first_party TINYINT, scopes, aktif, created_at, updated_at)
- `sso_kode` (id, kode_hash UNIQUE, client_id, user_id, redirect_uri, code_challenge, nonce, sid, expires_at, dipakai_at)
- `sso_token` (id, token_hash UNIQUE, client_id, user_id, kode_id, expires_at, dicabut_at)
- `sso_log` (id, user_id, client_id, peristiwa ENUM(authorize, tolak, token, token_gagal, logout, backchannel), alasan, ip, ua, created_at)
- `sso_logout_outbox` (id, client_id, user_id, sid, payload, percobaan, berikut_at, terkirim_at, galat)
- Register each new table in `services/dataintegritas.service.js` `REGISTRI` (orphan policy: `tinggal`).

**CRM:** `crm_user` (mirror) and `sessions`. See [10](10-data-model.md).

## 10. Configuration

| App | Env key | Purpose |
|---|---|---|
| PMC | `SSO_AKTIF` | Master switch |
| PMC | `SSO_ISSUER` | `https://app.payungmadinah.id/sso` |
| PMC | `SSO_KUNCI_PRIVAT_PATH`, `SSO_KUNCI_ID` | RS256 signing key file and `kid` |
| CRM | `SSO_ISSUER`, `SSO_CLIENT_ID`, `SSO_CLIENT_SECRET`, `SSO_REDIRECT_URI` | Relying party settings |
| CRM | `SESSION_SECRET` | **Required; the app refuses to start without it** (no hard-coded fallback) |
| CRM | `PMC_API_BASE`, `PMC_API_KEY` | Revalidation and integration ([02](02-pmc-integration.md)) |

## 11. Security requirements

- HTTPS only. HSTS on `crm.payungmadinah.id`.
- Exact redirect URI match; PKCE S256 mandatory; `state` and `nonce` mandatory.
- Codes and tokens are never logged; the CRM strips `code` from its access logs.
- Client secret rotation procedure documented; two secrets may be valid during rotation.
- Clock: both apps use NTP; 60 s skew tolerance.
- Threats covered: authorization code interception (PKCE), open redirect (exact match), CSRF on login (state), token replay (single-use codes, `nonce`), session fixation (regenerate), stale privileges (revalidation and back-channel).

## 12. Testing

| Level | Tests |
|---|---|
| PMC unit | `config/ssocrm.js` policy table (dept 9, superadmin, ACL grant, inactive, resigning, impersonation); claim builder (no password or hash fields; `level_order` null handling) |
| CRM unit | Role derivation table, including empty `level_order` → staff and Jakarta without an SPV |
| E2E (`npm run test:e2e:sso`) | F1–F5; deep link preserved; replayed code rejected; wrong `redirect_uri` rejected; deactivate the user in PMC → CRM session dies within 60 s; branch change → scope changes; impersonation refused; PMC logout → CRM logged out |

## 13. Open questions

| # | Question | Default |
|---|---|---|
| A1 | Single logout (CRM Keluar also ends PMC)? | Yes |
| A2 | Should PMC's 2FA be forced for CRM-only users (e.g. new Admin CS)? | Inherit PMC's global setting |
| A3 | New tab or same tab for "Buka CRM" on desktop? | New tab |

## Implementation notes (29 Dec 2026)

- `id_token` is signed with **HS256** using `SSO_CLIENT_SECRET`, not RS256 + JWKS (AUTH-06/09): there is one confidential
  client on the same VPS, so a key file and rotation add no protection. Move to RS256 when a second client appears.
- The client is registered in PMC `.env` (`SSO_CLIENT_ID/SECRET/REDIRECT_URI`), not in a `sso_client` table. No `access_token` is issued.
- CRM routes are `/auth/sso` and `/auth/callback`; state, nonce and verifier live in the CRM server session.
- Not built: the `crm` ACL feature (AUTH-11, access follows department + CEO), dashboard card, login banner.
