# Research Summary — Taxy v2.0 Milestone

**Project:** Taxy — Dutch Desktop Bookkeeping for Eenmanszaken
**Domain:** Local desktop double-entry bookkeeping (NL BTW compliance + Windows packaging + Digipoort)
**Researched:** 2026-05-07 (v2.0 additions); 2026-05-02 (v1.0 baseline)
**Milestone scope:** WIN-01 · RECON-01 · BTW-06 · DIG-01
**Confidence:** HIGH (stack, architecture, reconciliation, BTW validation, Windows) · MEDIUM (Digipoort XBRL/SOAP payload) · MEDIUM (PKI cert logistics for eenmanszaak)

---

## Executive Summary

Taxy v2.0 adds four capabilities to the shipped v1.0 product: Windows packaging (WIN-01), bank balance reconciliation (RECON-01), a BTW validation panel before filing (BTW-06), and direct Digipoort submission (DIG-01). Three of the four are low-risk, well-understood additions built on top of proven v1.0 infrastructure — the entire React/TypeScript/SQLite stack is unchanged and all new SQL queries reuse the existing `getGrootboekEntries` window function and `btw_periods` model. The fourth, Digipoort, is a **Very High** complexity undertaking with external blockers that must be resolved before a line of code is written.

**Critical protocol correction:** PROJECT.md states Digipoort uses "a new REST API as of late 2025." This is incorrect. Verified against authoritative Logius sources (logius.nl, 2026-05-07): the November 2025 migration was a **platform/infrastructure** change, not a protocol change. Digipoort continues to use **WUS — SOAP/XML over HTTPS with mutual TLS**. The old WUS endpoint was retired April 1, 2026; the new endpoint uses the same WUS protocol at a new address. There is no publicly documented REST API for BTW (OB) aangifte. All design decisions referencing "REST JSON" must be replaced with "WUS SOAP/XML." The XBRL payload and mTLS PKIoverheid authentication are unchanged.

The recommended build order — consensus across all four research files — is **WIN-01 → RECON-01 → BTW-06 → DIG-01**. Windows CI should be established first (independent, unblocks release infra); reconciliation and BTW validation are safe, frontend-only features that can overlap; Digipoort must be last because it depends on BTW-06 data stability, requires external prerequisites (OIN, PKI certificate, Logius registration) that take days-to-weeks, and carries the highest implementation risk. Digipoort should be treated as a separate spike phase with a go/no-go gate — if PKIoverheid certificate acquisition for eenmanszaak proves blocked, the feature must be de-scoped.

---

## Key Findings

### Stack Additions (v2.0 only — existing stack is unchanged)

The v1.0 stack (Tauri 2.x, React, TypeScript, Vite, Vitest, SQLite via tauri-plugin-sql, tauri-plugin-fs, decimal.js, react-hook-form, zod, react-router-dom, Tailwind CSS 4) is **completely unchanged**. The following are net-new additions for v2.0:

| Addition | Version | Type | Purpose | Phase |
|----------|---------|------|---------|-------|
| `reqwest` | 0.13.3 | Rust crate | HTTPS client for Digipoort WUS SOAP call via mTLS | DIG-01 |
| `quick-xml` | 0.39.4 | Rust crate | Build SOAP envelope + XBRL payload (XML) | DIG-01 |
| `tauri-plugin-store` | 2.4.3 | Rust crate + npm | Persist Digipoort cert path + OIN setting across launches | DIG-01 |
| `@tauri-apps/plugin-store` | ^2 | npm | Frontend API for tauri-plugin-store | DIG-01 |
| `.github/workflows/release.yml` | — | CI file | Multi-platform build matrix (macOS + Windows) | WIN-01 |
| `libsqlite3-sys` (bundled) | * | Cargo override | **REQUIRED for Windows build** — forces bundled SQLite for sqlx | WIN-01 |

**Critical Cargo.toml additions:**
```toml
# src-tauri/Cargo.toml
reqwest            = { version = "0.13", features = ["native-tls"] }  # NOT default rustls
quick-xml          = { version = "0.39", features = ["serialize"] }
tauri-plugin-store = "2"
libsqlite3-sys     = { version = "*", features = ["bundled"] }         # Windows build blocker fix
```

**Do NOT add:** `json` or `multipart` features to reqwest (Digipoort is SOAP, not REST JSON); `date-fns` (standard `Date` is sufficient for BTW deadlines); TanStack Table or recharts (overkill for reconciliation); `tauri-plugin-stronghold` for cert passphrase in v2.0 (over-engineered); `cargo-xwin` for cross-compilation from macOS (use `windows-latest` runner instead).

**reqwest `native-tls` is mandatory** — the default `rustls` backend cannot load PKCS#12 (`.p12`/`.pfx`) format. PKIoverheid certificates are delivered as PKCS#12. Calling `Identity::from_pkcs12_der()` without `native-tls` will fail at runtime.

---

### Feature Complexity Ratings (v2.0)

| Feature | Complexity | Lines estimate | Schema changes | New Rust | Risk |
|---------|-----------|----------------|----------------|----------|------|
| WIN-01 — Windows installer | **LOW–MEDIUM** | ~40 YAML | None | None | LOW |
| RECON-01 — Bank reconciliation | **LOW** | ~150 TS/TSX | None | None | LOW |
| BTW-06 — Validation panel | **LOW** | ~120 TS/TSX | None | None | LOW |
| DIG-01 — Digipoort submission | **VERY HIGH** | ~800 Rust + ~200 TS | 1 optional + 2 settings keys | 2–3 commands | HIGH |

**RECON-01 key insight:** All SQL infrastructure already exists (`getGrootboekEntries` + window function running balance in `grootboek.ts`). The feature is a specialised React wrapper pinned to account 1010 with an "actual bank balance" input field. **Must use the two-query pattern** (separate opening-balance query before the period window function) to avoid the running balance incorrectly starting at zero.

**BTW-06 key insight:** All data is already loaded in `BtwPage.tsx` (`period`, `rubrieken`, `korOmzet`). The validation pass is a new presentational component that derives pass/fail from pure logic — zero new DB queries, zero new Rust code. Must fix the known **weekend deadline bug**: `getBtwDeadline()` returns the raw last calendar day (e.g., April 30, 2023 was a Sunday) without adjusting to the next business day. Add `getBtwDeadlineAdjusted()` as first task.

**DIG-01 key insight:** SOAP envelope construction (not REST JSON), XBRL OB-aangifte payload, mTLS with PKCS#12, OIN (not BTW number) in the envelope — all four sub-problems are high complexity. Requires external prerequisites before any code: OIN lookup at Logius register, PKI certificate from approved CA (days-to-weeks), Logius Digipoort account registration, and access to the Aansluit Suite documentation. The `btw_periods.digipoort_ref` and `submitted_at` columns already exist in the schema.

**Table stakes that must ship in DIG-01:**
- Certificate file (PKCS12/PFX) import + validation at import time (not submission time)
- XBRL OB-aangifte message conforming to NT20/NT21 Omzetbelasting taxonomy
- WUS SOAP envelope construction (manual XML, no Rust SOAP library exists)
- mTLS POST to Digipoort endpoint via reqwest with PKCS12 identity
- Store `digipoort_ref` in `btw_periods`; mark period `submitted`
- Preprod / production endpoint toggle (default: preprod until user opts in)

**Defer from DIG-01:** Submission confirmation receipt (asynchronous polling), automatic error correction resubmit, OS keychain for cert password (use session-only memory instead).

**Anti-features (do not build in v2.0):**
- MT940/CAMT.053 bank import (manual entry is sufficient for target users)
- Per-transaction "mark as reconciled" checkboxes (single diff display is enough)
- Live bank feed integration (requires bank API)
- ARM64 Windows (x86_64 only for now)
- WiX MSI format (NSIS is sufficient and simpler)

---

### Architecture Approach (v2.0 integration points)

All four features integrate cleanly alongside the existing architecture with **no breaking changes**. All migrations are additive; no existing queries change.

| Feature | New files | Modified files | Schema |
|---------|-----------|----------------|--------|
| RECON-01 | `src/lib/reconciliatie.ts`, `src/components/reconciliatie/ReconciliatePage.tsx` | `App.tsx` (route), `AppShell.tsx` (nav) | None |
| WIN-01 | `.github/workflows/release.yml` | `tauri.conf.json` (NSIS config) | None |
| BTW-06 | `src/components/btw/BtwValidatiePanel.tsx`, `src/lib/btwValidatie.ts` (optional) | `BtwPage.tsx` (embed panel) | None |
| DIG-01 | `src-tauri/src/digipoort.rs`, `src/lib/digipoort.ts`, `src/components/btw/DigipoortPanel.tsx` | `lib.rs`, `AangifteForm.tsx`, `BtwPage.tsx`, settings | Optional migration 008 |

**Digipoort Rust command signature:**
```rust
#[tauri::command]
pub async fn digipoort_submit(
    app: AppHandle,
    year: i32,
    quarter: i32,
    cert_path: String,
    cert_password: String,  // never persist; session-only
) -> Result<DigipoortResponse, String>
```

**Digipoort must be a Rust command** (not JS fetch): client cert loading requires filesystem access to `.p12`, the PKI private key must not leave the Rust process, and `reqwest::Identity` is not serializable to JS.

**RECON-01 two-query pattern (mandatory):**
```sql
-- Query 1: opening balance (all splits before period start)
SELECT COALESCE(SUM(s.amount_cents), 0) AS opening_balance
FROM splits s JOIN transactions t ON s.transaction_id = t.id
WHERE s.account_id = ? AND t.date < ? AND t.is_deleted = 0;

-- Query 2: period rows with running balance seeded from opening_balance
SELECT t.date, t.description, s.amount_cents,
  ? + SUM(s.amount_cents) OVER (ORDER BY t.date, t.id ROWS BETWEEN UNBOUNDED PRECEDING AND CURRENT ROW)
  AS running_balance
FROM splits s JOIN transactions t ON s.transaction_id = t.id
WHERE s.account_id = ? AND t.date BETWEEN ? AND ? AND t.is_deleted = 0
ORDER BY t.date, t.id;
```

**OIN ≠ BTW nummer — separate settings field required:**
- BTW nummer: `NL123456789B01` (Belastingdienst, encodes BSN/RSIN)
- OIN: 20-digit number starting with `00000004` + KVK number (Logius)
- These are different identifiers; sending BTW nummer where OIN is expected causes an auth rejection with no useful error message
- Add `oin` field to settings (key-value insert, no migration needed) + validate format `/^\d{20}$/`

---

### Critical Pitfalls (Top 5 Watch-Outs)

1. **🚨 BLOCKER — sqlx links system SQLite on Windows (absent → link failure)**
   Add `libsqlite3-sys = { version = "*", features = ["bundled"] }` to `src-tauri/Cargo.toml`. Without this, the `tauri-plugin-sql` sqlx backend fails to build on Windows because there is no system SQLite library. The app's own `rusqlite = { features = ["bundled"] }` does NOT propagate to sqlx — Cargo resolves features per crate. **Fix this on day 1 of WIN-01 before writing any code.**

2. **🚨 BLOCKER — reqwest default rustls cannot load PKCS#12 certificates**
   PKIoverheid certificates are delivered as PKCS#12 (`.p12`/`.pfx`). The default reqwest TLS backend (rustls) cannot parse PKCS#12. Calling `Identity::from_pkcs12_der()` fails silently or at runtime. **Always use `reqwest = { features = ["native-tls"] }`**, never the default rustls-tls feature. This is verified against Context7 reqwest docs.

3. **🚨 BLOCKER — OIN ≠ BTW nummer: wrong identifier sent to Digipoort**
   The Digipoort WUS SOAP envelope uses the OIN (Organisatie Identificatienummer) as the sender identifier. The current settings table only stores `btw_nummer`. These are completely different identifiers — sending `btw_nummer` where OIN is expected returns an "onbekende aansluiter" error. Add a dedicated `oin` settings field and validate format before any API call.

4. **🚨 BLOCKER (prerequisite) — Eenmanszaak may not qualify for PKIoverheid organisatiecertificaat**
   The entire Digipoort feature depends on the user being able to obtain a PKIoverheid PKIO certificate. Some CAs require RSIN (legal entity); others accept KVK number for eenmanszaak. This must be confirmed with real CAs (QuoVadis/Digidentity, Sectigo) before starting DIG-01 implementation. If blocked, de-scope to manual-only submission ("markeer als ingediend" flow). **Run this spike before DIG-01 planning starts.**

5. **🚨 CRITICAL — Period-filtered running balance starts from zero (wrong)**
   A naive window function query with `WHERE t.date BETWEEN start AND end` will start the cumulative SUM at zero at `start`, ignoring all prior transactions. The displayed running balance will be wrong for every period except the first. **Use the two-query pattern**: separate query for opening balance before the period, then pass it as a parameter into the window function. This is the core architectural decision for RECON-01.

**Additional watch-outs (HIGH severity):**

6. **BTW deadline weekend bug** — `getBtwDeadline()` returns the raw last calendar day without adjusting for weekends/public holidays. Q1 2023 returned April 30 (Sunday); actual legal deadline was May 1 (Monday). Add `getBtwDeadlineAdjusted()` as the **first task** in BTW-06. Unit test: Q1 2023 → assert 2023-05-01, Q4 2025 → assert 2026-02-02.

7. **SmartScreen blocks unsigned Windows installer** — An unsigned NSIS `.exe` downloaded via browser shows "Windows protected your PC." For the target user base (eenmanszaak, non-technical), this causes high abandonment. Decide signing strategy before releasing any Windows binary. Options: EV cert (~€350/yr, immediate trust), Azure Trusted Signing (~€10/mo, builds reputation faster), or document "click More info → Run anyway" for v2.0 friends-and-family release.

8. **r5c_subtotaal sign convention must be explicit in validation UI** — `r5c_subtotaal > 0` means te betalen (user owes money); `< 0` means terug te ontvangen (refund due). The validation panel must use explicit Dutch phrases ("Te betalen: €xxx" / "Te ontvangen: €xxx") and MUST NOT re-derive this value independently — import directly from existing `calcRubriekenLive()` to avoid creating an inconsistent computation path.

---

## Implications for Roadmap

### Consensus Build Order (All 4 Research Files Agree)

```
WIN-01 ──────────────────────────────────────────── (do first; unblocks release infra)
RECON-01 ────────────────────────────────────────── (parallel-safe; pure frontend)
BTW-06  ────────────────────────────────────────── (parallel with RECON-01 once on separate route)
DIG-01  ──────── blocks on BTW-06 + external prerequisites ────────────────────────
```

### Phase 1: WIN-01 — Windows Installer CI

**Rationale:** Completely independent of all application features. Build failures discovered in CI early are trivial; discovered the day before release are blocking. The `libsqlite3-sys` bundled fix (Pitfall #1) must land here — it affects all subsequent Windows testing.
**Delivers:** `.github/workflows/release.yml` producing signed-or-unsigned `.exe` artifact on tag push; verified `libsqlite3-sys` bundled fix; confirmed app runs on Windows 10.
**Addresses:** WIN-01 table stakes (NSIS installer, WebView2 handling, Windows data path, SQLite on Windows)
**Avoids:** sqlx Windows link failure (Pitfall #1), SmartScreen surprise at release (Pitfall #7), cross-compilation pain (use `windows-latest` runner)
**Key decisions:** Set `"nsis": { "installMode": "currentUser" }` in tauri.conf.json; set `"webviewInstallMode": { "type": "offlineInstaller" }` for target users on older Win10; decide signing strategy (document "Run anyway" instructions for v2.0)
**Research flag:** ✅ Well-documented Tauri patterns — skip research phase

### Phase 2: RECON-01 — Bank Balance Reconciliation

**Rationale:** Zero schema changes, zero Rust changes, zero risk of breaking existing features. Delivers tangible daily-use value using proven infrastructure. Short implementation — unblocks confidence in the SQL layer before BTW-06 touches it.
**Delivers:** `/reconciliatie` route showing account 1010 running balance vs. user-entered bank statement balance with clear colour-coded difference display.
**Addresses:** RECON-01 table stakes (opening balance for period, transaction list with running balance, closing book balance, actual bank balance input, difference display, date range selector)
**Avoids:** Zero-starting running balance (two-query pattern, Pitfall #5); opening balance transaction exclusion (include all splits, no special-case filtering); hardcoded account ID (query by `code = '1010'`)
**Research flag:** ✅ Standard patterns — skip research phase

### Phase 3: BTW-06 — BTW Aangifte Validation Pass

**Rationale:** Frontend-only addition to the existing BTW tab. Pure derived logic from already-loaded state — no side effects on the existing lock/submit flow. Builds confidence in the BTW data layer and creates the validation gate that DIG-01 requires before submission.
**Delivers:** `BtwValidatiePanel` embedded in `BtwPage` with checks for: period has entries, r5c arithmetic correctness, deadline status (with weekend adjustment), KOR exemption, period not already submitted, BTW nummer format validation, explicit te betalen / terug te ontvangen display.
**Addresses:** BTW-06 table stakes (filing deadline display, deadline urgency states, period totals summary, net amount, empty period warning, BTW number check, lock gate)
**Avoids:** Weekend deadline bug (add `getBtwDeadlineAdjusted()` first, Pitfall #6); r5c sign confusion (import from existing calcRubriekenLive, Pitfall #8); KOR-exempt period still showing aangifte form
**Key tasks:** `getBtwDeadlineAdjusted()` with unit tests for Q1 2023, Q4 2025; `BtwValidatiePanel` component; `btwValidatie.ts` pure function module (testable); BTW nummer regex `/^NL\d{9}B\d{2}$/`
**Research flag:** ✅ Standard patterns — skip research phase

### Phase 4: DIG-01 — Digipoort Submission (spike-gated)

**Rationale:** Highest complexity, external dependencies, and most error paths. Must be last. Requires BTW-06 validation to be stable (submission gate). External prerequisites take days-to-weeks and must start in parallel with Phase 1–3 development.
**Delivers:** `DigipoortPanel` UI + Rust `digipoort_submit` command + SOAP/XBRL payload construction + mTLS submission to preprod Digipoort + reference stored in `btw_periods`.
**Addresses:** DIG-01 table stakes (PKCS12 import, XBRL OB-aangifte generation, WUS SOAP envelope, mTLS POST, digipoort_ref storage, submitted status, error display, preprod toggle)
**Avoids:** Protocol confusion (WUS SOAP, not REST JSON); rustls PKCS12 failure (native-tls feature); OIN/BTW confusion (separate settings field); cert password in plaintext storage (session-only memory); pre-prod CA chain mismatch (separate CA bundle per environment)
**Pre-conditions (must complete BEFORE starting implementation):**
  - Spike: confirm eenmanszaak PKIoverheid cert eligibility with real CA (go/no-go gate)
  - Obtain Logius Digipoort Aansluit Suite documentation (contact `aansluitenopdigipoort@logius.nl`)
  - Obtain OIN from Logius OIN register
  - Register at `aansluiten.procesinfrastructuur.nl` for preprod access
  - Download NT20/NT21 Omzetbelasting taxonomy from sbr-nl.nl
  - Verify working `curl`/Postman call to preprod endpoint before writing Rust
**Research flag:** 🔴 **MUST research before building** — Aansluit Suite docs are gated, PKI cert eligibility uncertain, XBRL taxonomy element names need verification. Plan a dedicated 2-3 day spike before implementation planning.

---

### Phase Ordering Rationale

- **WIN-01 first** because the `libsqlite3-sys` bundled fix (Cargo.toml) affects all subsequent Windows testing and is trivially landed on day 1; CI failures are cheap early.
- **RECON-01 second** because it's self-contained (pure frontend, existing SQL), delivers user value fast, and exercises the grootboek SQL layer before BTW-06 depends on it.
- **BTW-06 third** because it can overlap RECON-01 development once RECON-01 has its own route/component; it creates the validation gate DIG-01 requires and is low-risk (display only, no DB writes).
- **DIG-01 last** because it depends on BTW-06 stability, requires external prerequisites (days-weeks lead time), has the most error paths, and the optional schema migration should land after other features are stable.
- **WIN-01 and RECON-01 are parallel-safe** — no shared files.
- **BTW-06 and RECON-01 can overlap** once RECON-01 is on its own route.
- **DIG-01 external prerequisites** (OIN, cert, Logius registration) should be initiated in parallel with Phase 1–3 development to avoid blocking later.

---

### Research Flags

| Phase | Research needed? | Reason |
|-------|-----------------|--------|
| WIN-01 | ❌ No | Well-documented Tauri + GitHub Actions patterns; caveats identified in PITFALLS.md |
| RECON-01 | ❌ No | Existing SQL infrastructure verified; two-query pattern is well-understood |
| BTW-06 | ❌ No | All data already loaded; validation logic is pure TypeScript over existing state |
| DIG-01 | 🔴 **Yes — mandatory spike** | Aansluit Suite docs gated; PKI cert eligibility for eenmanszaak unconfirmed; XBRL taxonomy element names require NT20 taxonomy download; WUS SOAP envelope format partially behind login |

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack additions | HIGH | All crate versions verified against crates.io 2026-05-07; npm versions verified 2026-05-07 |
| WIN-01 (Windows packaging) | HIGH | Official Tauri docs + Context7 verified; `tauri-apps/tauri-action@v1` pattern confirmed |
| RECON-01 (reconciliation) | HIGH | Code-verified against live codebase (`grootboek.ts`, `GrootboekPage`); SQL patterns clear |
| BTW-06 (validation) | HIGH | Verified against `btw.ts` source + Belastingdienst deadline rules; bug in `getBtwDeadline` confirmed by testing |
| Digipoort — protocol (WUS/SOAP) | HIGH | Verified from authoritative logius.nl sources 2026-05-07; NOT REST despite PROJECT.md claim |
| Digipoort — XBRL payload format | MEDIUM | NT taxonomy structure known; exact element names need NT taxonomy download from sbr-nl.nl |
| Digipoort — SOAP envelope format | MEDIUM | WUS koppelvlak structure known from published standards; some fields behind Aansluit Suite login |
| PKI cert logistics for eenmanszaak | MEDIUM | General PKIoverheid knowledge; specific CA procedures for eenmanszaak require CA docs + testing |

**Overall confidence:** HIGH for WIN-01, RECON-01, BTW-06 · MEDIUM for DIG-01 payload details · REQUIRES SPIKE for DIG-01 execution

### Gaps to Address

- **Digipoort Aansluit Suite documentation**: Gated behind Logius portal login. Must obtain before DIG-01 planning. Contact `aansluitenopdigipoort@logius.nl`. Budget 1 week for access.
- **PKIoverheid certificate eligibility for eenmanszaak**: Unconfirmed whether QuoVadis/Sectigo issue PKIO certs to eenmanszaken with KVK only (no separate RSIN). This is a potential **feature blocker** — if blocked, DIG-01 must be de-scoped to manual-only. Run this spike before DIG-01 is included in any milestone commitment.
- **NT20/NT21 XBRL taxonomy element names**: Taxonomy package available at sbr-nl.nl/werken-met-sbr/taxonomie. Download and verify exact element names (e.g., `bd-ob:TaxableSalesHighRate`) match the research file's table before building the XBRL generator.
- **Digipoort preprod CA chain**: Pre-production Digipoort uses a different root CA than production. Maintain two CA bundle configurations from day 1 of DIG-01 and **never ship with `danger_accept_invalid_certs(true)`**.
- **OIN lookup for developer/operator**: If Taxy is used by its developer for their own filings, the developer's OIN (from their KVK number: `00000004` + 8-digit KVK, left-padded) must be obtained and tested with the pre-production endpoint.

---

## Sources

### Primary (HIGH confidence)
- **Live Taxy v1.0 codebase** — `src/lib/btw.ts`, `src/lib/grootboek.ts`, `src-tauri/src/lib.rs`, `src-tauri/migrations/*.sql`, `tauri.conf.json` — all architecture integration points code-verified
- **logius.nl/domeinen/gegevensuitwisseling/digipoort** — Digipoort protocol confirmation (WUS/SOAP, not REST), verified 2026-05-07
- **logius.nl/actueel/stap-nu-over-op-de-nieuwe-digipoort-van-logius** — November 2025 migration is infrastructure, not protocol, verified 2026-05-07
- **Context7 reqwest docs** — `native-tls` required for `Identity::from_pkcs12_der()`, confirmed
- **Context7 Tauri 2.x docs** — Windows installer, NSIS config, WebView2 install modes, cross-compilation caveats
- **tauri-apps/plugins-workspace Cargo.toml** — confirmed sqlx without `bundled` feature (libsqlite3-sys BLOCKER)
- **crates.io** — all Rust crate versions verified 2026-05-07
- **Belastingdienst BTW deadline rules** — Q1→Apr 30, Q2→Jul 31, Q3→Oct 31, Q4→Jan 31 + weekend adjustment confirmed

### Secondary (MEDIUM confidence)
- **sbr-nl.nl/reporting-rules-nt20bd20251210** — XBRL OB-aangifte field structure, March 2026
- **aansluiten.procesinfrastructuur.nl** — confirmed Aansluit Suite registration process; API spec gated
- **Logius OIN page** (logius.nl/domeinen/toegang/organisatie-identificatienummer) — OIN structure confirmed
- **github.com/Logius-standaarden** — Digikoppeling REST API profile (transport standard, not BTW-specific)
- **Tauri code signing docs** (v2.tauri.app/distribute/sign/windows) — EV vs OV vs Azure Trusted Signing trade-offs

### Tertiary (LOW confidence — validate before implementing)
- XBRL taxonomy element names from FEATURES.md (e.g., `bd-ob:TaxableSalesHighRate`) — based on typical BD NT taxonomy structure; must be verified against actual NT20 taxonomy package download
- WUS SOAP envelope namespace URLs — based on published WUS koppelvlak specification; some detail behind Aansluit Suite login

---
*v1.0 research completed: 2026-05-02*
*v2.0 research completed: 2026-05-07*
*Ready for roadmap: yes (WIN-01, RECON-01, BTW-06) · Spike required before committing (DIG-01)*
