# Architecture Patterns: Taxy — Dutch Desktop Bookkeeping App

**Domain:** Local desktop double-entry bookkeeping (Dutch eenmanszaak)
**Researched:** 2025-05-02
**Overall confidence:** HIGH (verified against GnuCash schema, Odoo NL localization, Digipoort WUS 2.0 implementations)

---

## Component Overview

The application decomposes into six clearly bounded components. Each has a single
responsibility; the ledger is the canonical source of truth for everything else.

```
┌─────────────────────────────────────────────────────────┐
│                    UI Layer (Desktop Shell)              │
│  Entry forms  │  Reports view  │  BTW aangifte form      │
└───────┬───────┴───────┬────────┴────────┬────────────────┘
        │               │                 │
        ▼               ▼                 ▼
┌───────────────┐  ┌──────────┐  ┌──────────────────────┐
│  Ledger Core  │  │  Report  │  │   BTW Engine          │
│  (journal +   │◄─│  Engine  │  │   (rubriek calculator │
│   accounts)   │  │  (P&L,   │  │    + period lock)     │
└───────┬───────┘  │  Balans) │  └──────────┬────────────┘
        │          └──────────┘             │
        │                                   │
        ▼                                   ▼
┌───────────────┐                ┌──────────────────────┐
│  Data Layer   │                │  Digipoort Adapter   │
│  (SQLite,     │                │  (SOAP/WUS 2.0,      │
│   migrations) │                │   XBRL, PKI cert)    │
└───────────────┘                └──────────────────────┘
        ▲
        │
┌───────────────┐
│ Import        │
│ Subsystem     │
│ (e-boekhouden │
│  CSV/Excel)   │
└───────────────┘
```

### Component Boundaries

| Component | Responsibility | Reads From | Writes To | Talks To |
|-----------|---------------|------------|-----------|----------|
| **Ledger Core** | Journal entries, grootboekrekeningen, double-entry invariant (Σdebit = Σcredit) | Data Layer | Data Layer | — |
| **BTW Engine** | Classify splits by BTW tarief, aggregate per rubriek per period, period locking | Ledger Core (read-only) | btw_periods table | Digipoort Adapter |
| **Report Engine** | P&L, Balans, grootboek overzicht from ledger aggregates | Ledger Core (read-only) | — (renders in memory) | UI Layer |
| **Data Layer** | SQLite file, schema migrations, typed queries | SQLite file | SQLite file | All components |
| **Import Subsystem** | Parse e-boekhouden CSV/Excel, map to journal entries + accounts | Raw files | Ledger Core | — |
| **Digipoort Adapter** | Serialize BTW period as XBRL OB-aangifte, submit via WUS 2.0 SOAP | BTW Engine | submission log | Belastingdienst endpoint |
| **UI Layer** | Forms, navigation, report display | All components | Ledger Core, BTW Engine | User |

**Key invariant:** The BTW Engine and Report Engine are **read-only consumers** of the
ledger. They never write journal entries directly. BTW is derived from ledger data — it
is never stored independently as a separate figure.

---

## Data Model

### Core Principle: Transaction + Splits (the standard model)

The industry-standard approach (used by GnuCash, Odoo, Frappe/ERPNext, piecash) is:

- **One `transactions` row** = the business event (invoice received, payment made, etc.)
- **Two or more `splits` rows** = the legs of the double-entry posting
- **Constraint enforced at application layer:** `SUM(split.amount) = 0` for every transaction  
  (positives = debit, negatives = credit, using signed amounts — the single-entry-of-signed-amounts pattern)

### Schema Sketch (SQLite DDL)

```sql
-- ─────────────────────────────────────────────────────────
-- Rekeningschema (Chart of Accounts)
-- ─────────────────────────────────────────────────────────
CREATE TABLE accounts (
    id          INTEGER PRIMARY KEY,
    code        TEXT NOT NULL UNIQUE,   -- e.g. "1300", "8000" (RGS-aligned)
    name        TEXT NOT NULL,          -- e.g. "Debiteuren", "Omzet"
    type        TEXT NOT NULL           -- ASSET | LIABILITY | EQUITY | INCOME | EXPENSE
                CHECK (type IN ('ASSET','LIABILITY','EQUITY','INCOME','EXPENSE')),
    parent_id   INTEGER REFERENCES accounts(id),  -- hierarchy for grouping
    is_system   INTEGER NOT NULL DEFAULT 0,        -- 1 = part of shipped rekeningschema
    is_active   INTEGER NOT NULL DEFAULT 1,
    description TEXT
);

-- Index for fast trial balance
CREATE INDEX idx_accounts_type ON accounts(type);

-- ─────────────────────────────────────────────────────────
-- Dagboek / Journal Entries
-- ─────────────────────────────────────────────────────────
CREATE TABLE transactions (
    id              INTEGER PRIMARY KEY,
    date            TEXT NOT NULL,              -- ISO-8601 date (YYYY-MM-DD)
    description     TEXT NOT NULL,              -- omschrijving / boekingsomschrijving
    reference       TEXT,                       -- factuur- of betalingskenmerk
    created_at      TEXT NOT NULL DEFAULT (datetime('now')),
    updated_at      TEXT NOT NULL DEFAULT (datetime('now'))
);

CREATE INDEX idx_transactions_date ON transactions(date);

-- ─────────────────────────────────────────────────────────
-- Splits (legs of double-entry; every transaction ≥ 2 splits)
-- ─────────────────────────────────────────────────────────
CREATE TABLE splits (
    id              INTEGER PRIMARY KEY,
    transaction_id  INTEGER NOT NULL REFERENCES transactions(id) ON DELETE CASCADE,
    account_id      INTEGER NOT NULL REFERENCES accounts(id),
    -- Signed amount: positive = debit, negative = credit
    -- Stored as INTEGER (eurocents) to avoid floating-point errors
    amount_cents    INTEGER NOT NULL,
    memo            TEXT,
    -- BTW metadata (NULL if this split does not carry BTW)
    btw_code        TEXT                        -- 'HOOG_VERK_21', 'LAAG_VERK_9', 'GEEN', 'HOOG_INK_21', …
                    CHECK (btw_code IN (
                        'HOOG_VERK_21',         -- 21% omzet (rubriek 1a)
                        'LAAG_VERK_9',          -- 9% omzet (rubriek 1b)
                        'GEEN_VERK_0',          -- 0% / vrijgesteld omzet (rubriek 1e)
                        'HOOG_INK_21',          -- 21% inkoop / voorbelasting (rubriek 5b)
                        'LAAG_INK_9',           -- 9% inkoop / voorbelasting (rubriek 5b)
                        'GEEN',                 -- no BTW (general ledger only)
                        NULL
                    ))
);

CREATE INDEX idx_splits_transaction ON splits(transaction_id);
CREATE INDEX idx_splits_account     ON splits(account_id);
CREATE INDEX idx_splits_btw_code    ON splits(btw_code);   -- for BTW period aggregation

-- ─────────────────────────────────────────────────────────
-- BTW Periods (quarterly)
-- ─────────────────────────────────────────────────────────
CREATE TABLE btw_periods (
    id              INTEGER PRIMARY KEY,
    year            INTEGER NOT NULL,
    quarter         INTEGER NOT NULL CHECK (quarter BETWEEN 1 AND 4),
    -- Aggregated rubriek values (eurocents; NULL until calculated)
    r1a_omzet       INTEGER,   -- leveringen 21%
    r1a_btw         INTEGER,
    r1b_omzet       INTEGER,   -- leveringen 9%
    r1b_btw         INTEGER,
    r1c_omzet       INTEGER,   -- overige tarieven
    r1c_btw         INTEGER,
    r1e_omzet       INTEGER,   -- 0% / vrijgesteld
    r5b_voorbelasting INTEGER, -- aftrekbare voorbelasting
    r5d_kor         INTEGER,   -- kleineondernemersregeling vermindering (manual)
    r5e_schatting   INTEGER,   -- vorige aangifte schatting (manual)
    -- Calculated totals (derived, stored for submission record)
    r5a_subtotaal   INTEGER,   -- r1a_btw + r1b_btw + r1c_btw
    r5c_subtotaal   INTEGER,   -- r5a - r5b
    r5f_totaal      INTEGER,   -- r5c - r5d - r5e
    -- State machine
    status          TEXT NOT NULL DEFAULT 'draft'
                    CHECK (status IN ('draft', 'final', 'submitted')),
    locked_at       TEXT,      -- timestamp when finalized (prevents re-opening)
    submitted_at    TEXT,      -- timestamp of Digipoort delivery
    digipoort_ref   TEXT       -- reference returned by Digipoort on delivery
);

CREATE UNIQUE INDEX idx_btw_periods_year_quarter ON btw_periods(year, quarter);

-- ─────────────────────────────────────────────────────────
-- Import Log (audit trail for e-boekhouden imports)
-- ─────────────────────────────────────────────────────────
CREATE TABLE import_batches (
    id              INTEGER PRIMARY KEY,
    imported_at     TEXT NOT NULL DEFAULT (datetime('now')),
    source_file     TEXT NOT NULL,
    row_count       INTEGER NOT NULL,
    transaction_ids TEXT NOT NULL    -- JSON array of created transaction IDs
);

-- ─────────────────────────────────────────────────────────
-- App Settings (key/value, one row per setting)
-- ─────────────────────────────────────────────────────────
CREATE TABLE settings (
    key     TEXT PRIMARY KEY,
    value   TEXT
);
-- Stored: bedrijfsnaam, BTW-nummer (RSIN/OB-nummer), KvK, IBAN, 
--         schema version, digipoort endpoint preference (preprod/prod)
```

### Why Signed Integer Amounts (not separate debit/credit columns)?

The signed single-column approach (`amount_cents INTEGER`) is recommended because:
- The invariant `SUM(splits.amount_cents) = 0` per transaction is trivially checkable
- Report queries (`SUM(amount_cents) WHERE account.type = 'INCOME'`) are simpler
- Matches GnuCash, Odoo, and every modern implementation (separate debit/credit columns
  are a holdover from paper ledgers and complicate balance queries)

**Convention:** Debit = positive, Credit = negative. Normal balance by account type:
- ASSET / EXPENSE → normal positive (debit balance)
- LIABILITY / EQUITY / INCOME → normal negative (credit balance)
- Reports negate INCOME/LIABILITY/EQUITY values for display (natural sign convention)

---

## BTW Tracking Approach

### Design Decision: Tag Splits, Not Transactions

BTW is tracked **at the split level**, not the transaction level. This is because a single
sale transaction generates two BTW-relevant splits: one for the omzet (rubriek 1a/1b) and
one for the BTW bedrag itself (not a separate rubriek, it flows to 5b as voorbelasting on
purchases). The `btw_code` column on `splits` determines which rubriek each split
contributes to.

### Standard Dutch Transaction Pattern (Verkoop factuur 21%)

```
Transaction: "Factuur #2024-001 - Consultancy dienst", date: 2024-04-15
  Split 1: account=1300 (Debiteuren),     amount_cents=+121000  btw_code=NULL
  Split 2: account=8000 (Omzet diensten), amount_cents=-100000  btw_code='HOOG_VERK_21'
  Split 3: account=1810 (Te betalen BTW), amount_cents=-21000   btw_code='HOOG_VERK_21'
  ─────────────────────────────────────────────────────────────
  SUM = 0 ✓
```

The BTW Engine aggregates all splits with `btw_code='HOOG_VERK_21'` where the account
type is INCOME → rubriek 1a omzet. The paired BTW account (1810) amount becomes rubriek
1a btw. Splits on purchase (inkoop) accounts with `btw_code='HOOG_INK_21'` → rubriek 5b.

### BTW Rubriek Mapping

| btw_code | Rubriek omzet | Rubriek BTW | Tarief |
|----------|---------------|-------------|--------|
| `HOOG_VERK_21` | 1a | 1a | 21% |
| `LAAG_VERK_9` | 1b | 1b | 9% |
| `GEEN_VERK_0` | 1e | — | 0% |
| `HOOG_INK_21` | — | 5b (voorbelasting) | 21% |
| `LAAG_INK_9` | — | 5b (voorbelasting) | 9% |
| `GEEN` | — | — | n/a |

### Period Aggregation Query (example)

```sql
-- Rubriek 1a omzet for Q2 2024
SELECT SUM(s.amount_cents) AS r1a_omzet
FROM splits s
JOIN transactions t ON t.id = s.transaction_id
JOIN accounts a ON a.id = s.account_id
WHERE t.date BETWEEN '2024-04-01' AND '2024-06-30'
  AND s.btw_code = 'HOOG_VERK_21'
  AND a.type = 'INCOME';
```

### Period Locking

Once a BTW period is set to `status='final'`, the BTW Engine should reject any attempt
to post journal entries with dates inside that period. Implement via:
1. Application-layer check before insert (not a DB trigger — keep logic in app)
2. Visual indicator in UI ("Periode afgesloten")

---

## Report Generation

### P&L (Winst- en Verliesrekening)

```sql
-- Net income per account for a date range
SELECT a.code, a.name, SUM(s.amount_cents) AS balance
FROM splits s
JOIN transactions t ON t.id = s.transaction_id
JOIN accounts a ON a.id = s.account_id
WHERE a.type IN ('INCOME', 'EXPENSE')
  AND t.date BETWEEN :from_date AND :to_date
GROUP BY a.id
ORDER BY a.code;
```

- INCOME accounts: negate `balance` for display (credit-normal → show as positive revenue)
- EXPENSE accounts: display `balance` as-is (debit-normal → positive = cost)
- Net profit = SUM(INCOME) − SUM(EXPENSE)

### Balance Sheet (Balans)

```sql
-- All-time balances (balans is cumulative, not period-based)
SELECT a.code, a.name, a.type, SUM(s.amount_cents) AS balance
FROM splits s
JOIN accounts a ON a.id = s.account_id
WHERE a.type IN ('ASSET', 'LIABILITY', 'EQUITY')
  -- Optional: AND t.date <= :as_of_date
GROUP BY a.id
ORDER BY a.code;
```

- ASSET: show `balance` as-is (positive = asset)
- LIABILITY / EQUITY: negate for display (credit-normal)
- Check: SUM(ASSET) = SUM(LIABILITY) + SUM(EQUITY) + net income since last close

### Grootboek Overzicht (Account Detail)

```sql
SELECT t.date, t.description, t.reference, s.amount_cents, s.memo
FROM splits s
JOIN transactions t ON t.id = s.transaction_id
WHERE s.account_id = :account_id
ORDER BY t.date, t.id;
```

With running balance computed in application layer (window function or Python/JS loop).

---

## Data Flow

```
User Input (journal entry form)
        │
        ▼
  [Validation] ← enforce Σ=0, date not in locked period, valid accounts
        │
        ▼
  Ledger Core ──writes──► Data Layer (SQLite)
        │
        ├──► Report Engine (reads splits on demand → P&L / Balans output)
        │
        └──► BTW Engine
                  │ aggregates by rubriek + period
                  ▼
            btw_periods (stored aggregate)
                  │
                  ├──► UI: BTW aangifte form (prefilled rubriek fields)
                  │
                  └──► Digipoort Adapter
                              │ serialize as XBRL OB-aangifte
                              │ sign with PKIoverheid X.509 cert
                              │ SOAP envelope (WUS 2.0)
                              ▼
                        Belastingdienst Digipoort endpoint
                              │
                              └──► status log → btw_periods.digipoort_ref

Import Subsystem:
  e-boekhouden CSV/Excel file
        │
        ▼
  [Parse + Map] → account code lookup/create → journal entries
        │
        ▼
  Ledger Core (same write path as manual entry)
        │
        ▼
  import_batches log (audit trail)
```

---

## Integration Points

### Digipoort (BTW Aangifte Submission)

**Protocol:** WUS 2.0 — SOAP-based web services over HTTPS  
**Payload format:** XBRL (OB-aangifte taxonomy from SBR/Belastingdienst)  
**Authentication:** PKIoverheid X.509 certificate (mutual TLS + XML-DSig message signing)  
**Endpoints:**
- Preprod/conformance: for development and testing (no real submissions)
- Production: `https://digipoort.procesinfrastructuur.nl` (actual filing)

**Integration architecture:**

```
BTW Engine → Digipoort Adapter
  ├── Build XBRL document (BTW rubriek values → OB-aangifte taxonomy)
  ├── Sign XML with private key (XML-DSig, WS-Security)
  ├── Wrap in SOAP envelope (WUS 2.0 delivery message)
  ├── HTTP POST with mutual TLS (PKIoverheid client cert)
  ├── Parse delivery response (kenmerk/reference)
  └── Poll status endpoint until 400/500 status
```

**Key complexity:** Certificate management. Users must obtain a PKIoverheid certificate
(via a TSP such as QuoVadis, KPN, DigiCert NL). The app must support:
- Loading PEM/PFX/P12 certificate files
- Passphrase-protected private keys
- Certificate expiry warnings

**Isolation:** The Digipoort Adapter is a thin, isolated module. All other components
function fully without it. It is activated only when the user explicitly chooses to submit.

**Reference implementations:**
- `pkortekaas/wus-js` — TypeScript/Node WUS 2.0 example (MIT)
- `OpenSBR/DigipoortWusConnection` — official Logius sample code
- `beemsoft/digipoort-microservice` — XBRL + Digipoort Java microservice

### e-boekhouden Import

**Format:** CSV export from e-boekhouden.nl (date, grootboekrekening code, omschrijving, 
debet, credit, BTW-code, relatie)  
**Challenge:** e-boekhouden uses a single-row-per-split format with separate debet/credit
columns — must be mapped to the transaction+splits model. Transactions sharing the same
factuurkenmerk can be grouped.  
**Account mapping:** e-boekhouden account codes may not match app's default rekeningschema;
first import should present a mapping UI or apply best-effort auto-mapping by code.

---

## Build Order

Dependencies flow strictly upward in this list — nothing should be built before its
prerequisites.

### Phase 1 — Data Layer Foundation
**Must be first.** Everything else depends on the schema.
- SQLite database initialization + connection
- Schema DDL (all tables above)
- Migration framework (for schema evolution between versions)
- Settings table + basic app configuration

### Phase 2 — Ledger Core (Accounting Engine)
**Must precede reports and BTW.**
- Account CRUD (with default Dutch rekeningschema pre-loaded)
- Transaction + splits CRUD with Σ=0 validation
- Account balance queries (trial balance)
- Account hierarchy (parent/child for grouping in reports)

### Phase 3 — UI: Journal Entry + Rekeningschema
**Requires Phase 2.** First functional user-facing feature.
- Grootboek account list / edit
- Journal entry form (transaction header + split rows, running balance display)
- Grootboek overzicht (account detail ledger view)
- Basic trial balance view

### Phase 4 — Report Engine
**Requires Phase 2.** Read-only; no new writes.
- P&L (Winst- en Verliesrekening) for arbitrary date range
- Balans (as-of date)
- Report UI (table display, period selector, print/export to PDF)

### Phase 5 — BTW Engine
**Requires Phase 2 (reads ledger) + Phase 3 (BTW codes on splits).**
- BTW code classification logic (btw_code on splits)
- Period detection (Q1–Q4 based on transaction dates)
- Rubriek aggregation queries (1a, 1b, 1e, 5b)
- btw_periods calculation + storage
- KOR/schatting manual adjustments (5d, 5e)
- Period locking (prevent posting into finalized periods)
- BTW aangifte form UI (rubriek display, manual overrides)

### Phase 6 — Import Subsystem
**Requires Phase 2 (writes to ledger).**
- e-boekhouden CSV parser
- Account code mapper (code lookup + fallback UI)
- Duplicate detection (prevent re-importing same transactions)
- Import preview + confirm flow
- import_batches audit log

### Phase 7 — Digipoort Adapter (optional)
**Requires Phase 5 (needs finalized BTW period).**
- Certificate loading (PEM/P12/PFX)
- XBRL OB-aangifte document builder
- WUS 2.0 SOAP client + XML-DSig signing
- Delivery + status polling
- Submission log + status display in UI
- Preprod/conformance testing support

---

## Anti-Patterns to Avoid

### 1. Storing BTW as a Separate Top-Level Entity
**What goes wrong:** Creating a `btw_entries` table that stores BTW independently from
journal entries. Leads to drift between ledger and BTW — the two disagree, and you can't
reconcile them.  
**Instead:** BTW is always derived from splits tagged with `btw_code`. The `btw_periods`
table is a materialized aggregate, not a source of truth.

### 2. Floating-Point Money Storage
**What goes wrong:** Storing amounts as `REAL` or `FLOAT` leads to rounding errors that
accumulate and break the Σ=0 invariant.  
**Instead:** Store all amounts as `INTEGER` eurocents. Display layer divides by 100 for
rendering.

### 3. Separate Debit/Credit Columns
**What goes wrong:** `amount_debit REAL, amount_credit REAL` requires nulls and
conditional logic everywhere. Queries become `COALESCE(debit,0) - COALESCE(credit,0)`.  
**Instead:** Single signed integer column. Application enforces sign convention.

### 4. Treating Accounts as Flat List
**What goes wrong:** No parent hierarchy means you can't group accounts into sections
(Vaste Activa, Vlottende Activa, etc.) for the Balans report without hardcoding ranges.  
**Instead:** `parent_id` self-reference from the start. Default rekeningschema ships with
hierarchy pre-populated. Reports traverse the tree for grouping.

### 5. Writing BTW or Report Logic Directly to the Ledger Layer
**What goes wrong:** Coupling report queries to the data access layer makes testing hard
and forces UI changes to touch the database code.  
**Instead:** Data Layer exposes typed query methods (repositories). Report Engine and BTW
Engine call these methods — they do not build their own SQL.

### 6. Allowing Period Re-opening After Submission
**What goes wrong:** Editing journal entries after a BTW period is filed with Digipoort
creates a discrepancy between what was submitted and what the ledger shows.  
**Instead:** Period locking is enforced at the application layer. If corrections are
needed post-submission, a new corrective journal entry is posted in the current open
period (standard accounting practice: no retroactive edits).

---

## Scalability Considerations

This is a single-user local app; performance is not a concern at the target scale
(< 1,000 transactions/year). However:

| Concern | Approach |
|---------|----------|
| Large import (multi-year history) | Import in a single SQLite transaction; show progress |
| Slow reports | Add composite index on `(account_id, date)` across splits+transactions join if needed |
| Schema migrations | Store version in `settings` table; run migrations on startup |
| Data backup | App should expose "Export SQLite file" as backup mechanism; single-file DB makes this trivial |

---

## Sources

| Source | Confidence | What it informed |
|--------|-----------|-----------------|
| GnuCash SQL backend source (`gnc-account-sql.cpp`, `gnc-transaction-sql.cpp`) | HIGH | Accounts + transaction/splits schema design |
| Piecash (Python GnuCash API) — Context7 `/sdementen/piecash` | HIGH | Double-entry patterns, split model, account types |
| Odoo NL localization — `l10n_nl_tax_statement` (OCA GitHub) | HIGH | Dutch BTW rubriek structure (1a–5f), period lifecycle |
| ERPNext `journal_entry.py` + `profit_and_loss_statement.py` | HIGH | P&L report generation pattern from ledger aggregates |
| `pkortekaas/wus-js` README | HIGH | Digipoort WUS 2.0 protocol, PKIoverheid cert requirement |
| `OpenSBR/DigipoortWusConnection` README | HIGH | Digipoort architecture, Logius links |
| Martin Fowler — "Patterns for Accounting" (2006, martinfowler.com) | MEDIUM | Accounting pattern vocabulary (Account, Entry, Transaction) |
