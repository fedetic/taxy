# Phase 4: Reports — Discussion Log

**Date:** 2026-05-03
**Facilitator:** GSD discuss-phase

## Areas Discussed

### Report Navigation
- **Question:** One "Rapporten" page with tabs, or separate nav items per report?
- **Decision (agent):** Single "Rapporten" nav item, 3 tabs (W&V / Balans / Proefbalans). Matches Phase 3's tab pattern.

### P&L & Balans Structure
- **Options:** Grouped with subtotals | Flat account list
- **Selected:** Grouped with subtotals (real statutory report look)

### Balans Date Selection
- **Decision (agent):** Defaults to FY `end_date`; optional date picker for mid-year snapshots.

### Zero-Balance Accounts
- **Decision (agent):** Hidden by default (standard Dutch accounting behavior).

### Export / Print
- **Options:** Browser print only | Copy to clipboard | Not needed
- **Selected:** Browser print (`window.print()`) with print CSS

## Deferred Ideas
- PDF / CSV export — future phase
- Comparative reports (YoY) — future phase

