# Stack Research

**Domain:** Dutch Desktop Bookkeeping App (Taxy)
**Last updated:** 2026-05-07 (v2.0 additions)
**v1.0 Researched:** 2026-05-02

---

## v2.0 ADDITIONS — New Features Only

> Existing stack (Tauri 2.x, React, TypeScript, Vite, Vitest, SQLite via tauri-plugin-sql, tauri-plugin-fs, decimal.js, react-hook-form, zod, react-router-dom, Tailwind CSS 4) is unchanged. This section documents ONLY what v2.0 adds.

### Overview

| Feature | New Rust crates | New npm packages | New CI/config |
|---------|----------------|-----------------|---------------|
| Digipoort REST submission | `reqwest`, `quick-xml`, `tauri-plugin-store` | `@tauri-apps/plugin-store` | none |
| Windows NSIS installer | none | none | `.github/workflows/release.yml` |
| BTW validation UI | none | none | none |
| Bank balance reconciliation | none | none | none |

### Feature 1: Digipoort REST API Submission

#### Protocol

The **new Digipoort** (live November 2025; old WUS/SOAP koppelvlak retires April 1, 2026) uses:
- **Transport**: HTTPS REST
- **Authentication**: PKIoverheid client certificate — mutual TLS using PKCS#12 `.p12`/`.pfx` file
- **Payload format**: **XBRL/XML** — Standard Business Reporting (SBR) instance document conforming to the Dutch NL Taxonomy (NT20/NT21) OmzetBelasting schema. NOT JSON. ~15–20 XML elements for a quarterly OB aangifte.

**⚠️ API spec access**: The exact endpoint URLs, OAS spec, and field names are behind registration at `aansluiten.procesinfrastructuur.nl`. Implementation phase must start with obtaining the spec. A test/preprod environment is available via registration.

#### Rust Crates to Add

| Crate | Version | Purpose | Why not alternative |
|-------|---------|---------|-------------------|
| `reqwest` | `0.13.3` | HTTPS client for Digipoort REST call | Standard Rust async HTTP; tokio already present; `0.13` defaults to rustls but `native-tls` feature enables PKCS#12 identity loading |
| `quick-xml` | `0.39.4` | Build the XBRL/XML OB aangifte document | Fixed ~15-element schema; no full XBRL processor needed; quick-xml is sufficient |
| `tauri-plugin-store` | `2.4.3` | Persist Digipoort cert path, OIN, RSIN settings | Needed to remember config across launches; lighter than stronghold |

**reqwest features required:**
```toml
reqwest = { version = "0.13", features = ["native-tls", "json", "multipart"] }
```
- `native-tls` is **required** for `Identity::from_pkcs12_der()` — rustls (the default) cannot load PKCS#12 format; PKIoverheid certs are delivered as `.p12`
- `json` — parse any JSON status responses from Digipoort
- `multipart` — Digipoort REST may require multipart submission

**Cargo.toml additions:**
```toml
reqwest           = { version = "0.13", features = ["native-tls", "json", "multipart"] }
quick-xml         = { version = "0.39", features = ["serialize"] }
tauri-plugin-store = "2"
```

**Why NOT alternatives:**
- `tauri-plugin-http`: Exposes reqwest to JS side only — cannot configure mTLS client certs from JS; Digipoort call must be a Rust `#[tauri::command]`
- `rustls` direct: Cannot load `.p12` PKCS#12 files; native-tls uses OS TLS stack and supports PKCS#12 natively
- `openssl` crate: Cross-platform build pain on Windows MSVC; native-tls is cleaner
- Full XBRL library: None exists usably in Rust; quick-xml element writing is sufficient for the fixed OB schema
- `tauri-plugin-stronghold` for passphrase: Over-engineered for v2.0 — ask passphrase on each submission

#### npm additions
```json
"@tauri-apps/plugin-store": "^2"
```

#### tauri.conf.json additions
```json
"plugins": {
  "store": {}
}
```

#### Architecture note
Digipoort submission **must** be a Rust `#[tauri::command]`, not a JS fetch:
1. Client cert loading requires filesystem access to `.p12`
2. PKI private key must not leave the Rust process
3. `reqwest::Identity` is not serializable to JS

---

### Feature 2: Windows 10+ NSIS Installer

#### Recommended approach: GitHub Actions `windows-latest` runner

**Do NOT cross-compile from macOS.** Tauri docs state macOS→Windows cross-compilation "is not tested as much... should only be used as a last resort." Use a native `windows-latest` runner in CI instead.

#### New file: `.github/workflows/release.yml`

```yaml
name: Release
on:
  push:
    tags: ['v*']

jobs:
  build:
    permissions:
      contents: write
    strategy:
      fail-fast: false
      matrix:
        include:
          - platform: macos-latest
            args: '--target aarch64-apple-darwin'
          - platform: macos-latest
            args: '--target x86_64-apple-darwin'
          - platform: windows-latest
            args: ''
    runs-on: ${{ matrix.platform }}
    steps:
      - uses: actions/checkout@v4
      - uses: actions/setup-node@v4
        with:
          node-version: lts/*
      - uses: dtolnay/rust-toolchain@stable
        with:
          targets: ${{ matrix.platform == 'macos-latest' && 'aarch64-apple-darwin,x86_64-apple-darwin' || '' }}
      - run: npm ci
      - uses: tauri-apps/tauri-action@v1
        env:
          GITHUB_TOKEN: ${{ secrets.GITHUB_TOKEN }}
        with:
          tagName: v__VERSION__
          releaseName: 'Taxy v__VERSION__'
          releaseDraft: true
          args: ${{ matrix.args }}
```

#### tauri.conf.json addition (Windows NSIS config)

```json
"bundle": {
  "windows": {
    "nsis": {
      "installMode": "currentUser"
    }
  }
}
```

`currentUser` avoids UAC elevation — appropriate for a personal bookkeeping tool.

#### What doesn't change in Rust

Nothing. All existing crates (`rusqlite` with `bundled`, tauri plugins) compile cleanly on Windows MSVC via the `windows-latest` runner. No Rust code changes.

#### WebView2

Already configured in tauri.conf.json: `"webviewInstallMode": {"type": "downloadBootstrapper", "silent": true}`. WebView2 ships with Windows 11 and most Windows 10 22H2+ installs; the bootstrapper handles the rest silently.

#### CI versions
| Tool | Version |
|------|---------|
| `tauri-apps/tauri-action` | `v1` (action-v0.6.2, 2026-03-14) |
| `dtolnay/rust-toolchain` | `stable` |
| `actions/checkout` | `v4` |
| `actions/setup-node` | `v4` |

---

### Feature 3: BTW Aangifte Validation UI

**No new libraries required.**

- Deadline calculation: Dutch BTW quarterly deadline = last day of month following quarter end (Q1→Apr 30, Q2→Jul 31, Q3→Oct 31, Q4→Jan 31). Trivial `Date` math in TypeScript — no `date-fns` needed.
- Period validation: existing `tauri-plugin-sql` queries.
- Amount to pay/receive: existing `decimal.js` eurocent arithmetic.
- UI: existing React + Tailwind component patterns.

**Do NOT add:** `date-fns` (overkill for simple calendar math), dedicated tax library (none exist for NL BTW).

---

### Feature 4: Bank Balance Reconciliation View

**No new libraries required.**

- SQL: cumulative `SUM()` window query on existing `splits`/`journal_entries` tables for account 1010
- Display: existing `decimal.js` for eurocent → EUR formatting
- UI: plain table with existing Tailwind styling

**Do NOT add:** TanStack Table (existing data set is small; plain `<table>` sufficient), charting libraries (running balance table suffices for v2.0).

---

### Complete v2.0 Additions

**Cargo.toml (src-tauri/Cargo.toml) — ADD:**
```toml
reqwest            = { version = "0.13", features = ["native-tls", "json", "multipart"] }
quick-xml          = { version = "0.39", features = ["serialize"] }
tauri-plugin-store = "2"
```

**package.json — ADD to dependencies:**
```json
"@tauri-apps/plugin-store": "^2"
```

**New files:**
```
.github/workflows/release.yml    # GitHub Actions multi-platform build + release
```

**tauri.conf.json — ADD:**
```json
// In bundle.windows:
"nsis": { "installMode": "currentUser" }
// In plugins:
"store": {}
```

### What NOT to Add (Anti-Additions)

| Candidate | Why Not |
|-----------|---------|
| `tauri-plugin-http` | Can't configure mTLS client certs from JS; Digipoort must be Rust-side |
| `rustls` direct | Can't load PKCS#12 `.p12`; PKIoverheid cert format requires native-tls |
| `openssl` crate | Cross-platform MSVC build pain; native-tls is cleaner |
| XBRL Rust library | Doesn't exist usably; quick-xml sufficient for fixed OB schema |
| `date-fns` | Standard `Date` sufficient for BTW deadline math |
| `recharts`/`Chart.js` | Not needed for reconciliation v2.0 — table suffices |
| TanStack Table | Overkill for single-account running balance |
| `tauri-plugin-stronghold` | Over-engineered for cert passphrase in v2.0 |
| `cargo-xwin` + macOS NSIS cross-compile | "Last resort" per Tauri docs; use `windows-latest` runner |
| WiX MSI format | Windows-only build; NSIS is sufficient and cross-platform in CI |

### v2.0 Version Reference

| Addition | Version | Verified |
|----------|---------|---------|
| `reqwest` | 0.13.3 | crates.io 2026-05-07 |
| `quick-xml` | 0.39.4 | crates.io 2026-05-07 |
| `tauri-plugin-store` | 2.4.3 | crates.io 2026-05-07 |
| `native-tls` (transitive) | 0.2.18 | crates.io 2026-05-07 |
| `@tauri-apps/plugin-store` | ^2 | npm 2026-05-07 |
| `tauri-apps/tauri-action` | v1 (action-v0.6.2) | GitHub 2026-03-14 |

### v2.0 Sources

| Claim | Source | Confidence |
|-------|--------|-----------|
| reqwest `Identity::from_pkcs12_der()` requires `native-tls` feature | Context7 `/websites/rs_reqwest_0_13_2_reqwest` | HIGH |
| reqwest defaults to rustls (not native-tls) | Context7 reqwest README | HIGH |
| New Digipoort live Nov 2025; WUS ends Apr 1, 2026 | logius.nl/digipoort | HIGH |
| New Digipoort uses HTTPS REST transport | logius.nl "NIEUWE DIGIPOORT" section | HIGH |
| BTW payload is XBRL/XML (SBR standard) | sbr-nl.nl confirms iXBRL/XBRL domain | MEDIUM |
| API spec behind registration, not publicly browsable | aansluiten.procesinfrastructuur.nl | HIGH |
| NSIS cross-platform; `.msi` Windows-only | Tauri docs `v2.tauri.app/distribute/windows-installer/` | HIGH |
| macOS→Windows cross-compile "last resort" | Tauri docs same page | HIGH |
| `tauri-plugin-http` no mTLS cert config from JS | tauri-apps/plugins-workspace README | HIGH |
| `tauri-apps/tauri-action@v1` matrix pattern | tauri-action README, action-v0.6.2 | HIGH |
| `installMode: currentUser` avoids UAC | Tauri NSIS config reference | HIGH |

---

## v1.0 BASELINE STACK (reference, do not re-research)

---

## Recommended Stack

### Core Technologies

| Technology | Version | Purpose | Why Recommended |
|------------|---------|---------|-----------------|
| **Tauri v2** | 2.11.0 (2026-04-30) | Desktop app shell | Rust backend + web frontend; ~10 MB installer vs ~120 MB for Electron; native OS webview; strong security model (command allowlisting); active v2 stable; ideal Rust layer for PKI/Digipoort |
| **TypeScript** | 6.0.3 | Frontend language | Type safety critical for accounting math and Dutch field names |
| **React** | 19.2.5 | UI framework | Dominant ecosystem, great data-table and form libraries; works seamlessly with Tauri's Vite scaffolding |
| **Vite** | 8.0.10 | Build tool / dev server | Official Tauri v2 frontend toolchain; sub-second HMR in dev |
| **SQLite** (via Tauri plugin) | plugin-sql 2.4.0 | Local database | Zero-server, single file, ACID, perfect for one-install/one-admin model; Tauri plugin-sql uses `sqlx` in Rust—no native addons to rebuild |
| **Rust** | stable (1.80+) | Tauri backend commands | Required for Tauri; use it for Digipoort HTTP/PKI, file I/O, heavy computation; keep thin — only what can't run safely in the frontend |

### Database Details

**Use `@tauri-apps/plugin-sql` with SQLite.**

```toml
# src-tauri/Cargo.toml
tauri-plugin-sql = { version = "2", features = ["sqlite"] }
```

```bash
# Frontend
npm install @tauri-apps/plugin-sql
```

The plugin bridges TypeScript → Rust → `sqlx` → SQLite. The DB file lives at:
`$APPDATA/taxy/taxy.db` (Windows) / `~/Library/Application Support/taxy/taxy.db` (macOS) / `~/.local/share/taxy/taxy.db` (Linux).

**No Drizzle ORM at runtime** — the Tauri SQL plugin exposes raw `execute()` / `select()` only; there is no Node.js connection for Drizzle to hook into. Instead:
- Use **drizzle-kit** (`0.31.10`) to *generate* SQL migration files from a schema definition
- Apply those migration files via the Tauri SQL plugin's `execute()` on startup
- Write a thin typed query helper layer in TypeScript (≈300 lines) wrapping `db.select<T>()` with explicit types

This gives schema-as-code for migrations without the runtime ORM overhead.

---

## Supporting Libraries

### Financial Arithmetic

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| **decimal.js** | 10.6.0 | All monetary math | **Never use JavaScript `number` for money.** `0.1 + 0.2 = 0.30000000000000004`. decimal.js gives arbitrary-precision fixed-point math. Store cents as `INTEGER` in SQLite (e.g. `12345` = €123.45); use decimal.js only in computation layer. |

### Frontend UI

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| **shadcn/ui** | (CLI, uses Radix UI + Tailwind) | Component library | Copy-paste components, no runtime dependency, fully customisable; perfect for a data-dense accounting UI |
| **Tailwind CSS** | 4.2.4 | Styling | Works out of the box with Vite + shadcn |
| **@radix-ui/react-dialog** | 1.1.15 | Accessible modals | Pulled in by shadcn; zero-config accessibility |
| **@tanstack/react-table** | 8.21.3 | Journal / ledger tables | Headless, virtualised, sortable — essential for displaying boekingen and grootboek |
| **react-hook-form** | 7.75.0 | Entry forms | Performant uncontrolled forms for journal entry input |
| **zod** | 4.4.2 | Schema validation | Validate journal entries (debet = credit, valid rekening, etc.) at form level |
| **zustand** | 5.0.12 | Client state | Lightweight state for current period, filters, UI state; no Redux boilerplate |
| **recharts** | 3.8.1 | P&L charts | React-native charts for balance sheet / winst-en-verlies visualisation |
| **react-router-dom** | 7.14.2 | In-app routing | Navigate between Journal, Grootboek, Reports, BTW screens |

### Data Import (e-boekhouden)

| Library | Version | Purpose | Why |
|---------|---------|---------|-----|
| **PapaParse** | 5.5.3 | CSV parsing | e-boekhouden exports CSV; PapaParse is the de-facto standard, handles encoding edge cases |
| **xlsx (SheetJS)** | 0.18.5 | Excel parsing | e-boekhouden also exports XLS/XLSX; SheetJS covers all Excel variants |

> ⚠️ **SheetJS licensing note:** SheetJS Community Edition (xlsx on npm) is still Apache 2.0 for the version on npm. The upstream repo moved to a proprietary licence for newer features. Pin to `0.18.5` which is still the community edition. If licensing is a concern, evaluate **exceljs** as an alternative (MIT, `v4.4.0`).

### BTW Aangifte / Digipoort

| Component | Approach | Details |
|-----------|----------|---------|
| **BTW calculation** | Custom TypeScript | Classify each journal entry by BTW-code (21% / 9% / 0% / vrijgesteld); aggregate per quarter into `OB` declaration fields (1a, 1b, 1c, 1d, 1e, 4a, 4b, 5b). Pure arithmetic — no library needed. |
| **BTW form prefill** | Custom XML/HTML template | Generate a human-readable prefilled summary PDF or HTML; optionally generate the XBRL instance document for submission. |
| **Digipoort submission** | **Rust backend, custom** | See critical warning below. |

---

## Digipoort / New API — Critical Warning ⚠️

**The old Digipoort (WUS 2.0 SOAP) shut down March 31, 2026.** All clients must migrate to the **nieuwe Digipoort**.

Key facts gathered:
- The WUS 2.0 TypeScript implementation `pkortekaas/wus-js` (last updated Aug 2024) targets the **deprecated** protocol — **do not use**.
- The new Digipoort API protocol is being rolled out; Logius documentation is incomplete as of research date (2026-05-02). The migration guidance for WUS users refers to new REST-based endpoints.
- PKIoverheid certificates are still required (mTLS client authentication).
- The XBRL payload format for BTW aangifte (`omzetbelasting`) has not changed structurally.
- The only public reference implementation for the new protocol is a C# sample (`mrijntjes/DigipoortWus2026`, updated Nov 2025).

**Recommended approach:**

1. **Implement Digipoort in the Rust layer** using:
   - `reqwest` (with `rustls-tls` feature) for HTTPS
   - `pkcs12` crate for loading the user's PKIoverheid `.p12` certificate
   - `quick-xml` for constructing the XBRL/XML payload

2. **Make Digipoort opt-in / phase 2.** Phase 1 delivers correct BTW calculation + a printable/downloadable form. Manual submission at `mijnbelastingdienst.nl` is a valid fallback for the target users (sole proprietors, low volume).

3. **Flag for deeper research** before building Digipoort submission: obtain a Digipoort pre-production ("preprod") environment account and the new WSDL/OpenAPI spec from Logius.

**Confidence on Digipoort: LOW.** The new protocol documentation was not publicly accessible as of research date. Building this correctly requires direct Logius documentation.

---

## What NOT to Use

| Technology | Why Not |
|------------|---------|
| **Electron** | Ships bundled Chromium (~80 MB base), resulting in ~120–180 MB installer. Overkill for a local accounting tool with ~20 users. Tauri produces a ~5–12 MB installer with identical DX. |
| **better-sqlite3** | Node.js native module. Works in Electron but requires rebuilding on every Electron/Node version. Tauri's Rust-native sqlx avoids this entirely. |
| **Drizzle ORM at runtime** | Requires a Node.js connection driver. Tauri's SQL plugin is a Rust-side bridge — no Node.js in the process. Use drizzle-kit for migrations only. |
| **medici** | Double-entry ledger library for Node.js + MongoDB. Requires MongoDB (server process). Incompatible with local-only, no-server constraint. |
| **Float arithmetic (`number`)** | `0.1 + 0.2 !== 0.3`. All euro amounts must go through `decimal.js` or be stored/computed as integer cents. Floating-point errors in tax calculations are legally and practically unacceptable. |
| **WUS 2.0 / pkortekaas/wus-js** | Targets the deprecated old Digipoort protocol which shut down March 31, 2026. |
| **Cloud/SaaS database** | Supabase, PlanetScale, etc. — explicitly out of scope. All data must stay local. |
| **React Query / SWR** | No server to query. Data fetching is synchronous SQLite access; zustand + direct DB calls are sufficient. |
| **Prisma** | Requires Node.js query engine binary. Incompatible with Tauri. |
| **Tauri v1** | v1 is in maintenance mode only. v2 (stable since Oct 2024, actively maintained) is the correct baseline. |

---

## Accounting Engine — Custom Implementation Required

No mature, actively maintained TypeScript double-entry library exists that fits this project. Build a thin custom engine (~500 lines TypeScript):

### Schema (SQLite — integer cents throughout)

```sql
CREATE TABLE accounts (
  id          INTEGER PRIMARY KEY,
  code        TEXT NOT NULL UNIQUE,   -- e.g. "1300" (debiteuren)
  name        TEXT NOT NULL,
  type        TEXT NOT NULL,          -- 'activa'|'passiva'|'eigen_vermogen'|'baten'|'lasten'
  btw_code    TEXT,                   -- '21'|'9'|'0'|'vrij'|null
  is_system   INTEGER DEFAULT 0,
  created_at  TEXT NOT NULL
);

CREATE TABLE journal_entries (
  id          INTEGER PRIMARY KEY,
  date        TEXT NOT NULL,          -- ISO 8601
  description TEXT NOT NULL,
  reference   TEXT,                   -- invoice number, etc.
  created_at  TEXT NOT NULL
);

CREATE TABLE journal_lines (
  id          INTEGER PRIMARY KEY,
  entry_id    INTEGER NOT NULL REFERENCES journal_entries(id),
  account_id  INTEGER NOT NULL REFERENCES accounts(id),
  debet_cents INTEGER NOT NULL DEFAULT 0,
  credit_cents INTEGER NOT NULL DEFAULT 0,
  btw_cents   INTEGER NOT NULL DEFAULT 0,
  btw_rate    TEXT                     -- '21'|'9'|'0'|null
);
```

### Invariants to enforce at write time

```typescript
// 1. Every entry must balance: sum(debet) === sum(credit)
// 2. debet_cents >= 0, credit_cents >= 0, not both nonzero on same line
// 3. btw_cents is derived (not user-entered), computed from net * btw_rate
// 4. All arithmetic via decimal.js before converting to integer cents
```

### Dutch RGS / Standard Rekeningschema

Seed the `accounts` table on first launch with a standard Dutch chart of accounts based on **RGS (Referentie GrootboekSchema)** or the VEA schema. RGS is the official Dutch standard maintained by SBR-NL. The BTW rekeningen map directly to OB-aangifte fields:

| Rekening | OB-veld |
|----------|---------|
| 1510 (BTW te betalen 21%) | Rubriek 1a |
| 1511 (BTW te betalen 9%) | Rubriek 1b |
| 1513 (Voorbelasting) | Rubriek 5b |

---

## Installation Summary

```bash
# Create Tauri project
npm create tauri-app@latest taxy -- --template react-ts

# Core Tauri plugins
npm install @tauri-apps/api@^2
npm install @tauri-apps/plugin-sql@^2
cargo add tauri-plugin-sql --features sqlite  # in src-tauri/

# Financial math
npm install decimal.js@^10

# UI
npm install tailwindcss@^4 @tanstack/react-table@^8
npm install react-hook-form@^7 zod@^4
npm install zustand@^5 recharts@^3
npm install react-router-dom@^7
npx shadcn@latest init  # sets up shadcn components

# Data import
npm install papaparse@^5 xlsx@0.18.5
npm install -D @types/papaparse

# Dev / migrations
npm install -D drizzle-kit@^0.31 typescript@^6
```

---

## Alternatives Considered

| Category | Recommended | Alternative | Why Not Chosen |
|----------|-------------|-------------|----------------|
| Desktop shell | Tauri v2 | Electron 41 | 10× larger installer; no Rust layer for PKI/Digipoort |
| Database | SQLite (sqlx/plugin-sql) | IndexedDB | No SQL, no transactions, hard to query for accounting reports |
| Database | SQLite | PostgreSQL embedded | No mature embedded Postgres for desktop; over-engineered |
| ORM | drizzle-kit (migrations only) | Prisma | Requires Node.js query engine binary, incompatible with Tauri |
| Accounting lib | Custom TypeScript | medici | Requires MongoDB; server-based |
| Money math | decimal.js | big.js | decimal.js has more operations (exp, pow); established in finance |
| UI components | shadcn/ui + Radix | Ant Design | Ant Design is large, Chinese-market-focused; shadcn gives full control |
| Charts | recharts | Chart.js | recharts is React-native, better integration; Chart.js needs canvas wrapper |
| State | zustand | Redux Toolkit | Redux is overkill for a single-user desktop app with no async server state |
| CSV | PapaParse | csv-parse | PapaParse works in browser context (Tauri frontend); csv-parse is Node.js |

---

## Sources

| Source | URL | Confidence |
|--------|-----|------------|
| Tauri v2 latest release | https://github.com/tauri-apps/tauri/releases | HIGH |
| Tauri plugin-sql docs | https://v2.tauri.app/plugin/sql | HIGH |
| Tauri v2 SQLite feature | Cargo.toml in tauri-plugin-sql repo | HIGH |
| better-sqlite3 docs | https://context7.com (wiselibs/better-sqlite3) | HIGH |
| Drizzle ORM SQLite | https://context7.com (drizzle-team/drizzle-orm) | HIGH |
| SBR-NL new Digipoort migration news | https://www.sbr-nl.nl | MEDIUM |
| Digipoort 2026 C# sample | https://github.com/mrijntjes/DigipoortWus2026 | MEDIUM |
| wus-js TypeScript (deprecated) | https://github.com/pkortekaas/wus-js | HIGH (confirmed deprecated) |
| New Digipoort API spec | Not publicly found as of 2026-05-02 | LOW — needs direct Logius contact |
| All npm package versions | registry.npmjs.org | HIGH |
| GitHub release APIs | api.github.com | HIGH |
