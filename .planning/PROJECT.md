# Taxy

## What This Is

A local desktop bookkeeping application for Dutch sole proprietors (eenmanszaken) who need full double-entry accounting and quarterly BTW aangifte without paying for an overpriced SaaS. Designed for low-volume users (a few invoices per month) who want a simple, self-contained tool that runs on their own machine — no login, no subscription, no cloud.

## Core Value

Generate a correct quarterly BTW aangifte (with optional Digipoort submission) from a clean, double-entry grootboek — for free, locally, forever.

## Requirements

### Validated

(None yet — ship to validate)

### Active

- [ ] User can record double-entry journal entries (debet/credit) against grootboekrekeningen
- [ ] App ships with a standard Dutch rekeningschema (chart of accounts) that users can customize
- [ ] User can track invoices sent and received (log, not create)
- [ ] User can view Profit & Loss (winst- en verliesrekening) and Balance Sheet (balans) reports
- [ ] User can import historical data from e-boekhouden (CSV/Excel export format)
- [ ] App calculates BTW per period (21% / 9% / 0%) and generates a prefilled BTW aangifte form
- [ ] User can optionally submit the BTW aangifte directly via Digipoort (Belastingdienst API)
- [ ] App runs fully locally — no server, no login, no account required
- [ ] One administration per install (no multi-tenant)

### Out of Scope

- Invoice creation / sending — users have other tools for this; we only log received/sent invoices
- Bank import (MT940/CAMT) — manual entry only for v1
- Multi-country VAT / OSS / EU VAT — Dutch BTW only
- Cloud sync or multi-device access — local only
- Multi-administration per install — one install = one bedrijf
- Full accounting firm features (audit trails, XBRL reporting, SBR) — out of scope

## Context

- Target users: eenmanszaken (sole proprietors) in the Netherlands with low invoice volume (< ~20/month)
- Primary motivation: e-boekhouden.nl is too expensive for this usage level; most SaaS tools are built for higher-volume users or accountants
- Migration path: users coming from e-boekhouden need to import CSV/Excel exports to preserve bookkeeping history
- Dutch BTW rates: 21% (standard), 9% (reduced — food, books, medicines), 0% (exempt/zero-rated)
- BTW filing is quarterly for most eenmanszaken; some file monthly or annually
- Digipoort is the Belastingdienst's machine-to-machine submission API (uses PKI certificates)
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
| Full double-entry (not simple income/expense) | Required for correct BTW calculation and statutory P&L / balance sheet | — Pending |
| Start with standard Dutch rekeningschema, allow customization | Lowers onboarding friction; power users can adapt | — Pending |
| Digipoort submission as optional (not required) | Reduces PKI cert complexity for casual users; advanced users get it | — Pending |
| Desktop-only, no cloud | Core differentiator from e-boekhouden — no subscription cost, full privacy | — Pending |
| Manual entry only (no bank import) for v1 | Simplifies v1 scope; low-volume users can manage manually | — Pending |

## Evolution

This document evolves at phase transitions and milestone boundaries.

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
*Last updated: 2026-05-02 after initialization*
