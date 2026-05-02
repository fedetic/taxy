# Requirements — Taxy

**Project:** Taxy — Dutch desktop bookkeeping for eenmanszaken
**Version:** v1
**Generated:** 2026-05-02

---

## v1 Requirements

### Chart of Accounts (ACCT)

- [ ] **ACCT-01**: App seeds a default Dutch rekeningschema (conventional 0–9xxx numbering) on first launch
- [ ] **ACCT-02**: User can create, edit, and delete grootboekrekeningen (code, name, account type, normal balance side)
- [ ] **ACCT-03**: User can link a grootboekrekening to a BTW code so entries auto-tag to the correct aangifte rubriek

### Journal Entry / Ledger (LEDG)

- [ ] **LEDG-01**: User can create a journal entry with two or more debet/credit splits, with Σ=0 enforced before saving
- [ ] **LEDG-02**: User can edit and delete journal entries (soft delete preserving audit trail)
- [ ] **LEDG-03**: User can view the grootboek overzicht — per-account ledger view with running balance and date filtering

### Invoice Tracking (INV)

- [ ] **INV-01**: User can log a sent invoice (factuurnummer, date, customer, excl. amount, BTW amount, BTW rate)
- [ ] **INV-02**: User can log a received invoice (factuurnummer, date, supplier, excl. amount, BTW amount, BTW rate)
- [ ] **INV-03**: User can link a logged invoice to its corresponding journal entry

### Reports (RPT)

- [ ] **RPT-01**: User can view a P&L (winst- en verliesrekening) filtered by fiscal year or custom date range
- [ ] **RPT-02**: User can view a Balans (balance sheet) at any selected date
- [ ] **RPT-03**: User can view a Trial Balance (proefbalans) for any selected period, showing debet/credit totals and net per account

### BTW Aangifte (BTW)

- [ ] **BTW-01**: App calculates BTW rubrieken (1a 21%, 1b 9%, 1e 0%, 5a omzet, 5b voorbelasting, 5c te betalen/terugvragen, 5e) from tagged journal splits per quarter
- [ ] **BTW-02**: User can view and manage quarterly BTW periods (open, locked, submitted)
- [ ] **BTW-03**: App displays a prefilled on-screen BTW aangifte form matching the official OB-aangifte layout, ready for manual entry into Mijn Belastingdienst
- [ ] **BTW-04**: App shows a KOR indicator with a running omzet total; warns user when approaching or exceeding the €20K threshold
- [ ] **BTW-05**: App shows a deadline countdown for the current BTW period (one month after quarter end)

### e-boekhouden Import (IMP)

- [ ] **IMP-01**: User can import an e-boekhouden CSV or Excel mutation export file
- [ ] **IMP-02**: Import correctly maps historical BTW codes: LAAG_VERK (6%, pre-2019), LAAG_VERK_9 (9%, post-2019), HOOG_VERK (19%, pre-2012), HOOG_VERK_21 (21%)
- [ ] **IMP-03**: Import shows a preview of mapped journal entries before committing, allowing the user to cancel
- [ ] **IMP-04**: Import detects and correctly handles opening balance entries (beginsaldo)

### Fiscal Year Management (FY)

- [ ] **FY-01**: User can switch between multiple fiscal years within the same administration
- [ ] **FY-02**: All reports (P&L, Balans, proefbalans, BTW) filter correctly by the selected fiscal year

### Data & Backup (DATA)

- [ ] **DATA-01**: App automatically creates a daily local backup snapshot of the SQLite database file to a user-configurable backup folder

---

## v2 Requirements (Deferred)

- Digipoort submission — new REST API (post-Nov 2025) has limited public documentation; requires research spike + PKI certificate handling. Defer to v2 after protocol docs are obtained from Logius.
- Bank transaction import (MT940/CAMT.053) — manual entry sufficient for v1 target users
- EU VAT / OSS — Dutch BTW only in v1
- PDF invoice creation / sending — users use separate tools

---

## Out of Scope

- **Invoice creation/sending** — users have dedicated tools; Taxy only logs received/sent invoices
- **Bank import** — manual entry only in v1
- **Multi-country VAT / OSS** — Dutch BTW (21%/9%/0%) only
- **Cloud sync / multi-device** — local-only by design
- **Multi-administration per install** — one bedrijf per install
- **Payroll / HR / CRM** — outside bookkeeping scope
- **RGS / XBRL reporting** — required for BV/NV, not eenmanszaak
- **Audit lock / period close** — formal period locking deferred; soft "submitted" status is sufficient for v1
- **Digipoort submission (v1)** — deferred; too complex without confirmed REST API docs

---

## Traceability

| REQ-ID | Phase | Status |
|--------|-------|--------|
| ACCT-01 | Phase 2 — Ledger Core | Pending |
| ACCT-02 | Phase 2 — Ledger Core | Pending |
| ACCT-03 | Phase 2 — Ledger Core | Pending |
| LEDG-01 | Phase 2 — Ledger Core | Pending |
| LEDG-02 | Phase 2 — Ledger Core | Pending |
| LEDG-03 | Phase 3 — UI & Invoice Tracking | Pending |
| INV-01 | Phase 3 — UI & Invoice Tracking | Pending |
| INV-02 | Phase 3 — UI & Invoice Tracking | Pending |
| INV-03 | Phase 3 — UI & Invoice Tracking | Pending |
| RPT-01 | Phase 4 — Reports | Pending |
| RPT-02 | Phase 4 — Reports | Pending |
| RPT-03 | Phase 4 — Reports | Pending |
| BTW-01 | Phase 5 — BTW Engine | Pending |
| BTW-02 | Phase 5 — BTW Engine | Pending |
| BTW-03 | Phase 5 — BTW Engine | Pending |
| BTW-04 | Phase 5 — BTW Engine | Pending |
| BTW-05 | Phase 5 — BTW Engine | Pending |
| IMP-01 | Phase 6 — Import | Pending |
| IMP-02 | Phase 6 — Import | Pending |
| IMP-03 | Phase 6 — Import | Pending |
| IMP-04 | Phase 6 — Import | Pending |
| FY-01 | Phase 2 — Ledger Core | Pending |
| FY-02 | Phase 2 — Ledger Core | Pending |
| DATA-01 | Phase 1 — Foundation | Pending |
