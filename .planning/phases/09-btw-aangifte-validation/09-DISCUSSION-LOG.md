# Phase 9: BTW Aangifte Validation — Discussion Log

**Date:** 2026-05-11
**Facilitator:** GSD discuss-phase
**Mode:** default (interactive)

---

## Areas Discussed

All 4 gray areas selected by user.

---

### D-01 — Deadline holiday shift

**Question:** How thorough should the holiday adjustment be?

| Option | Selected |
|--------|----------|
| Weekends only (simpler, predictable) | ✅ |
| Weekends + hard-coded Dutch holidays list | |
| Weekends + Easter-based holidays (computed) | |

**Decision:** Weekend-only shift. Dutch national holidays explicitly excluded for simplicity and predictability.

---

### D-02 — Validation panel placement

**Question:** Where should pass/fail/warning indicators appear?

| Option | Selected |
|--------|----------|
| New ValidationPanel card below AangifteForm | ✅ |
| Status row embedded at the top of AangifteForm | |
| Banner at the top of BtwPage | |

**Decision:** New `ValidationPanel` component below `AangifteForm` in `BtwPage.tsx`. Keeps concerns separated.

---

### D-03 — Validation rules

**Question:** What triggers each state?

**User:** "you decide"

**Agent decision:**
- ✅ PASS: rubrieken loaded, non-zero values, status is draft/final
- ⚠ WARN: rubrieken all zero (no bookings this quarter)
- ℹ INFO: status is submitted (already filed)
- ⚠ WARN: totals consistency check fails (±1 cent tolerance)

---

### D-04 — Net amount display

**Question:** Is the net amount requirement already met by existing AangifteForm r5c row?

**User:** "I think already met, but you can double check"

**Agent verification:** Confirmed — `AangifteForm` line 130–141 already renders r5c_subtotaal as "Te betalen aan Belastingdienst / Terug te vragen" with green/red coloring.

**Decision:** No new display needed. Success criterion already satisfied.
