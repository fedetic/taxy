---
gsd_state_version: 1.0
milestone: v2.0
milestone_name: Verification, Windows & Digipoort
status: "Phase 08 shipped — PR #2"
stopped_at: Phase 08 context gathered
last_updated: "2026-05-11T09:52:50.159Z"
last_activity: "2026-05-11 -- Phase 08 shipped — PR #2"
progress:
  total_phases: 5
  completed_phases: 1
  total_plans: 1
  completed_plans: 1
  percent: 100
---

# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-10)

**Core value:** Generate a correct quarterly BTW aangifte from a clean, double-entry grootboek — for free, locally, forever.
**Current focus:** Phase 08 — bank-balance-reconciliation

## Current Position

Phase: 08 (bank-balance-reconciliation) — EXECUTING
Plan: 1 of 1
Status: Phase 08 shipped — PR #2
Last activity: 2026-05-11 -- Phase 08 shipped — PR #2

## Milestone History

| Milestone | Status | Shipped | Archive |
|-----------|--------|---------|---------|
| v1.0 Foundation | ✅ SHIPPED | 2026-05-04 | [milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md) |
| v2.0 Verification, Windows & Digipoort | 🔄 IN PROGRESS | — | — |

## Accumulated Context

### Key Decisions (carry forward)

- Store all amounts as INTEGER eurocents in SQLite — never REAL/FLOAT; enforce at schema level
- Transaction + splits data model (single signed `amount_cents` per split; Σ=0 per transaction)
- BTW tagged at split level (account-level COALESCE); no row-level BTW in CSV import
- Sequential reference number per fiscal year via MAX(CAST(reference AS INTEGER))+1
- source_ref column (migration 007) stores original e-boekhouden row.Nr for duplicate detection
- Digipoort: new REST protocol (Logius, late 2025); PKI certificates required

### Tech Debt Carried from v1.0

| ID | Description | Accepted at |
|----|-------------|-------------|
| LEDG-03 | Grootboek running balance is period-relative, not cumulative | v1.0 close |
| INV-03 | Cannot link invoice to existing journal entry after creation | v1.0 close |
| BTW-01 | Rubriek 1e (GEEN_VERK_0) structurally unreachable (rate=0 treated as falsy) | v1.0 close |
| BTW-04 | KOR omzet query excludes draft quarters → shows €0 until first period locked | v1.0 close |
| RPT-FY | Reports use date filter only, not fiscal_year_id — edge case mismatches possible | v1.0 close |

### Blockers/Concerns

- [Digipoort]: New REST API docs not publicly available as of 2026-05-02 — must obtain from Logius before Digipoort work begins

## Session Continuity

Last session: 2026-05-11T08:59:32.841Z
Stopped at: Phase 08 context gathered
Resume: Merge PR #1 after review, then push v0.1.0 tag to validate end-to-end CI build
