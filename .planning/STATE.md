# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-02)

**Core value:** Generate a correct quarterly BTW aangifte from a clean, double-entry grootboek — for free, locally, forever.
**Current focus:** Phase 1 — Foundation

## Current Position

Phase: 2 of 6 (Ledger Core)
Plan: 2 of 4 in current phase (P2 complete)
Status: In progress — P2 complete, P3 next
Last activity: 2026-05-02 — Phase 2 P2 complete: AccountsPage.tsx (inline edit, soft-delete, create) and AccountPicker.tsx (searchable combobox)

Progress: [████░░░░░░] ~25%

## Performance Metrics

**Velocity:**
- Total plans completed: 2
- Average duration: ~15 minutes
- Total execution time: ~0.5 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| Phase 2 | 2 | ~30 min | ~15 min |

**Recent Trend:**
- Last 5 plans: P2-P1 (~15 min)
- Trend: —

*Updated after each plan completion*

## Accumulated Context

### Decisions

Decisions are logged in PROJECT.md Key Decisions table.
Recent decisions affecting current work:

- [Pre-phase]: Store all amounts as INTEGER eurocents in SQLite — never REAL/FLOAT; enforce at schema level with CHECK constraint
- [Pre-phase]: Digipoort submission deferred to v2 — new REST protocol incompletely documented as of 2026-05-02
- [Pre-phase]: Use transaction + splits data model (single signed `amount_cents` per split; Σ=0 per transaction)
- [Pre-phase]: BTW tagged at split level, not transaction level — btw_code on each split determines rubriek
- [Pre-phase]: Phase 6 (Import) requires a research sub-spike on exact e-boekhouden CSV column headers before implementation
- [02-P1]: BTW accounts 1510→HOOG_INK_21, 1515→LAAG_INK_9, 1520→HOOG_VERK_21, 1525→LAAG_VERK_9 pre-linked in seed
- [02-P1]: System account protection and split-conflict guard enforced in TypeScript softDeleteAccount()
- [02-P1]: Sequential reference number per fiscal year via MAX(CAST(reference AS INTEGER))+1
- [02-P2]: System account restriction (🔒 badge + name-only edit) enforced at both UI and DB layer (defence-in-depth)
- [02-P2]: AccountPicker uses mousedown listener via useEffect for click-outside close (no external dropdown lib)

### Pending Todos

None yet.

### Blockers/Concerns

- [Phase 6]: e-boekhouden CSV column format is not guaranteed stable — validate against a real export file before starting Phase 6 implementation
- [Post-v1]: Digipoort new REST API docs not publicly available as of 2026-05-02 — must obtain from Logius before v2 Digipoort work begins

## Deferred Items

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| v2 | Digipoort BTW submission | Deferred — protocol undocumented | Roadmap |
| v2 | Bank import (MT940/CAMT) | Deferred — manual entry sufficient for v1 | Roadmap |
| v2 | EU VAT / OSS | Deferred — Dutch-only in v1 | Roadmap |
| v2 | PDF invoice creation/sending | Deferred — users have own tools | Roadmap |

## Session Continuity

Last session: 2026-05-02
Stopped at: Phase 2 P2 complete — AccountsPage.tsx and AccountPicker.tsx committed
Resume file: .planning/phases/02-ledger-core/02-P3-PLAN.md
