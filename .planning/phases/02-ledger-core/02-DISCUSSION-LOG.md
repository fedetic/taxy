# Phase 2: Ledger Core — Discussion Log

**Phase:** 2 — Ledger Core
**Discussed:** 2026-05-02
**Areas covered:** 4 (Rekeningschema seeding, Journal entry form, Fiscal year switching, Account deletion rules)

---

## Area 1: Dutch Rekeningschema Seeding

| Question | Options | Selected |
|----------|---------|----------|
| How many accounts to seed? | Minimal (~20) / Moderate (~50) / Full standard (~100+) | **Moderate (~50)** |
| Which account code numbering? | Standard 4-digit 0xxx–9xxx / e-boekhouden style | **Standard 4-digit (0xxx–9xxx)** |
| Flat list or parent/child hierarchy? | Flat list / Parent/child groups | **Agent's discretion** (flat recommended) |
| Pre-link BTW accounts at seed time? | Yes — pre-link BTW accounts / No — user configures manually | **Yes** |

**Decisions captured:** D-01, D-02, D-03, D-04

---

## Area 2: Journal Entry Form Design

| Question | Options | Selected |
|----------|---------|----------|
| How to enter debet/credit splits? | Single table with D/C toggle / Two-column layout / Amount with sign | **Single table with D/C toggle** |
| When to show Σ=0 balance? | Live running total / On submit only / Live total + submit block | **Live running total (submit disabled when Σ≠0)** |
| How many rows on form open? | Minimum 2 rows always / Start with 1, grow on demand | **Minimum 2 rows always** |
| How to edit an existing entry? | Inline edit / Modal/drawer / Separate edit page | **Inline edit** |

**Decisions captured:** D-08, D-09, D-10, D-11, D-12

---

## Area 3: Fiscal Year Switching

| Question | Options | Selected |
|----------|---------|----------|
| Global selector or per-view filter? | Global year selector in sidebar/header / Per-view filter | **Global year selector in sidebar/header** |
| Which years seeded on first launch? | Current calendar year only / Auto-seed a range | **Current calendar year only** |

**Decisions captured:** D-13, D-14, D-15

---

## Area 4: Account Deletion Rules

| Question | Options | Selected |
|----------|---------|----------|
| Delete account with existing entries? | Block delete / Soft-delete always / Soft-delete if used, hard delete if empty | **Block delete with Dutch error message** |
| Protect system-seeded accounts? | Block delete of system accounts / Allow delete of any account | **Block delete of system accounts (rename only)** |

**Decisions captured:** D-05, D-06

---

## Deferred Ideas

- Account import from CSV (Phase 6 scope)
- Period close / audit lock (v2)
- Account re-assignment wizard (UX nicety, out of scope for Phase 2)

---

*Discussion log is for human reference only — not consumed by downstream agents.*
