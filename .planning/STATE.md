# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-04)

**Core value:** Generate a correct quarterly BTW aangifte from a clean, double-entry grootboek — for free, locally, forever.
**Current focus:** v1.0 SHIPPED — ready for /gsd-new-milestone to begin v2 planning

## Current Position

Phase: v1.0 milestone COMPLETE AND ARCHIVED  
Status: All 6 phases shipped, verified, and archived. Git tag v1.0 created.  
Last activity: 2026-05-04 — v1.0 milestone closed; archive committed and tagged

Progress: [██████████] 100% — v1.0 Milestone Complete ✅

## Milestone History

| Milestone | Status | Shipped | Archive |
|-----------|--------|---------|---------|
| v1.0 Foundation | ✅ SHIPPED | 2026-05-04 | [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md) |

## Accumulated Context

### Key Decisions (carry forward to v2)

- Store all amounts as INTEGER eurocents in SQLite — never REAL/FLOAT; enforce at schema level
- Transaction + splits data model (single signed `amount_cents` per split; Σ=0 per transaction)
- BTW tagged at split level (account-level COALESCE); no row-level BTW in CSV import
- Digipoort deferred to v2 — new REST protocol incompletely documented as of 2026-05-02
- Sequential reference number per fiscal year via MAX(CAST(reference AS INTEGER))+1
- source_ref column (migration 007) stores original e-boekhouden row.Nr for duplicate detection

### Tech Debt Carried to v2

| ID | Description | Accepted at |
|----|-------------|-------------|
| LEDG-03 | Grootboek running balance is period-relative, not cumulative | v1.0 close |
| INV-03 | Cannot link invoice to existing journal entry after creation (TransactionPicker orphaned) | v1.0 close |
| BTW-01 | Rubriek 1e (GEEN_VERK_0) structurally unreachable (rate=0 treated as falsy) | v1.0 close |
| BTW-04 | KOR omzet query excludes draft quarters → shows €0 until first period locked | v1.0 close |
| RPT-FY | Reports use date filter only, not fiscal_year_id — edge case mismatches possible | v1.0 close |

### Blockers/Concerns

- [Post-v1]: Digipoort new REST API docs not publicly available as of 2026-05-02 — must obtain from Logius before v2 Digipoort work begins

## Session Continuity

Last session: 2026-05-04  
Stopped at: v1.0 milestone archived and tagged  
Resume: Run `/gsd-new-milestone` to begin v2 planning
