# Phase 5: BTW Engine — Context

## Phase Goal
Users can calculate their quarterly BTW aangifte from tagged journal splits, view a prefilled on-screen form, and track the filing deadline and KOR threshold.

## Decisions

### D-01: Rubriek Calculation Model
**Decision:** Hybrid — `draft` periods recalculate live from splits; `locked`/`submitted` periods show frozen values stored in `btw_periods` rubriek columns.
**Rationale:** Always-fresh during drafting keeps numbers accurate; freezing at lock preserves the exact figures the user reported to Belastingdienst.
**Implementation:**
- When status = `draft`: compute rubrieken live via SQL GROUP BY on splits; do NOT read/write btw_periods rubriek columns.
- When user clicks "Vergrendelen": run the same SQL, write all rubriek columns (r1a_omzet, r1a_btw, r1b_*, r1e_*, r5a–r5f, locked_at), set status = `final`.
- When status = `final` or `submitted`: read rubriek columns directly from btw_periods row (no re-query on splits).

### D-02: Status Vocabulary (UI vs Schema)
**Decision:** Map DB values to Dutch UI labels:
- `draft` → "Open"
- `final` → "Vergrendeld"
- `submitted` → "Ingediend"
**Implementation:** A `statusLabel` helper object in the BTW lib file.

### D-03: Rubrieken Scope (OB-aangifte Form)
**Decision:** Show only domestic Dutch rubrieken: 1a (21%), 1b (9%), 1e (0%/vrijgesteld), 5a (subtotaal omzet), 5b (voorbelasting), 5c (te betalen / terug te vragen).
**Rationale:** Eenmanszazen have only Dutch domestic transactions; rubrieken 1c, 1d, 2a, 3a–c, 4a, 4b apply to EU and non-EU trade which is out of scope.
**r5d / r5e / r5f:** Not shown unless KOR applies — KOR reduction goes in r5d; r5e/r5f only if using schatting method. For MVP: show r5d if KOR flag is set in settings, otherwise hide.

### D-04: BTW Period Auto-Creation
**Decision:** When the user navigates to the BTW Aangifte page, auto-create the `btw_periods` row for the current (most recent completed or still-open) quarter if it doesn't exist. Use `INSERT OR IGNORE`.
**Rationale:** Eliminates manual "new period" step; unique constraint (year, quarter) prevents duplicates.

### D-05: KOR Threshold
**Decision:** €20,000 annual omzet threshold is hardcoded (Dutch law, not configurable).
**KOR omzet** = sum of all rubriek 1a + 1b omzet (excl. BTW) for the full calendar year (all 4 quarters), not just the selected quarter.
**Warning levels:**
- `<= €18,000` — geen waarschuwing
- `€18,001 – €20,000` — geel/oranje banner ("Bijna KOR-drempel bereikt")
- `> €20,000` — rood banner ("KOR-drempel overschreden")

### D-06: Deadline Countdown
**Decision:** Deadline = last day of the month following quarter end.
- Q1 (Jan–Mar) → 30 april
- Q2 (Apr–Jun) → 31 juli
- Q3 (Jul–Sep) → 31 oktober
- Q4 (Oct–Dec) → 31 januari (next year)
**Display:** Shows on BTW page header as "X dagen tot aangifte deadline". Turns red when ≤ 7 days.

### D-07: Navigation
**Decision:** "BTW Aangifte" nav item added to AppShell sidebar between "Rapporten" and "Instellingen". Same navItems array pattern. Route: `/btw-aangifte`.

### D-08: Rubriek → btw_code Mapping
| Rubriek | btw_code(s) on splits | Amount column |
|---------|----------------------|---------------|
| 1a omzet | HOOG_VERK_21 | SUM(excl-BTW credit splits) |
| 1a btw | HOOG_VERK_21 | SUM(btw credit splits) |
| 1b omzet | LAAG_VERK_9 | SUM(excl-BTW credit splits) |
| 1b btw | LAAG_VERK_9 | SUM(btw credit splits) |
| 1e omzet | GEEN_VERK_0 | SUM(credit splits) |
| 5b voorbelasting | HOOG_INK_21, LAAG_INK_9 | SUM(btw debit splits) |
| 5a subtotaal | 1a_btw + 1b_btw + 1e_btw (= 0) | derived |
| 5c | 5a_btw - 5b_voorbelasting | derived (positive = te betalen, negative = terug te vragen) |

**Sign note:** VERK splits are credits (amount_cents < 0 for revenue accounts). Query must use `ABS()` or negate. HOOG_INK/LAAG_INK are debits.

### D-09: Quarter Selection UI
**Decision:** Simple quarter selector: show current open/draft quarter by default. Allow navigating to previous quarters (select year + quarter). Do NOT auto-navigate to next quarter.

### D-10: Lock/Submit Actions
- "Vergrendelen" button: only available on `draft` periods. Freezes values, sets status = `final`.
- "Markeer als Ingediend" button: only on `final` periods. Sets status = `submitted`, submitted_at = now().
- No unlock: once locked, user cannot revert to draft (audit trail). If correction needed, they edit journal entries and lock a new corrected period by creating an amended entry note.

## Carried-Forward Constraints
- Money: all amounts in INTEGER eurocents (never REAL)
- DB access: `getDb()` singleton from `src/lib/db.ts`
- Dutch locale throughout — all labels in Dutch
- `formatCents()` from `src/lib/format.ts` for all display amounts
- `useFiscalYear()` context is available but BTW periods are calendar-year based (Q1–Q4), not FY-based — use the quarter's calendar year, not the active FY

## Out of Scope (Phase 5)
- Digipoort / API submission to Belastingdienst
- r1c (other rates), r1d (private use), r2/r3/r4 (EU + non-EU transactions)
- r5e (schatting-based KOR correction)
- Multiple BTW rates within a single invoice split (already locked in schema as split-level btw_code)
- PDF export of aangifte form
