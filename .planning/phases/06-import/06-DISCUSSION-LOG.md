# Phase 6: Import — Discussion Log

## Session
Date: 2025-06-20
Phase: 6 — Import
Participants: User + Copilot

## Gray Areas Identified

| Area | Options Presented | Decision | Rationale |
|---|---|---|---|
| File format | CSV only / CSV + Excel | **CSV only** | Simpler parser, no xlsx dependency |
| Account mapping | Auto by code / Manual mapping screen / Auto + flag mismatches | **Auto-map by code, flag mismatches in preview** | Best of both worlds — automatic where possible, manual fallback |
| Duplicate handling | (auto-decided) | Skip by date+reference+amount | Standard import behavior |
| Error handling | (auto-decided) | Skip bad rows, show skipped list | Don't abort 5 years of history on one bad row |

## Agent Auto-Decisions (not asked)
- Fiscal year assignment: use mutation date (same as manual entries)
- Historical BTW mapping: date-based lookup table (LAAG_VERK pre-2019 → LAAG_VERK_9, etc.)
- Opening balance: contra-account = Eigen Vermogen (researcher to confirm exact code)
- Preview UX: full-page table with summary bar + inline account remapping + Importeer/Annuleren

## Deferred Ideas
- Excel (.xlsx) support — user chose CSV-only; add in v2 if demand
