# Phase 9: BTW Aangifte Validation - Context

**Gathered:** 2026-05-11
**Status:** Ready for planning

<domain>
## Phase Boundary

Add a validation pass to the existing BTW tab. Three deliverables, all using data already in memory in `BtwPage.tsx`:
1. **Deadline accuracy** — `getBtwDeadline()` shifts to the next Monday when it falls on Saturday or Sunday
2. **Validation indicators** — a new `ValidationPanel` card below `AangifteForm` showing pass/warn for completeness and readiness
3. **Net amount** — confirmed already covered by `r5c_subtotaal` row in `AangifteForm`; no new display needed

No new Tauri commands, DB queries, or routes required.

</domain>

<decisions>
## Implementation Decisions

### D-01 — Deadline holiday shift
- **Weekend-only shift:** if `getBtwDeadline()` returns a Saturday → add 2 days (Monday); if Sunday → add 1 day (Monday)
- **No public holidays** — Dutch national holidays (Koningsdag etc.) are deliberately excluded for simplicity and predictability
- The shift logic lives in `getBtwDeadline()` itself (or a thin wrapper), so all callers benefit automatically

### D-02 — Validation panel placement
- **New `ValidationPanel` component** rendered below `AangifteForm` in `BtwPage.tsx`
- Keeps validation concerns separated from form display
- Props: `rubrieken: BtwRubrieken | null`, `status: BtwPeriodRow['status']`

### D-03 — Validation rules (agent's choice)
User deferred this to the agent. Recommended ruleset:
- ✅ **PASS ("Aangifte compleet")** — rubrieken loaded AND at least one non-zero value (r5a_subtotaal !== 0 OR r5b_voorbelasting !== 0) AND status is `draft` or `final`
- ⚠ **WARN ("Geen boekingen gevonden")** — rubrieken loaded but all zero (r5a_subtotaal === 0 AND r5b_voorbelasting === 0); legitimate for zero-BTW quarters
- ℹ **INFO ("Al ingediend")** — status is `submitted`; period already filed (not an error, not a warning)
- Totals consistency check: verify r5a_subtotaal − r5b_voorbelasting === r5c_subtotaal (rounding: allow ±1 cent); show ⚠ if mismatch

### D-04 — Net amount display
- `r5c_subtotaal` already rendered in `AangifteForm` as "5c — Te betalen aan Belastingdienst / Terug te vragen" with green/red coloring and font-mono formatting
- **No new display needed** — the success criterion is already met by the existing row

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### BTW library (primary target)
- `src/lib/btw.ts` — `getBtwDeadline()` (lines 100–115), `getDaysUntilDeadline()` (lines 119–127), `BtwRubrieken` interface (lines 19–29). The weekend shift logic goes here.

### BTW components (integration points)
- `src/components/btw/BtwPage.tsx` — hosts the rubrieken state and renders AangifteForm; `ValidationPanel` is added here below AangifteForm
- `src/components/btw/AangifteForm.tsx` — existing r5c display (lines 130–141) confirms D-04 already met; do NOT modify unless strictly necessary
- `src/components/btw/KorIndicator.tsx` + `KorIndicator.test.tsx` — pattern reference for a validation/indicator component in this directory

### Formatting utilities
- `src/lib/format.ts` — `formatCents()` for any monetary display in ValidationPanel

### Phase requirements
- `.planning/ROADMAP.md` — BTW-06, BTW-07, BTW-08 requirements and success criteria for this phase

No external specs — requirements fully captured above and in ROADMAP.md.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- `getBtwDeadline(year, quarter)` in `src/lib/btw.ts` — extend with weekend shift (2 lines of logic)
- `getDaysUntilDeadline(year, quarter)` — already uses `getBtwDeadline()`, will benefit from fix automatically
- `BtwRubrieken` interface — all needed fields present: `r5a_subtotaal`, `r5b_voorbelasting`, `r5c_subtotaal`
- `KorIndicator` component — pattern for a standalone indicator/badge component in the btw directory

### Established Patterns
- Components in `src/components/btw/` receive rubrieken as props (no internal DB calls)
- Validation-style components use `text-green-600` / `text-amber-600` / `text-red-600` for states (see `AfstemmingPage.tsx` D-01 color convention)
- Tests live next to source: `KorIndicator.test.tsx` → `ValidationPanel.test.tsx`

### Integration Points
- `BtwPage.tsx` line ~167: `{rubrieken && period && !loading && <AangifteForm .../>}` — `<ValidationPanel>` added immediately after in the same conditional block
- `getBtwDeadline()` is also imported by `BtwPage.tsx` — fix propagates automatically

</code_context>

<specifics>
## Specific Ideas

- Weekend shift: single `while (d.getDay() === 0 || d.getDay() === 6) d.setDate(d.getDate() + 1)` loop is cleaner than if/if for edge cases
- ValidationPanel rows: icon (✅ ⚠ ℹ) + label + optional sub-text per check
- Totals consistency: `Math.abs(r5a_subtotaal - r5b_voorbelasting - r5c_subtotaal) <= 1` (1-cent rounding tolerance)

</specifics>

<deferred>
## Deferred Ideas

- Dutch public holiday table (Koningsdag, Kerst, Pasen, etc.) — explicitly out of scope; user chose weekends-only
- Digipoort / automatic submission — Phase 10/11 concern, explicitly deferred

</deferred>

---

*Phase: 9-BTW Aangifte Validation*
*Context gathered: 2026-05-11*
