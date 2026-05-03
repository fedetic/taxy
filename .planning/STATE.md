# Project State

## Project Reference

See: .planning/PROJECT.md (updated 2026-05-02)

**Core value:** Generate a correct quarterly BTW aangifte from a clean, double-entry grootboek — for free, locally, forever.
**Current focus:** Phase 1 — Foundation

## Current Position

Phase: 6 of 6 (Import)
Plan: P2 of P3 complete (ImportPreview + ImportPage UI components)
Status: In progress — P1+P2 complete; P3 (route registration + AppShell nav) remaining
Last activity: 2026-05-03 — Phase 6 P2 complete; ImportPage + ImportPreview; tsc clean; npm run build ✓

Progress: [█████████░] ~90%

## Performance Metrics

**Velocity:**
- Total plans completed: 5
- Average duration: ~12 minutes
- Total execution time: ~1 hour

**By Phase:**

| Phase | Plans | Total | Avg/Plan |
|-------|-------|-------|----------|
| Phase 2 | 4 | ~45 min | ~11 min |
| Phase 3 | 2 | ~32 min | ~16 min |

**Recent Trend:**
- Last 5 plans: P2-P4 (~3 min)
- Trend: ↑ fast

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
- [02-P3]: FiscalYearProvider wraps HashRouter so all routed pages receive fiscal year context
- [02-P3]: Default route changed from /instellingen to /journal (Phase 2 main workflow default)
- [02-P3]: ensureCurrentFiscalYear() called on startup AND in wizard onComplete (D-09/Warning 3)
- [02-P4]: Balance display split into Debet/Credit/Verschil (three values); submit disabled when Σ≠0
- [02-P4]: Inline edit uses editingId state; JournalEntryForm reused for both create and update
- [03-P1]: D-11 'transaction_id' in input key-presence check used for explicit null unlink
- [03-P1]: Soft delete (is_deleted=1) for invoices, consistent with accounts pattern
- [03-P1]: Window function SUM() OVER (ROWS UNBOUNDED PRECEDING) confirmed on SQLite 3.45.1
- [03-P2]: Facturen nav item added to AppShell; facturen route deferred to P3 (FacturenPage not yet created)
- [03-P2]: AccountsPage row click-through uses closest('button') guard for Bewerken/Verwijderen safety
- [03-P3]: BTW auto-calc via decimal.js ROUND_HALF_UP triggered on exclInput and btwRatePct changes
- [03-P3]: Inline form pattern (no modal) for both create and edit; edit replaces table row via colSpan=8
- [03-P3]: Tab switch (SENT/RECEIVED) resets showForm + editingId and re-fetches invoices
- [06-P1]: mapBtwCode maps all historical BTW variants 1:1 to their modern Taxy equivalent (LAAG_VERK → LAAG_VERK_9, HOOG_VERK → HOOG_VERK_21, etc.)
- [06-P2]: ImportPage uses pick→preview phase state machine (clone of BtwPage.tsx)
- [06-P2]: Inline account remapping shown for unresolvedAccountCode rows with window.confirm gate before committing with unknowns
- [06-P1]: Memoriaal positive Bedrag → DR Tegenrekening / CR Rekening (rekeningSign = -1)
- [06-P1]: btw_code = null on all imported splits; inferred from account.btw_code via COALESCE in Phase 5 SQL
- [06-P1]: Opening balance detection: Soort === 'Memoriaal' AND /beginsaldo|openingsbalans/i matches Boekstuk+Factuur
- [06-P2]: remaps held in ImportPreview local state (Record<rowNumber, accountId>); applied to splits in handleConfirm by replacing account_id=0 placeholder
- [06-P2]: ImportPage uses pick→preview phase state machine (clone of BtwPage.tsx)
- [06-P2]: Inline account remapping shown for unresolvedAccountCode rows with window.confirm gate before committing with unknowns

### Pending Todos

None yet.

### Blockers/Concerns

- [Phase 6 RESOLVED]: e-boekhouden CSV column format validated against real export in Wave 0 — TAB delimiter, 8 columns confirmed
- [Post-v1]: Digipoort new REST API docs not publicly available as of 2026-05-02 — must obtain from Logius before v2 Digipoort work begins

## Deferred Items

| Category | Item | Status | Deferred At |
|----------|------|--------|-------------|
| v2 | Digipoort BTW submission | Deferred — protocol undocumented | Roadmap |
| v2 | Bank import (MT940/CAMT) | Deferred — manual entry sufficient for v1 | Roadmap |
| v2 | EU VAT / OSS | Deferred — Dutch-only in v1 | Roadmap |
| v2 | PDF invoice creation/sending | Deferred — users have own tools | Roadmap |

## Session Continuity

Last session: 2026-05-03
Stopped at: Phase 6 P2 complete — ImportPage + ImportPreview UI components; npm run build ✓
Resume file: .planning/phases/06-import/06-P3-PLAN.md (route registration + AppShell nav)
