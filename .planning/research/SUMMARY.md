# Research Summary — Taxy

**Project:** Taxy — Dutch Desktop Bookkeeping for Eenmanszaken
**Domain:** Local desktop double-entry bookkeeping (NL BTW compliance)
**Researched:** 2026-05-02
**Confidence:** HIGH (core stack + architecture + pitfalls) · LOW (Digipoort new protocol)

---

## Executive Summary

Taxy is a local desktop bookkeeping application for Dutch sole proprietors (eenmanszaken/ZZP) who want correct double-entry accounting and quarterly BTW aangifte without a SaaS subscription. The right way to build this is well-documented: a **Tauri v2 desktop shell** wrapping a **React/TypeScript frontend** backed by a **SQLite database** using the industry-standard **transaction + splits data model** with all amounts stored as integer eurocents. There are no libraries that do the accounting engine for you — a ~500 line custom TypeScript engine is the correct approach. The architecture is clean: Ledger Core is the single source of truth; BTW Engine and Report Engine are read-only consumers that derive their outputs from ledger splits tagged with BTW codes.

The two biggest technical risks are monetary precision and Digipoort. Floating-point money storage and inadequate enforcement of the double-entry invariant (Σ debits = Σ credits) are catastrophic and impossible to fix retroactively — both must be solved in Phase 1. Digipoort submission is the other hard problem: the old WUS 2.0 SOAP protocol shut down March 31, 2026 and the new REST-based Digipoort is incompletely documented. **Digipoort must be deferred to a later phase** and treated as a dedicated research spike; a printable prefilled BTW form + manual entry at mijnbelastingdienst.nl is an acceptable and complete v1 experience for the target users.

The recommended build order is strict: data layer → ledger core engine → journal entry UI → reports → BTW engine → e-boekhouden import → Digipoort. Each phase has hard dependencies on the previous. Do not start Digipoort until the BTW Engine produces correct, tested output from known-good transactions. The BTW rubriek mapping (1a, 1b, 1e, 5b, 5c, 5e) must be unit-tested against manually calculated aangifte examples before any UI is built on top.

---

## Key Findings

### Recommended Stack

The stack is fully resolved. Tauri v2 (not Electron) is the only correct desktop choice: ~10 MB installer vs ~120 MB, native OS webview, and a Rust backend that will be needed for Digipoort PKI handling. SQLite via the `@tauri-apps/plugin-sql` plugin (Rust-native sqlx) eliminates the Node.js native module rebuild problem. Use `drizzle-kit` to generate SQL migration files, but do NOT use Drizzle ORM at runtime — there is no Node.js connection in Tauri.

**Core technologies:**

| Technology | Version | Purpose | Why |
|------------|---------|---------|-----|
| **Tauri v2** | 2.11.0 | Desktop app shell | Rust backend for PKI/Digipoort; ~10 MB installer; no Chrome bundle |
| **React 19 + TypeScript 6** | 19.2.5 / 6.0.3 | Frontend | Type safety critical for Dutch field names + accounting math |
| **Vite 8** | 8.0.10 | Build tool | Official Tauri v2 toolchain; sub-second HMR |
| **SQLite** (plugin-sql) | plugin 2.4.0 | Local database | Zero-server, ACID, single file; ideal for one-install/one-admin |
| **decimal.js** | 10.6.0 | Monetary math | Never use JS `number` for money — `0.1 + 0.2 ≠ 0.3`; store as INTEGER cents, use decimal.js only in computation layer |
| **@tanstack/react-table 8** | 8.21.3 | Ledger/journal tables | Headless, virtualised, sortable — essential for grootboek views |
| **react-hook-form 7 + zod 4** | 7.75.0 / 4.4.2 | Entry forms + validation | Validate journal entries (Σ=0, valid rekening) at form layer |
| **shadcn/ui + Tailwind 4** | — / 4.2.4 | Component library | Copy-paste components, fully customisable, data-dense accounting UI |
| **zustand 5** | 5.0.12 | Client state | Current period, filters, UI state — no Redux boilerplate |
| **PapaParse 5 + xlsx 0.18.5** | — | CSV/Excel import | e-boekhouden exports; pin xlsx to 0.18.5 (Apache 2.0 community edition) |
| **drizzle-kit** | 0.31.10 | Schema/migrations | Generate SQL migration files only — no runtime ORM |
| **Rust** (stable 1.80+) | — | Tauri backend | Digipoort PKI, file I/O; keep thin — only what can't run in frontend |

**Do NOT use:** Electron, better-sqlite3, Drizzle ORM at runtime, Prisma, medici, WUS 2.0 / pkortekaas/wus-js (deprecated), React Query/SWR, Tauri v1, float arithmetic for money.

---

### Table Stakes Features

Features that must ship in v1 for the product to feel complete and trustworthy:

**Core bookkeeping (must ship together — interdependent):**
- Double-entry journal entries (debet/credit) with grootboekrekening per row
- Standard Dutch rekeningschema (chart of accounts) — seeded on first launch, user-customisable
- Fiscal year + period management (open/close; kwartaal is default)
- P&L report (Winst- en Verliesrekening) for any date range
- Balance sheet (Balans) as-of any date
- Audit trail / dagboek view — read-only chronological journal

**BTW compliance (core product promise):**
- BTW code per split (21% / 9% / 0% / vrijgesteld / inkoop variants)
- BTW calculation per quarter → rubrieken 1a, 1b, 1e, 5a, 5b, 5c, 5e
- Prefilled BTW aangifte form (readable; user copies to Mijn Belastingdienst)
- BTW period soft-lock ("aangifte ingediend" status; warn on edits, don't hard-block)
- KOR flag in bedrijfsinstellingen — disables BTW calc for users below €20K threshold

**Usability & data safety:**
- Search and filter on mutations (date range, rekening, bedrag, omschrijving)
- Debiteuren/crediteuren tracking — invoice log (date, number, amount, BTW code, relation, status)
- Data backup — automatic rolling backup on launch + prominent manual export
- Basic relation storage (naam, BTW-nr, IBAN) — no CRM features

**Migration (required for initial user adoption):**
- e-boekhouden CSV/XLS import — mutations + opening balance
- Opening balance support as a proper balanced journal entry

**Should have (differentiators that raise perceived quality):**
- Digipoort BTW submission — submit directly from app (HIGH complexity; defer to Phase 7)
- KOR threshold indicator — running total + warning when approaching €20K
- BTW aangifte deadline countdown on dashboard
- Cost center (kostenplaats) field per split — optional, low complexity
- BTW suppletie overzicht (correction workflow for filed periods)

**Defer to v2+:**
- Bank import (MT940/CAMT) — manual entry covers the target user
- 1d privégebruik correction wizard — niche; most ZZP won't need it
- EU rubrieken (2b ICP, 3a verlegging) — Dutch-only is sufficient for target users
- OCR / scan & herken — cloud dependency, different product
- Invoice creation / sending — users already have tools

---

### Architecture Approach

Six cleanly bounded components with strict dependency direction. The **Ledger Core** (transaction + splits model) is the canonical source of truth — BTW Engine and Report Engine are **read-only consumers** that derive all output from ledger splits tagged with `btw_code`. BTW is never stored as an independent figure; `btw_periods` is a materialized aggregate, not a source of truth. The Digipoort Adapter is a thin, fully isolated optional module that activates only when the user explicitly submits.

**Major components:**
1. **Data Layer** — SQLite file, schema DDL, migration framework, typed query helpers
2. **Ledger Core** — account CRUD, transaction + splits CRUD, Σ=0 enforcement, balance queries
3. **BTW Engine** — btw_code classification, period aggregation, rubriek mapping, period locking
4. **Report Engine** — P&L, Balans, grootboek overzicht (read-only; no DB writes)
5. **Import Subsystem** — e-boekhouden CSV/Excel parser, account mapper, duplicate detection
6. **Digipoort Adapter** — XBRL builder, WUS 2.0/new-REST client, PKI cert handling, status polling

**Critical data model decisions:**
- **Transaction + Splits** (not separate debit/credit rows): single signed `amount_cents INTEGER` per split; `SUM(splits.amount_cents) = 0` per transaction is trivially checkable
- **Integer eurocents throughout**: `amount_cents INTEGER NOT NULL` — never REAL, never FLOAT
- **BTW tagged at split level**, not transaction level: `btw_code` on each split determines rubriek contribution
- **Signed amounts**: positive = debit, negative = credit; INCOME/LIABILITY/EQUITY negated at display layer
- **Soft deletes + soft period close**: never hard-DELETE; corrections are new entries; filed periods warn on edit, don't hard-block

**Key schema tables:** `accounts`, `transactions`, `splits`, `btw_periods`, `import_batches`, `settings`

---

### Critical Pitfalls

1. **Floating-point money storage** — Store ALL amounts as `INTEGER` eurocents in SQLite. Use `CHECK(typeof(amount_cents) = 'integer')`. Never use REAL/FLOAT/DECIMAL. Use decimal.js in the computation layer before converting to cents. This cannot be fixed retroactively. **Phase 1.**

2. **Double-entry imbalance goes undetected** — Enforce `SUM(splits.amount_cents) = 0` per transaction at the application layer before every commit. Wrap complete split sets in a single SQLite transaction. Add a `verify_balance()` startup check. Never commit partial entries. **Phase 1.**

3. **Factuurstelsel vs. kasstelsel confusion** — Use `invoice_date` (factuurdatum) as the authoritative date for BTW period assignment, NOT payment date. Dutch law (Art. 13 Wet OB) requires factuurstelsel for most businesses. Label it explicitly in the UI. **Phase 1 (model) + Phase 3 (BTW).**

4. **Digipoort: new protocol is incompletely documented** — The old WUS 2.0 SOAP endpoint shut down March 31, 2026. The new Digipoort is REST-based (announced Dec 2025 / launched Nov 2025) but documentation is incomplete. Do NOT build old WUS 2.0. Do NOT assume REST means simple HTTP. Defer Digipoort to its own isolated phase; require a dedicated research spike with Logius documentation before writing any code. **Phase 7.**

5. **SQLite foreign keys disabled by default** — Run `PRAGMA foreign_keys = ON` on every connection open. Also enable `PRAGMA journal_mode = WAL` and `PRAGMA synchronous = NORMAL` for crash safety. These must be in the connection initialization, not just schema creation. **Phase 1.**

6. **e-boekhouden mutation types don't map 1:1 to double-entry** — Each `MutatieSoort` (`FactuurVerstuurd`, `FactuurOntvangen`, `GeldOntvangen`, etc.) implies a specific debet/credit pattern. Build a mapping table: `MutatieSoort → journal entry template`. Also handle historical BTW rates (LAAG_VERK = 6% pre-2019, not 9%). **Phase 6 (import).**

7. **Opening balances must be proper journal entries** — Never implement opening balances as one-sided records. The contra-account is always Eigen Vermogen. Validate that the opening entry itself balances. When importing from e-boekhouden, create opening balance first, then import mutations chronologically. **Phase 2 (model) + Phase 6 (import).**

8. **No automatic backup for local-only data** — Users' financial records are legally required to be retained for 7 years (Art. 52 AWR). Implement automatic rolling backups on every app launch (keep last 10). Provide a prominent manual export button. Do not ship without this. **Phase 1.**

---

## Critical Risks

| Risk | Severity | Mitigation |
|------|----------|------------|
| **Nieuwe Digipoort documentation unavailable** | HIGH — blocks Digipoort submission entirely | Defer to dedicated phase; make it opt-in; prefilled form + manual submission is acceptable v1. Obtain Logius preprod account and OpenAPI/WSDL spec before starting Phase 7. |
| **e-boekhouden CSV format is brittle/undocumented** | MEDIUM — migration path may break | Validate column headers strictly; give clear error messages; support both file export and SOAP API paths. Preview step before import commit. |
| **BTW rubriek mapping errors produce wrong aangifte** | HIGH — legal consequence | Build a lookup table `btw_code → rubriek` matching the official OB-aangifte form. Unit test against manually calculated examples. Cross-check generated output against a hand-filled form. |
| **KOR users receive incorrect BTW output** | MEDIUM — actively misleading | Add KOR flag in bedrijfsinstellingen (Phase 1 schema). Disable BTW aangifte for KOR-active users; show clear explanation. Running total with €20K threshold warning. |
| **XBRL taxonomy version mismatch on submission** | MEDIUM — submission silently fails | Make taxonomy namespace a versioned constant, not hardcoded inline. Check SBR-NL Releasekalender at start of each tax year. Test against Aansluit Suite Digipoort validator. |
| **Digipoort SWO registration required pre-launch** | MEDIUM — can take weeks | Register as software package supplier with Logius before Phase 7 starts. Budget time for the process. |
| **PKIo G4 certificate migration (deadline Nov 2028)** | LOW now / HIGH later | Design cert handling behind an interface. Document G4 migration for users. Don't hardcode cert thumbprints or endpoint URLs. |

---

## Recommended Build Order

The phase sequence is strictly determined by data dependencies. Nothing should be built before its prerequisites are in place and tested.

### Phase 1 — Data Layer Foundation
**Rationale:** Everything else depends on the schema and database infrastructure. Errors here are the hardest to fix later (integer cents, foreign keys, WAL mode, migration versioning).
**Delivers:** Working SQLite database with correct schema, connection initialization, migration framework, automatic backup
**Must avoid:** Float storage (use INTEGER cents always), disabled foreign keys, missing WAL mode, no migration versioning
**Features addressed:** Data safety (Art. 52 AWR backup), settings table (BTW-nr, KOR flag, bedrijfsnaam), schema for all tables
**Research flag:** Standard patterns — skip research phase

### Phase 2 — Ledger Core (Accounting Engine)
**Rationale:** The core invariant (Σ splits = 0, factuurdatum as period key, correct account types) must be proven correct before any UI is built on top.
**Delivers:** Account CRUD with seeded Dutch rekeningschema, transaction + splits CRUD with balance enforcement, trial balance query, opening balance as journal entry
**Must avoid:** Allowing unbalanced entries, mixing P&L and balance sheet accounts, one-sided opening balances
**Features addressed:** Double-entry journal, grootboekrekeningen with Dutch defaults, fiscal year/period model
**Research flag:** Standard patterns — skip research phase

### Phase 3 — Journal Entry UI + Rekeningschema Management
**Rationale:** First feature users touch; validates the data model with real usage. Debet/credit polarity confusion must be addressed here.
**Delivers:** Grootboek account list/edit, journal entry form (transaction header + split rows), grootboek overzicht, trial balance view
**Must avoid:** Confusing debet/credit polarity (add tooltips/simplified mode), missing Dutch locale for dates (DD-MM-YYYY, nl-NL), hard deletes
**Features addressed:** Search/filter on mutations, audit trail / dagboek view, debiteuren/crediteuren tracking, relation storage
**Research flag:** Standard patterns — skip research phase

### Phase 4 — Report Engine
**Rationale:** Read-only; no new writes. P&L and Balans are table stakes — users need these before the product feels like bookkeeping software.
**Delivers:** Winst- en Verliesrekening (arbitrary date range), Balans (as-of date), grootboek overzicht per rekening, print/export
**Must avoid:** Mixing account types in reports, not negating credit-normal accounts for display, no "Activa = Passiva + EV" health check
**Features addressed:** P&L report, balance sheet, grootboek overzicht
**Research flag:** Standard patterns — skip research phase

### Phase 5 — BTW Engine + Aangifte Form
**Rationale:** Core Dutch compliance deliverable. The BTW rubriek mapping is non-trivial and must be tested extensively before any submission path is added.
**Delivers:** BTW code classification, per-quarter rubriek aggregation (1a, 1b, 1e, 5a, 5b, 5c, 5e), prefilled BTW aangifte form UI, period locking, KOR flag enforcement, deadline countdown
**Must avoid:** Wrong rubriek mapping, rounding per-line instead of per-invoice, using payment date instead of invoice date for period assignment, hard-locking periods (use soft lock with warning)
**Features addressed:** BTW aangifte overzicht, quarterly BTW calculation, KOR indicator, aangifte deadline display
**Research flag:** Moderate complexity — consider research spike on rubriek mapping verification against official OB-aangifte form before building

### Phase 6 — e-boekhouden Import
**Rationale:** Required for initial user adoption (migration path). Complex mapping logic that is best built after the ledger core is proven correct.
**Delivers:** CSV/XLS parser, MutatieSoort → journal entry template mapper, account code mapper with fallback UI, opening balance detection, duplicate detection, import preview + confirm, import_batches audit log
**Must avoid:** Treating LAAG_VERK as 9% for pre-2019 entries (it's 6%), ignoring Memoriaal opening balance entries, re-import duplicates, Dutch locale dates/amounts (DD-MM-YYYY, `1.234,56` format)
**Features addressed:** e-boekhouden import, opening balance import, data migration path
**Research flag:** Needs research — e-boekhouden CSV column format should be verified against a real export before implementation; SOAP API path is secondary

### Phase 7 — Digipoort Adapter (opt-in)
**Rationale:** Deferred intentionally. Protocol documentation was incomplete at research date. PKI cert complexity and async submission polling are non-trivial. Phase 7 must begin with a dedicated research spike.
**Delivers:** New Digipoort REST client (Rust layer), XBRL OB-aangifte builder with correct taxonomy version, PKI cert import wizard, mTLS mutual authentication, async status polling, submission log, preprod/conformance testing
**Must avoid:** Building against old WUS 2.0 (dead), assuming synchronous delivery, hardcoding taxonomy version or endpoint URLs, storing cert passphrase in plaintext SQLite, missing SWO registration
**Pre-conditions:** Obtain Logius preprod account + OpenAPI spec, register SWO number, obtain test PKI certificate from Logius test environment
**Features addressed:** Direct Digipoort BTW submission
**Research flag:** MUST research before building — dedicated research spike required; Logius docs were not publicly accessible as of 2026-05-02

---

### Phase Ordering Rationale

- **Phases 1–2 before anything else** because schema and engine errors are retroactively unfixable (float money, wrong invariants, missing WAL mode)
- **Phase 3 (UI) after Phase 2 (engine)** because you need correct queries before forms can save and display correctly
- **Phase 4 (reports) before Phase 5 (BTW)** because reports validate that the ledger core is producing correct balances — a prerequisite for trusting BTW aggregations
- **Phase 6 (import) after Phase 2** because it writes to the ledger; it does not need UI or BTW to be complete
- **Phase 7 (Digipoort) last and isolated** because it's opt-in, depends on Phase 5 output, requires external research, and has no dependencies downward

---

## Confidence Assessment

| Area | Confidence | Notes |
|------|------------|-------|
| Stack | HIGH | All package versions verified against live npm registry and GitHub releases; Tauri v2 stable since Oct 2024 |
| Features | MEDIUM–HIGH | BTW rubrieken from statutory knowledge + Belastingdienst site; e-boekhouden features verified via API docs and website |
| Architecture | HIGH | Verified against GnuCash schema, Odoo NL l10n, ERPNext patterns, Martin Fowler accounting patterns |
| Pitfalls | HIGH | Digipoort/XBRL from live repos + Logius docs; BTW logic from Belastingdienst + e-boekhouden API; SQLite from official docs |
| Digipoort new protocol | LOW | New REST Digipoort documentation was not publicly accessible at research date; only C# sample from Nov 2025 available |

**Overall confidence:** HIGH for Phases 1–6 · LOW for Phase 7

### Gaps to Address

- **Nieuwe Digipoort API spec**: Not publicly available as of 2026-05-02. Must obtain directly from Logius before Phase 7 begins. Contact: aansluiten.procesinfrastructuur.nl. Do not start Phase 7 without this.
- **e-boekhouden CSV column headers**: Exact column names in the UI export are not guaranteed stable. Validate against a real export before Phase 6 implementation starts.
- **XBRL taxonomy version for 2026**: The current nt15 taxonomy reference is documented; verify the 2026 filing year uses the same schemaRef before building the XBRL generator (check sbr-nl.nl Releasekalender).
- **KOR opt-out workflow**: If a user previously had KOR and exits it (exceeds €20K), the BTW aangifte transitions are non-trivial. Research the exact rules before implementing the KOR flag in Phase 5.

---

## Sources

### Primary (HIGH confidence)
- Tauri v2 releases + plugin-sql docs — `https://v2.tauri.app/plugin/sql`, GitHub releases
- GnuCash SQL backend (`gnc-account-sql.cpp`, `gnc-transaction-sql.cpp`) — transaction + splits schema
- Piecash (Python GnuCash API) — double-entry patterns, split model, account types
- Odoo NL localization `l10n_nl_tax_statement` (OCA GitHub) — Dutch BTW rubriek structure (1a–5f)
- ERPNext `journal_entry.py` + `profit_and_loss_statement.py` — P&L report generation patterns
- Logius Digipoort migration (Feb 2026): `https://www.logius.nl/onze-dienstverlening/gegevensuitwisseling/digipoort`
- All npm package versions — registry.npmjs.org

### Secondary (MEDIUM confidence)
- Belastingdienst BTW aangifte overview — rubriek structure and deadlines
- e-boekhouden API docs (Swagger) — `https://api.e-boekhouden.nl/swagger/v1/swagger`
- SBR-NL new Digipoort migration news — `https://www.sbr-nl.nl`
- Martin Fowler — "Patterns for Accounting" (2006) — accounting pattern vocabulary

### Tertiary (LOW confidence)
- `mrijntjes/DigipoortWus2026` (C# sample, Nov 2025) — new Digipoort protocol hints; needs validation against official spec
- `pkortekaas/wus-js` — confirmed deprecated (WUS 2.0, pre-March 2026); useful as reference for protocol mechanics only

---
*Research completed: 2026-05-02*
*Ready for roadmap: yes*
