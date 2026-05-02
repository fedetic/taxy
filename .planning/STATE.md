# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-02)

**Core value:** Generate a correct quarterly BTW aangifte from a clean, double-entry grootboek — for free, locally, forever.
**Current focus:** Phase 1 — Foundation

## Current Position

Phase: 1 of 6 (Foundation)
Plan: 0 of TBD in current phase
Status: Ready to plan
Last activity: 2026-05-02 — Roadmap created; 6 phases mapped across 24 requirements

Progress: [░░░░░░░░░░] 0%

## Performance Metrics

**Velocity:**
- Total plans completed: 0
- Average duration: —
- Total execution time: 0 hours

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| - | - | - | - |

**Recent Trend:**
- Last 5 plans: —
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
Stopped at: Roadmap created — 6 phases, 24 requirements mapped, STATE.md initialized
Resume file: None
