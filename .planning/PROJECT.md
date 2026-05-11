# Taxy

## What This Is

A local desktop bookkeeping application for Dutch sole proprietors (eenmanszaken) who need full double-entry accounting and quarterly BTW aangifte without paying for an overpriced SaaS. Designed for low-volume users (a few invoices per month) who want a simple, self-contained tool that runs on their own machine — no login, no subscription, no cloud.

## Core Value

Generate a correct quarterly BTW aangifte (with optional Digipoort submission) from a clean, double-entry grootboek — for free, locally, forever.

## Current Milestone: v2.0 Verification, Windows & Digipoort

**Goal:** Extend Taxy with bank balance reconciliation, cross-platform Windows packaging, BTW validation, and Digipoort submission.

**Target features:**
- Bank balance check — expected running balance for account 1010 (betaalrekening) to verify against actual bank balance
- Windows support — downloadable Windows installer (NSIS/MSI) targeting Windows 10+
- BTW aangifte validation — dedicated validation pass showing deadline, period correctness, and amount to pay or receive
- Digipoort submission — machine-to-machine BTW filing with Belastingdienst via new REST API

## Current State — v1.0 SHIPPED (2026-05-04)

- **Version:** v1.0 Foundation
- **Codebase:** 6,209 TypeScript/TSX LOC · 171 Rust LOC · 266 SQL
- **Stack:** Tauri 2.x + React + TypeScript + Vite + Vitest + SQLite (tauri-plugin-sql)
- **Tests:** 25 passing (parseDutchDate, isOpeningBalance)
- **Build:** clean; no TypeScript errors
- **Phases:** 6 of 6 complete and verified

## Requirements

### Validated (v1.0)

- ✓ [LEDG-01/02] User can record double-entry journal entries (debet/credit) against grootboekrekeningen, with Σ=0 enforcement, edit, and soft delete — v1.0
- ✓ [ACCT-01/02/03] App ships with a standard Dutch rekeningschema (51 accounts) seeded on first launch; user can create, edit, delete, and link BTW codes to accounts — v1.0
- ✓ [INV-01/02/03] User can track invoices sent and received (log, not create); BTW auto-calculated; linkable to journal entries — v1.0
- ✓ [RPT-01/02/03] User can view Winst- en Verliesrekening, Balans, and Proefbalans with fiscal year scoping and print support — v1.0
- ✓ [IMP-01/02/03/04] User can import historical data from e-boekhouden CSV export (preview before commit, duplicate detection, opening balance routing) — v1.0
- ✓ [BTW-01/02/03/04/05] App calculates BTW per period (21%/9%/0%) and generates a prefilled OB-aangifte form; KOR indicator; period management — v1.0
- ✓ [FY-01/02] Multiple fiscal years supported; all reports scope correctly — v1.0
- ✓ [DATA-01] App runs fully locally; daily backup snapshots (VACUUM INTO, last-10 kept) — v1.0

### Active (v2.0)

- [ ] [RECON-01] User can see expected running balance for account 1010 (betaalrekening) to compare against actual bank statement
- [ ] [WIN-01] App is available as a downloadable Windows installer (Windows 10+)
- [ ] [BTW-06] User can run a BTW validation pass showing filing deadline, period correctness, and amount to pay or receive
- [ ] [DIG-01] User can submit BTW aangifte directly via Digipoort (Belastingdienst REST API)

### Out of Scope

- Invoice creation / sending — users have other tools for this; we only log received/sent invoices
- Bank import (MT940/CAMT) — manual entry only; deferred to v2
- Multi-country VAT / OSS / EU VAT — Dutch BTW only
- Cloud sync or multi-device access — local only
- Multi-administration per install — one install = one bedrijf
- Full accounting firm features (audit trails, XBRL reporting, SBR) — out of scope
- Payroll / HR / CRM — outside bookkeeping scope

## Context

- Target users: eenmanszaken (sole proprietors) in the Netherlands with low invoice volume (< ~20/month)
- Primary motivation: e-boekhouden.nl is too expensive for this usage level; most SaaS tools are built for higher-volume users or accountants
- Migration path: users coming from e-boekhouden need to import CSV/Excel exports to preserve bookkeeping history
- Dutch BTW rates: 21% (standard), 9% (reduced — food, books, medicines), 0% (exempt/zero-rated)
- BTW filing is quarterly for most eenmanszaken; some file monthly or annually
- Digipoort is the Belastingdienst's machine-to-machine submission API (uses PKI certificates; new REST protocol as of late 2025)
- Double-entry accounting (dubbel boekhouden) is required for correct BTW calculation and statutory reports
- Initial users: developer + a small circle of friends/clients; not a public SaaS

## Constraints

- **Platform**: Desktop app (runs locally) — no server infrastructure required or desired
- **Jurisdiction**: Dutch tax law only — NL BTW rates, Dutch rekeningschema conventions
- **Scope**: Bookkeeping + BTW only — no payroll, no HR, no CRM, no invoicing
- **Data**: All data stays on the user's machine — no telemetry, no cloud backup in v1

## Key Decisions

| Decision | Rationale | Outcome |
|----------|-----------|---------|
| Full double-entry (not simple income/expense) | Required for correct BTW calculation and statutory P&L / balance sheet | ✓ Correct — BTW aggregation, Balans, and W&V all depend on split-level tagging |
| Start with standard Dutch rekeningschema, allow customization | Lowers onboarding friction; power users can adapt | ✓ 51 accounts seeded; BTW accounts pre-linked; users can add/edit custom accounts |
| Digipoort submission as optional (not required) | Reduces PKI cert complexity for casual users; advanced users get it | ✓ Deferred — new REST API not publicly documented as of 2026-05-02; v2 scope |
| Desktop-only, no cloud | Core differentiator from e-boekhouden — no subscription cost, full privacy | ✓ Tauri + SQLite local-only; daily VACUUM backup rotation |
| Manual entry only (no bank import) for v1 | Simplifies v1 scope; low-volume users can manage manually | ✓ e-boekhouden CSV import covers migration; manual entry sufficient for v1 |
| Amounts stored as INTEGER eurocents | Avoids float rounding errors in money math | ✓ Schema enforces INTEGER; TypeScript uses eurocents throughout; decimal.js for display |
| BTW tagged at account level, not row level | e-boekhouden CSV has no BTW column; account-level COALESCE is sufficient | ✓ COALESCE(split.btw_code, account.btw_code) in Phase 5 SQL handles all cases |

## Evolution

**After each phase transition** (via `/gsd-transition`):
1. Requirements invalidated? → Move to Out of Scope with reason
2. Requirements validated? → Move to Validated with phase reference
3. New requirements emerged? → Add to Active
4. Decisions to log? → Add to Key Decisions
5. "What This Is" still accurate? → Update if drifted

**After each milestone** (via `/gsd-complete-milestone`):
1. Full review of all sections
2. Core Value check — still the right priority?
3. Audit Out of Scope — reasons still valid?
4. Update Context with current state

---
*Last updated: 2026-05-04 after v1.0 milestone*
