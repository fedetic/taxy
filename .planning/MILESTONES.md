# Milestones — Taxy

## v1.0 Foundation

**Status:** ✅ SHIPPED  
**Date:** 2026-05-04  
**Phases:** 1–6  
**Plans:** 22  
**Commits:** 117  
**Timeline:** 2026-05-02 → 2026-05-04 (2 days)  
**LOC:** 6,209 TypeScript/TSX · 171 Rust · 266 SQL

### Delivered

1. **Crash-safe Tauri + SQLite app scaffold** — WAL mode, integer eurocents schema (8 tables), daily backup rotation (VACUUM INTO, last-10 kept), first-launch setup wizard, settings screen
2. **Full Dutch double-entry ledger** — 51-account rekeningschema seeded on first launch, account CRUD with BTW-code linking and system-account protection, journal entries with Σ=0 enforcement, fiscal year management
3. **Ledger navigation + invoice tracking** — per-account grootboek with SQL window-function running balance, date presets, sent/received invoice log with BTW auto-calc and journal-entry linking
4. **Three statutory Dutch reports** — Winst- en Verliesrekening, Balans, Proefbalans with fiscal year scoping, date presets, custom date range, and print support
5. **Quarterly BTW aangifte engine** — rubriek aggregation from account-tagged splits, period management (Open/Vergrendeld/Ingediend), prefilled OB-aangifte form, KOR indicator with €18K/€20K thresholds, deadline countdown
6. **e-boekhouden CSV import** — file picker, preview before commit, account remapping for unknown codes, duplicate detection via source_ref, opening-balance routing to Eigen Vermogen

### Known Tech Debt at Close

- LEDG-03: Grootboek balance is period-relative (not cumulative from prior periods)
- INV-03: Cannot link invoice to existing journal entry after creation
- BTW-01: Rubriek 1e (0%-omzet) structurally unreachable
- BTW-04: KOR omzet excludes draft quarters
- Nyquist VALIDATION.md missing for phases 1–4

### Archive

- Roadmap: [.planning/milestones/v1.0-ROADMAP.md](milestones/v1.0-ROADMAP.md)
- Requirements: [.planning/milestones/v1.0-REQUIREMENTS.md](milestones/v1.0-REQUIREMENTS.md)
- Audit: [.planning/v1.0-MILESTONE-AUDIT.md](v1.0-MILESTONE-AUDIT.md)
