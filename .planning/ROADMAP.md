# Roadmap: Taxy

## Overview

Taxy is built in strict dependency order: database integrity first, then accounting engine, then user-facing entry and ledger views, then statutory reports, then BTW compliance, and finally the e-boekhouden migration path. Each phase delivers a coherent, testable capability. Nothing in a later phase is built before its foundation is proven correct — floating-point money and an unbalanced double-entry engine are impossible to fix retroactively.

## Phases

**Phase Numbering:**
- Integer phases (1, 2, 3): Planned milestone work
- Decimal phases (2.1, 2.2): Urgent insertions (marked with INSERTED)

Decimal phases appear between their surrounding integers in numeric order.

- [ ] **Phase 1: Foundation** — Tauri scaffold + SQLite schema (integer eurocents, WAL, FK) + automatic backup + settings
- [ ] **Phase 2: Ledger Core** — Double-entry engine, Dutch rekeningschema, account CRUD, fiscal year management
- [ ] **Phase 3: UI & Invoice Tracking** — Journal entry UI, grootboek overzicht, invoice log (sent & received)
- [ ] **Phase 4: Reports** — P&L, Balans, Proefbalans for any date range or fiscal year
- [ ] **Phase 5: BTW Engine** — Rubriek aggregation, period management, aangifte form, KOR indicator, deadline countdown
- [ ] **Phase 6: Import** — e-boekhouden CSV/Excel import with historical BTW mapping, preview, and opening balances

## Phase Details

### Phase 1: Foundation
**Goal**: App launches with a crash-safe, correctly structured SQLite database and automatically backs up user data every day.
**Depends on**: Nothing (first phase)
**Requirements**: DATA-01
**Success Criteria** (what must be TRUE):
  1. App launches for the first time and creates an initialized SQLite database with all schema tables using INTEGER eurocent columns (never REAL or FLOAT)
  2. Every SQLite connection enforces `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, and `PRAGMA synchronous = NORMAL` without user action
  3. A backup snapshot of the database file is written automatically on each app launch to a user-configurable folder; the last 10 snapshots are retained
  4. Settings (bedrijfsnaam, BTW-nr, KOR flag, backup folder path) are readable and writable through a settings screen
**Plans**: TBD
**UI hint**: yes

### Phase 2: Ledger Core
**Goal**: Users can manage a complete Dutch double-entry ledger — accounts, journal entries, and fiscal years — with Σ=0 enforced at every save.
**Depends on**: Phase 1
**Requirements**: ACCT-01, ACCT-02, ACCT-03, LEDG-01, LEDG-02, FY-01, FY-02
**Success Criteria** (what must be TRUE):
  1. App seeds the standard Dutch rekeningschema (0–9xxx numbering) on first launch; user can create, rename, and delete accounts (code, name, type, normal balance side)
  2. User can create a journal entry with two or more debet/credit splits; the app rejects (does not save) any entry where Σ splits ≠ 0
  3. User can soft-delete a journal entry; the record is preserved in the audit trail and is not physically removed
  4. User can link a grootboekrekening to a BTW code so that splits posted to that account are automatically tagged to the correct aangifte rubriek
  5. User can switch between fiscal years; all ledger queries and balances respect the selected year boundary
**Plans**: TBD

### Phase 3: UI & Invoice Tracking
**Goal**: Users can navigate their ledger visually, inspect per-account history with running balances, and log sent and received invoices.
**Depends on**: Phase 2
**Requirements**: LEDG-03, INV-01, INV-02, INV-03
**Success Criteria** (what must be TRUE):
  1. User can view the grootboek overzicht for any account — a chronological list of splits with a running balance — filtered by date range
  2. User can log a sent invoice (factuurnummer, date, customer, excl. amount, BTW amount, BTW rate) and it appears in the invoice list
  3. User can log a received invoice (factuurnummer, date, supplier, excl. amount, BTW amount, BTW rate) and it appears in the invoice list
  4. User can link a logged invoice to its corresponding journal entry so the two records are cross-referenced
**Plans**: TBD
**UI hint**: yes

### Phase 4: Reports
**Goal**: Users can generate and read the three standard Dutch statutory accounting reports from their ledger data.
**Depends on**: Phase 2
**Requirements**: RPT-01, RPT-02, RPT-03
**Success Criteria** (what must be TRUE):
  1. User can view a Winst- en Verliesrekening filtered by fiscal year or a custom date range, showing all income and expense accounts with debit/credit totals and net result
  2. User can view a Balans (balance sheet) as-of any selected date, correctly separating Activa and Passiva + Eigen Vermogen
  3. User can view a Proefbalans for any selected period, showing debet totals, credit totals, and net balance per account
  4. All three reports correctly scope to the selected fiscal year; switching years immediately updates every report output
**Plans**: 3 plans
- [ ] 04-P1-PLAN.md — Data layer: `src/lib/reports.ts` with 3 typed SQL query functions (getWvEntries, getBalansEntries, getProefbalansEntries)
- [ ] 04-P2-PLAN.md — Sub-components (WvReport, BalansReport, ProefbalansReport) + App.tsx route + AppShell.tsx nav item and print:hidden
- [ ] 04-P3-PLAN.md — RapportenPage orchestrator: tabs, date filters, data fetching, print support
**UI hint**: yes

### Phase 5: BTW Engine
**Goal**: Users can calculate their quarterly BTW aangifte from tagged journal splits, view a prefilled on-screen form, and track the filing deadline and KOR threshold.
**Depends on**: Phase 4
**Requirements**: BTW-01, BTW-02, BTW-03, BTW-04, BTW-05
**Success Criteria** (what must be TRUE):
  1. App calculates all BTW rubrieken (1a 21%, 1b 9%, 1e 0%, 5a omzet, 5b voorbelasting, 5c te betalen/terugvragen, 5e) from tagged journal splits for any selected quarter
  2. User can view and manage quarterly BTW periods, changing status between Open, Locked, and Submitted
  3. App displays a prefilled on-screen BTW aangifte form matching the official OB-aangifte layout, with all rubriek amounts filled in and ready for manual transfer to Mijn Belastingdienst
  4. App shows a KOR indicator with a running omzet total and displays a warning when the user's omzet approaches or exceeds the €20K threshold
  5. App shows a deadline countdown (days remaining) for the current open BTW period — one month after quarter end
**Plans**: 4 plans
- [ ] 05-P0-PLAN.md — Wave 0: Vitest installeren, migration 004 (btw_code op inkomstrekeningen), test-stubs (RED)
- [ ] 05-P1-PLAN.md — Wave 1: `src/lib/btw.ts` — interfaces, pure functies, SQL, DB-functies; tests GREEN
- [ ] 05-P2-PLAN.md — Wave 2: UI-componenten `PeriodSelector.tsx`, `KorIndicator.tsx`, `AangifteForm.tsx`
- [ ] 05-P3-PLAN.md — Wave 3: `BtwPage.tsx` orchestrator + route + nav-item wiring
**UI hint**: yes

### Phase 6: Import
**Goal**: Users can import their complete e-boekhouden mutation history into Taxy with correct historical BTW rate mapping, an import preview, and proper opening balance handling.
**Depends on**: Phase 2
**Requirements**: IMP-01, IMP-02, IMP-03, IMP-04
**Success Criteria** (what must be TRUE):
  1. User can select an e-boekhouden CSV or Excel mutation export file and the app parses it, mapping each MutatieSoort to the correct double-entry journal entry template
  2. Import correctly maps historical BTW codes: LAAG_VERK → 6% (pre-2019), LAAG_VERK_9 → 9% (post-2019), HOOG_VERK → 19% (pre-2012), HOOG_VERK_21 → 21%
  3. User sees a preview of all mapped journal entries before committing; cancelling the preview writes nothing to the database
  4. Import detects beginsaldo / Memoriaal opening balance entries and converts them to correctly balanced journal entries (contra-account: Eigen Vermogen)
**Plans**: 4 plans
- [ ] 06-P0-PLAN.md — Wave 0: npm install papaparse, RED test stubs, manual CSV format validation checkpoint
- [ ] 06-P1-PLAN.md — Wave 1: `src/lib/import.ts` — interfaces, pure functions (TDD GREEN), importTransactions DB function
- [ ] 06-P2-PLAN.md — Wave 2: `ImportPreview.tsx` (table + summary bar + inline remapping) + `ImportPage.tsx` (pick→preview→commit orchestrator)
- [ ] 06-P3-PLAN.md — Wave 3: `/import` route in App.tsx + "Importeer" nav item in AppShell; full build + test suite GREEN
**UI hint**: yes
**Research needed**: yes — validate exact e-boekhouden CSV column headers and MutatieSoort values against a real export before implementation

### Phase 7: UAT (User Acceptance Testing)
**Goal**: Validate every user-facing workflow end-to-end in a running Tauri app — no mocks, real database, real files.
**Depends on**: All phases complete (6/6)
**Requirements**: All requirements (DATA, ACCT, LEDG, INV, RPT, BTW, IMP)

**UAT Scenarios:**

#### S-01: Eerste start (First launch)
1. Run `npm run tauri dev`
2. Setup wizard appears — fill in bedrijfsnaam, BTW-nr, KOR = Nee, backup folder
3. App redirects to Dagboek — confirm no errors, fiscal year shown

#### S-02: Rekeningschema (Chart of accounts)
1. Go to Rekeningen
2. Confirm pre-seeded Dutch accounts are present (e.g. 1300 Debiteuren, 1400 Crediteuren, 8000 Omzet)
3. Create a new account: code `9999`, name `Test Rekening`, type `Kosten`
4. Rename it to `Test Kosten`; confirm 🔒 system accounts cannot be renamed
5. Delete `Test Kosten`; confirm it disappears

#### S-03: Dagboek — boeken (Journal entry)
1. Go to Dagboek → Nieuw dagboek
2. Create entry: datum vandaag, ref `TEST-001`, debet 1300 Debiteuren €1.000,00, credit 8000 Omzet €1.000,00
3. Confirm Σ=0 (Verschil = 0,00) and entry saves
4. Try to save with Σ≠0 — confirm button is disabled / rejected
5. Edit the entry: change amount to €1.500,00 on both splits — confirm save
6. Soft-delete the entry — confirm it's gone from the list

#### S-04: Grootboek
1. Go to Rekeningen → click through to 8000 Omzet
2. Confirm the €1.500,00 entry appears with running balance
3. Filter by date range — confirm filtering works

#### S-05: Facturen (Invoices)
1. Go to Facturen → Verstuurd tab
2. Create sent invoice: factuurnr `F-2024-001`, datum, klant `ACME`, excl. €500,00, BTW 21% = €105,00
3. Confirm invoice appears in list with correct totals
4. Switch to Ontvangen tab → create received invoice similarly
5. Link the sent invoice to a journal entry (create one if needed)

#### S-06: Rapporten (Reports)
1. Go to Rapporten
2. View Winst & Verlies — confirm omzet and kosten rows appear
3. View Balans — confirm Activa = Passiva + Eigen Vermogen
4. View Proefbalans — confirm debet totaal = credit totaal
5. Switch fiscal year — confirm all reports update

#### S-07: BTW Aangifte
1. Go to BTW Aangifte
2. Select current quarter
3. Confirm rubrieken 1a, 5a, 5b, 5c are filled (may be €0 if no BTW-tagged entries yet)
4. Check KOR indicator is visible
5. Check deadline countdown shows correct days remaining
6. Lock the period — confirm status changes to Vergrendeld

#### S-08: Import (e-boekhouden CSV)
1. Go to Importeer
2. Click bestand kiezen → select your e-boekhouden export CSV
3. Confirm preview shows correct row count, summary bar, and no parse errors
4. Check that amber rows (unknown accounts) appear for any unrecognised rekeningnummers
5. Remap one amber row to a known account
6. Click "Importeer N boekingen" — confirm success toast
7. Go to Dagboek — confirm imported entries appear

**Plans**: 1 plan (interactive walkthrough — no code changes expected)

## Progress

**Execution Order:**
Phases execute in numeric order: 1 → 2 → 3 → 4 → 5 → 6

| Phase | Plans Complete | Status | Completed |
|-------|----------------|--------|-----------|
| 1. Foundation | 0/TBD | Not started | - |
| 2. Ledger Core | 4/4 | Complete | 2026-05-02 |
| 3. UI & Invoice Tracking | 2/3 | In progress | - |
| 4. Reports | 0/TBD | Not started | - |
| 5. BTW Engine | 0/TBD | Not started | - |
| 6. Import | 0/TBD | Not started | - |
