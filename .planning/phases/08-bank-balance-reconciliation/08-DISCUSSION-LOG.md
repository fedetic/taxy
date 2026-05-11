# Phase 8: Bank Balance Reconciliation - Discussion Log

> **Audit trail only.** Do not use as input to planning, research, or execution agents.
> Decisions are captured in 08-CONTEXT.md — this log preserves the alternatives considered.

**Date:** 2026-05-11
**Phase:** 08-bank-balance-reconciliation
**Areas discussed:** View placement, Transaction list depth, Reconciliation persistence, Difference display

---

## View Placement

| Option | Description | Selected |
|--------|-------------|----------|
| New sidebar tab "Afstemming" | Matches 'dedicated view' success criterion; same pattern as BTW Aangifte | ✓ |
| Sub-page of Rekeningen | Navigate to account 1010 → see reconciliation there | |
| Panel inside GrootboekPage | Embedded below the ledger for account 1010; no new tab | |

**User's choice:** New sidebar tab "Afstemming"
**Notes:** Consistent with the ROADMAP success criterion wording ("dedicated reconciliation view"). Follows established top-level tab pattern.

---

## Transaction List Depth

| Option | Description | Selected |
|--------|-------------|----------|
| Summary card only | Final cumulative balance + reconciliation input; no transaction rows | ✓ |
| Full transaction list | All 1010 splits from inception with running balance (could be 500+ rows) | |
| Hybrid | Summary card at top + last 30 transactions below | |

**User's choice:** Summary card only
**Notes:** The GrootboekPage already provides ledger detail. Reconciliation view should be focused — one number in, one number out.

---

## Reconciliation Persistence

| Option | Description | Selected |
|--------|-------------|----------|
| Ephemeral | Not saved; user re-enters each time | ✓ |
| Persist last entered amount | Save to localStorage; field pre-fills on next visit | |
| Save as reconciliation point | Store date + amount in DB (lightweight RECON-03) | |

**User's choice:** Ephemeral
**Notes:** RECON-03 (reconciliation history) is explicitly deferred. No DB schema changes. Simpler state.

---

## Difference Display

| Option | Description | Selected |
|--------|-------------|----------|
| Amount + label only | "Verschil: €32,10" in green/amber | ✓ |
| Three-line summary | "Boeksaldo €4.532 · Banksaldo €4.500 · Verschil €32,10" all visible | |
| Amount + brief explanation | "Verschil: €32,10 (boek is hoger dan bank)" | |

**User's choice:** Amount + label only
**Notes:** Clean and consistent with `formatCents` usage elsewhere. Color conveys urgency without extra text.

---

## Agent's Discretion

- Placeholder state before bank balance is entered (empty field) — researcher to recommend
- Whether to use a shared euro input component or inline the cents-parsing logic

## Deferred Ideas

- RECON-03 reconciliation history — future phase
- Multi-account reconciliation — deferred per REQUIREMENTS.md
- Persisting last entered balance to localStorage — considered and rejected for v2.0
