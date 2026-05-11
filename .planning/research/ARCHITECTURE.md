# Architecture: Taxy v2.0 — Integration Architecture for New Features

**Domain:** Local desktop double-entry bookkeeping (Dutch eenmanszaak)  
**Milestone:** v2.0 — Verification, Windows & Digipoort  
**Researched:** 2026-05-04 (code-verified against actual v1.0 codebase)  
**Overall confidence:** HIGH — all integration points verified by reading live source files

---

## Existing Architecture Reference

```
Frontend (React/TS + Vite)
  ├── src/App.tsx                  HashRouter — 8 routes
  ├── src/components/
  │   ├── layout/AppShell.tsx      Sidebar nav + fiscal year selector
  │   ├── btw/BtwPage.tsx          BTW orchestrator (loads period, calculates rubrieken)
  │   ├── btw/AangifteForm.tsx     OB-form display + lock/submit buttons
  │   ├── btw/PeriodSelector.tsx   Quarter picker
  │   ├── btw/KorIndicator.tsx     KOR threshold banner
  │   ├── grootboek/GrootboekPage.tsx  Ledger view per account (running balance)
  │   ├── rapporten/               W&V, Balans, Proefbalans
  │   └── ...journal, facturen, accounts, settings, import, wizard
  └── src/lib/
      ├── db.ts                    getDb() singleton — tauri-plugin-sql
      ├── btw.ts                   All BTW logic (calcRubriekenLive, lockBtwPeriod, etc.)
      ├── grootboek.ts             getGrootboekEntries() — window-func running balance
      ├── reports.ts               getWvEntries, getBalansEntries, getProefbalansEntries
      ├── accounts.ts              CRUD on accounts table
      └── ...transactions, invoices, settings, backup, import, contacts

Rust backend (Tauri 2.x)
  └── src-tauri/src/
      ├── lib.rs                   Plugin registration + invoke_handler
      ├── backup.rs                create_backup, get_app_data_dir (2 commands)
      └── db.rs                    migrations() vector (7 migrations)

SQLite schema (7 migrations, current)
  settings, accounts, fiscal_years, transactions, splits,
  invoices, btw_periods, import_batches
  Key column: btw_periods.digipoort_ref (already exists)
  Key column: btw_periods.submitted_at (already exists)

CI/CD
  No GitHub Actions workflows exist yet (.github/get-shit-done/ is GSD tooling,
  not build automation). Zero CI pipelines to date.
```

**Sign convention throughout:** `amount_cents > 0` = debit, `< 0` = credit.  
**Money rule:** All amounts are INTEGER eurocents. No floats anywhere.

---

## v2.0 Feature Integration Map

Four new features integrate with the existing architecture. Summary before details:

| Feature | New Rust commands | New migrations | New React components | Modified existing |
|---------|-------------------|----------------|---------------------|-------------------|
| RECON-01 Bank balance | 0 | 0 | 1 page + 1 lib | AppShell nav, App.tsx routes |
| WIN-01 Windows installer | 0 | 0 | 0 | tauri.conf.json, new GH Actions workflow |
| BTW-06 Validation pass | 0 | 0 | 1 panel component | BtwPage.tsx |
| DIG-01 Digipoort submit | 2–3 commands | 1 (optional) | 1 panel + 1 lib | AangifteForm, BtwPage, settings |

**No breaking schema changes.** All migrations are additive (`ALTER TABLE ADD COLUMN` or new table).  
**No existing queries change.** New features add new queries alongside existing ones.

---

## Feature 1: RECON-01 — Bank Balance Reconciliation

### What it does
Shows the expected running balance of account 1010 (Betaalrekening) derived from
journal splits, so the user can compare it against their actual bank statement balance
and spot discrepancies.

### Key insight: infrastructure already exists
`src/lib/grootboek.ts → getGrootboekEntries(accountId, from, to)` already implements a
window-function running balance query for any account. `GrootboekPage` renders it with
date filters. The reconciliation view is a **specialised wrapper** around this existing
machinery, pinned to account 1010 and focused on showing the current balance vs. an
entered bank balance.

### Data Flow

```
User opens Reconciliatie page
  → getAccount(code='1010')           src/lib/accounts.ts  [existing]
  → getGrootboekEntries(id, from, today)  src/lib/grootboek.ts  [existing]
  → last entry.running_balance = expected bank balance
  → user types actual bank balance
  → component computes difference (inline, no DB)
  → difference displayed with colour coding
```

The SQL query used is the existing window-function query from `grootboek.ts`:
```sql
SELECT s.id, t.date, t.reference, t.description,
       s.amount_cents,
       SUM(s.amount_cents) OVER (ORDER BY t.date ASC, s.id ASC ROWS UNBOUNDED PRECEDING)
         AS running_balance
FROM splits s
JOIN transactions t ON s.transaction_id = t.id
WHERE s.account_id = $1 AND t.is_deleted = 0 AND t.date BETWEEN $2 AND $3
ORDER BY t.date ASC, s.id ASC
```

For the balance-only use case (just the current balance, no line-by-line display),
a simpler aggregate query is also viable:
```sql
SELECT COALESCE(SUM(s.amount_cents), 0) AS balance_cents
FROM splits s JOIN transactions t ON s.transaction_id = t.id
WHERE s.account_id = $1 AND t.is_deleted = 0 AND t.date <= $2
```

### New Components

| File | Type | Purpose |
|------|------|---------|
| `src/lib/reconciliatie.ts` | **NEW lib** | `getAccount1010Id()`, `getBetaalrekeningBalance(asOf)` — thin wrappers |
| `src/components/reconciliatie/ReconciliatePage.tsx` | **NEW component** | Full page: date picker, expected balance, actual balance input, difference display |

### Modified Components

| File | Change |
|------|--------|
| `src/App.tsx` | Add `<Route path="reconciliatie" element={<ReconciliatePage />} />` |
| `src/components/layout/AppShell.tsx` | Add `{ label: 'Reconciliatie', to: '/reconciliatie' }` to `navItems` array |

### Schema Changes
**None.** All data comes from existing `splits` + `transactions` + `accounts` tables.

### UI Design Notes
- Default date = today (shows current expected balance vs. today's bank statement)
- Show the full ledger table below the summary (reuse or adapt GrootboekPage table)
- Difference line: green if 0, red if non-zero, amount + "te veel" / "te weinig" label
- `account 1010` should be looked up by `code = '1010'`, not hardcoded by `id`
- Handle the edge case where account 1010 doesn't exist (graceful empty state)

### Integration risk: LOW
Pure frontend, reads existing data, no Rust changes, no schema changes.

---

## Feature 2: WIN-01 — Windows 10+ Installer

### What it does
Produces a downloadable `.exe` (NSIS) installer for Windows 10+ via GitHub Actions CI.

### Key insight: Tauri bundler is already configured
`tauri.conf.json` has `"bundle": { "active": true, "targets": "all" }` and already
includes `icons/icon.ico`. The `targets: "all"` directive causes Tauri to build NSIS
(`.exe`) on Windows runners automatically. No code changes needed — this is a **pure
CI/CD change**.

### Data Flow (build pipeline)

```
git push → GitHub Actions trigger
  → Windows runner: cargo tauri build
      → npm run build (Vite frontend)
      → cargo build --release (Rust)
      → Tauri bundler: produces taxy_x.x.x_x64-setup.exe (NSIS)
  → macOS runner: cargo tauri build (existing/planned)
      → produces taxy_x.x.x_x64.dmg + .app
  → Release artifacts uploaded to GitHub Release
```

### New Files

| File | Type | Purpose |
|------|------|---------|
| `.github/workflows/release.yml` | **NEW** | Multi-platform release workflow: Windows + macOS build matrix |

### Modified Files

| File | Change |
|------|--------|
| `src-tauri/tauri.conf.json` | Optionally pin `"targets": ["nsis", "dmg"]` instead of `"all"` to avoid building unused formats |

### Recommended Workflow Structure (`.github/workflows/release.yml`)

```yaml
name: Release
on:
  push:
    tags: ['v*']

jobs:
  build:
    strategy:
      matrix:
        include:
          - os: windows-latest
            target: x86_64-pc-windows-msvc
            artifact: '*.exe'
          - os: macos-latest
            target: x86_64-apple-darwin
            artifact: '*.dmg'
    runs-on: ${{ matrix.os }}
    steps:
      - uses: actions/checkout@v4
      - uses: dtolnay/rust-toolchain@stable
        with: { targets: ${{ matrix.target }} }
      - uses: actions/setup-node@v4
        with: { node-version: '20' }
      - run: npm ci
      - uses: tauri-apps/tauri-action@v0
        with:
          tagName: ${{ github.ref_name }}
          releaseName: 'Taxy ${{ github.ref_name }}'
          args: --target ${{ matrix.target }}
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
```

### Key Technical Considerations

**Cross-compilation is not viable.** Tauri apps link against OS-native WebView2 (Windows)
and WKWebView (macOS). Cross-compiling from macOS to Windows would require the Windows
SDK, MSVC toolchain, and WebView2 SDK — not practical in CI. Use native runners.

**Windows-specific Rust dependencies to verify:**
- `tauri-plugin-single-instance` — works on Windows (uses named pipes)
- `rusqlite` with `bundled` feature — statically links SQLite, no system lib required ✓
- `chrono` — cross-platform ✓
- `tokio` — cross-platform ✓

**NSIS vs WiX:** Tauri 2.x defaults to NSIS for Windows installers. WiX is also supported
but requires the WiX Toolset installed on the runner. NSIS is simpler and is what
`tauri-action` handles automatically. Stick with NSIS.

**Code signing:** For production distribution, Windows requires signing the `.exe` to
avoid SmartScreen warnings. For internal/friend distribution, unsigned is acceptable.
If needed later, add `TAURI_SIGNING_PRIVATE_KEY` / Windows EV cert via secrets.

### Schema Changes
**None.**

### Integration risk: LOW (build pipeline only)
Completely independent of all application features. Can be developed and merged in
isolation at any point. Finding CI issues early prevents last-minute scrambles.

---

## Feature 3: BTW-06 — BTW Aangifte Validation Pass

### What it does
A validation panel within the existing BTW tab that runs a series of checks on the
current period's BTW data before the user locks/submits, showing a clear pass/fail
summary with Dutch explanatory text.

### Key insight: all data is already loaded in BtwPage
`BtwPage.tsx` already loads `period` (BtwPeriodRow), `rubrieken` (BtwRubrieken), and
`korOmzet`. The validation pass is a **new presentational component** that receives
these already-loaded values as props and derives pass/fail from pure logic — no new
DB queries, no new Rust commands.

### Validation Checks to Implement

| Check | Logic | Source data |
|-------|-------|-------------|
| Period has entries | `rubrieken.r1a_omzet + r1b_omzet + r1e_omzet + r5b_voorbelasting > 0` | rubrieken (already loaded) |
| r5c check | `r5c_subtotaal === r5a_subtotaal - r5b_voorbelasting` | rubrieken |
| Deadline status | `daysUntilDeadline` → overdue / urgent / OK | `getDaysUntilDeadline()` (existing) |
| KOR threshold | `getKorStatus(korOmzet)` → null / warning / exceeded | `getKorStatus()` (existing) |
| Period status | Not already submitted | `period.status` |
| Amount to pay/receive | Clear display of r5c_subtotaal direction | rubrieken |

### Data Flow

```
BtwPage loads period + rubrieken + korOmzet  [existing]
  → passes all three as props to new BtwValidatiePanel
  → BtwValidatiePanel derives checks via pure functions (no DB)
  → renders pass/fail list + payment summary
```

### New Components

| File | Type | Purpose |
|------|------|---------|
| `src/components/btw/BtwValidatiePanel.tsx` | **NEW component** | Validation checklist + "Te betalen / Terug te vragen" summary |

Optionally extract pure validation logic into:

| File | Type | Purpose |
|------|------|---------|
| `src/lib/btwValidatie.ts` | **NEW lib (optional)** | `validateBtwPeriod(rubrieken, period, korOmzet, daysUntil): ValidationResult[]` — pure, testable |

### Modified Components

| File | Change |
|------|--------|
| `src/components/btw/BtwPage.tsx` | Render `<BtwValidatiePanel>` between `<KorIndicator>` and `<AangifteForm>` |

Minimal change to `BtwPage.tsx` — pass existing state values as props:
```tsx
{rubrieken && period && !loading && (
  <BtwValidatiePanel
    rubrieken={rubrieken}
    period={period}
    korOmzet={korOmzet}
    daysUntilDeadline={daysUntil}
  />
)}
```

### Schema Changes
**None.** Validation is derived from data already in the DB and already loaded.

### Suggested ValidationResult type
```typescript
interface ValidationResult {
  check: string          // human-readable check name
  passed: boolean
  severity: 'info' | 'warning' | 'error'
  message: string        // Dutch explanation
}
```

### Integration risk: LOW
Pure frontend addition. Slots into BtwPage between existing components. No new data
loading. Extracting logic into `btwValidatie.ts` makes it easily unit-testable (follows
the pattern of existing `btw.test.ts`).

---

## Feature 4: DIG-01 — Digipoort REST API Submission

### What it does
Allows the user to submit a locked BTW aangifte directly to the Belastingdienst via
the Digipoort machine-to-machine API, using a PKI (PKIoverheid/eHerkenning) client
certificate. Status and reference number are stored back to `btw_periods`.

### Key insight: this is the most complex feature

DIG-01 requires:
1. New Rust module with HTTP client (PKI client cert TLS)
2. Cert file selection and secure password handling
3. Digipoort API payload construction (OB-aangifte format)
4. Response parsing and reference storage
5. New settings for cert path configuration

**Important caveat from PROJECT.md:** "new REST API not publicly documented as of
2026-05-02". The exact endpoint URL and payload format require research during
implementation. The architecture below is designed to be correct structurally while
leaving payload details to the implementation phase.

### Data Flow

```
User (DigipoortPanel) clicks "Indienen via Digipoort"
  → dialog: select .p12 cert file  (tauri-plugin-dialog, existing)
  → input: cert password
  → invoke('digipoort_submit', { year, quarter, certPath, certPassword })

Rust (digipoort.rs):
  1. SELECT * FROM btw_periods WHERE year=? AND quarter=? AND status='final'
     (reads from DB via rusqlite — same pattern as backup.rs)
  2. Build OB-aangifte JSON/XML payload from rubriek values
  3. Load PKCS#12 cert from certPath + certPassword
  4. Configure reqwest with client cert (native-tls or rustls)
  5. POST to Digipoort REST endpoint
  6. Parse response → extract reference number
  7. UPDATE btw_periods SET status='submitted',
       submitted_at=datetime('now'), digipoort_ref=?
     WHERE year=? AND quarter=? AND status='final'
  8. Return { ok: true, reference: "..." } or Err(message)

Frontend:
  → shows success toast with reference number
  → reloads period (now status='submitted')
```

### New Rust Code

**New file: `src-tauri/src/digipoort.rs`**

```rust
// New Tauri commands:
#[command]
pub async fn digipoort_submit(
    app: AppHandle,
    year: i32,
    quarter: i32,
    cert_path: String,
    cert_password: String,
) -> Result<DigipoortResponse, String>

#[command]
pub async fn digipoort_check_status(
    app: AppHandle,
    year: i32,
    quarter: i32,
) -> Result<DigipoortStatus, String>
```

**Modified: `src-tauri/src/lib.rs`**
```rust
mod digipoort;
// Add to invoke_handler:
digipoort::digipoort_submit,
digipoort::digipoort_check_status,
```

**New Cargo dependencies (`Cargo.toml`):**
```toml
reqwest = { version = "0.12", features = ["json", "native-tls"] }
native-tls = { version = "0.2", features = ["pkcs12"] }
# OR alternatively:
# reqwest = { version = "0.12", features = ["json", "rustls-tls"] }
# p12 = "0.6"   # PKCS#12 parsing
```

The `native-tls` approach is preferred because PKIoverheid certificates often use
PKCS#12 format (`.p12`/`.pfx`) with legacy OpenSSL-compatible encryption that
rustls does not always support. `native-tls` delegates to the OS TLS stack.

### New Frontend Code

| File | Type | Purpose |
|------|------|---------|
| `src/lib/digipoort.ts` | **NEW lib** | `invoke('digipoort_submit', ...)` wrapper, types, error handling |
| `src/components/btw/DigipoortPanel.tsx` | **NEW component** | Cert file picker, password field, submit button, status display |

### Modified Frontend Code

| File | Change |
|------|--------|
| `src/components/btw/AangifteForm.tsx` | Add `onDigipoortSubmit?: () => Promise<void>` prop; show DigipoortPanel when status='final' |
| `src/components/btw/BtwPage.tsx` | Wire up `handleDigipoortSubmit` handler, reload period after submission |

### Schema Changes

**btw_periods already has:** `digipoort_ref TEXT` and `submitted_at TEXT` — no changes needed for basic reference storage.

**Optional new migration** if submission audit logging is desired:
```sql
-- Migration 008: Digipoort submission log
CREATE TABLE IF NOT EXISTS digipoort_submissions (
    id              INTEGER PRIMARY KEY,
    btw_period_id   INTEGER NOT NULL REFERENCES btw_periods(id),
    submitted_at    TEXT NOT NULL DEFAULT (datetime('now')),
    cert_fingerprint TEXT,            -- SHA-256 of cert (not password), for audit
    request_payload TEXT,             -- serialized payload (for debugging)
    response_status INTEGER,          -- HTTP status code
    response_body   TEXT,             -- raw response
    digipoort_ref   TEXT              -- reference from successful response
);
```

**New settings keys** (stored in existing `settings` table, no migration needed):
```
digipoort_cert_path      -- last-used cert file path (convenience, not security)
digipoort_endpoint_mode  -- 'preprod' | 'prod' (default: 'preprod' until user opts in)
```

**Note:** Never store the cert password in settings. Require it on each submission.

### New files for `src-tauri/src/lib.rs` registration
```rust
mod digipoort;
// in invoke_handler:
digipoort::digipoort_submit,
digipoort::digipoort_check_status,
```

### Integration risk: HIGH

- **External API dependency:** Digipoort endpoint URL and exact payload format are not
  yet publicly documented (as of v1.0 ship date). Implementation requires research into
  the actual API spec. Use preprod/sandbox environment during development.
- **PKI cert handling complexity:** PKCS#12 files vary in encryption algorithm. Test with
  actual PKIoverheid/eHerkenning certificates early. The `openssl` crate or `native-tls`
  are the practical options; `rustls` may not support all legacy PKCS#12 variants.
- **Security:** Cert password must never be logged or stored. Validate `status='final'`
  before submission in Rust (not just frontend).
- **Error surface:** Network errors, cert errors, API validation errors, and Digipoort
  business logic rejections each need distinct Dutch error messages for the user.

---

## Recommended Build Order

### Ordering rationale

```
WIN-01  ──────────────────────────────────────────────── (independent, unblocks infra)
RECON-01 ─────────────────────────────────────────────── (independent, pure frontend)
BTW-06  ─────────────────────────────────────────────── (extends existing BTW tab)
DIG-01  ─────────────── depends on BTW-06 data being stable ──────────────────────────
```

### Recommended sequence

**Phase 1: WIN-01 — Windows Installer CI** *(do first)*
- Rationale: Completely independent of all features. Finding build/CI problems early
  prevents blocking the release. A Windows build failure late in the milestone is much
  more painful than one caught early. Windows runner setup, Rust toolchain, and
  `tauri-action` configuration should be verified before feature code is written.
- Deliverable: `.github/workflows/release.yml` that produces a signed-or-unsigned
  `.exe` artifact on tag push.
- Risk: LOW. If it fails, it fails on CI — no user-facing impact.

**Phase 2: RECON-01 — Bank Balance Reconciliation** *(second)*
- Rationale: Zero schema changes, zero Rust changes, zero test breakage risk. Delivers
  tangible user value immediately. Uses existing `getGrootboekEntries` machinery — the
  integration is a thin wrapper around already-proven code.
- Deliverable: New `/reconciliatie` route showing 1010 balance vs. user-input bank balance.
- Risk: LOW.

**Phase 3: BTW-06 — Validation Pass** *(third)*
- Rationale: Frontend-only addition to the BTW tab. Pure derived logic from already-
  loaded state. Has no side effects on the existing lock/submit flow. Builds confidence
  in the BTW data layer before DIG-01 depends on it.
- Deliverable: `BtwValidatiePanel` rendered in `BtwPage` with 5+ validation checks.
- Risk: LOW. If validation logic is wrong, it's a display bug — no data is modified.

**Phase 4: DIG-01 — Digipoort Submission** *(last)*
- Rationale: Depends on BTW-06 being stable (DIG-01 submits the same period data that
  BTW-06 validates). Has the highest integration risk (external API, PKI certs, Rust
  HTTP client). Must be last because: (a) requires Digipoort API research, (b) cannot
  be meaningfully tested without a preprod endpoint, (c) has the most error paths to
  handle, (d) schema changes (if any) should come after other features are stable.
- Deliverable: `DigipoortPanel` + Rust `digipoort_submit` command + preprod test.
- Risk: HIGH. Flag for deeper research phase.

### Dependency graph

```
WIN-01 ──────────► Release artifacts (no feature dependency)
     │
RECON-01 ─────────► /reconciliatie page (no feature dependency)
     │
BTW-06 ───────────► BtwValidatiePanel (reads same data as DIG-01 will submit)
     │
     └──────────► DIG-01 ──► Digipoort submission (requires BTW data validated)
```

### What is parallel-safe

WIN-01 and RECON-01 can be developed simultaneously — no shared files.  
BTW-06 and RECON-01 can overlap once RECON-01 is on its own route/component.  
DIG-01 must wait for BTW-06 to be stable.

---

## Cross-Cutting Concerns

### Error handling convention (existing, must follow)
- Rust commands return `Result<T, String>` — error is a plain Dutch-friendly string
- Frontend catches errors and shows them in a `toast` or inline error paragraph
- Never surface raw Rust/SQL error strings to the user

### No breaking changes contract
- All new migrations use `CREATE TABLE IF NOT EXISTS` or `ALTER TABLE ADD COLUMN`
- Never `DROP TABLE`, `DROP COLUMN`, or rename existing columns
- Existing queries in `src/lib/*.ts` must continue to work unchanged

### Settings table pattern (existing)
New settings are plain `INSERT OR REPLACE INTO settings (key, value)` — no migration
needed for new keys. Read with `SELECT value FROM settings WHERE key = ?`. Used for:
- `digipoort_cert_path` (DIG-01)
- `digipoort_endpoint_mode` (DIG-01)

### Rust command registration pattern (existing)
All new Tauri commands must be:
1. Declared with `#[command]` in their module
2. Registered in `lib.rs` via `tauri::generate_handler![...]`
3. Accessible from frontend via `invoke('command_name', args)`

### Testing approach (existing pattern)
- Unit tests live in `src/lib/*.test.ts` (Vitest)
- Pure logic functions (like `btwValidatie.ts`) should have full unit test coverage
- Integration tests (full DB) are not yet present; stick to unit tests for now
- Rust has no tests currently; basic `#[cfg(test)]` tests for payload construction
  would be valuable for DIG-01

---

## Sources

| Source | Confidence | What it informed |
|--------|-----------|-----------------|
| Live codebase — `src/lib/btw.ts` | HIGH | BtwRubrieken types, calcRubriekenLive, existing validation data |
| Live codebase — `src/lib/grootboek.ts` | HIGH | Running balance query reuse for RECON-01 |
| Live codebase — `src-tauri/src/lib.rs` | HIGH | Command registration pattern for DIG-01 |
| Live codebase — `src-tauri/migrations/*.sql` | HIGH | Schema state, btw_periods columns already present |
| Live codebase — `src/components/btw/BtwPage.tsx` | HIGH | BTW-06 and DIG-01 integration points |
| `tauri.conf.json` bundle config | HIGH | WIN-01: targets="all" already set, NSIS ready |
| Tauri 2.x docs — tauri-action | MEDIUM | GitHub Actions integration for builds |
| PROJECT.md | HIGH | Digipoort API uncertainty flagged; DIG-01 risk assessment |

