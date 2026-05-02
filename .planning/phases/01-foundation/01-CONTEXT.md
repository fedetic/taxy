# Phase 1: Foundation - Context

**Gathered:** 2026-05-02
**Status:** Ready for planning

<domain>
## Phase Boundary

Phase 1 delivers the Tauri app scaffold with a crash-safe SQLite database (integer eurocents, WAL mode, FK enforcement), a first-launch setup wizard, automatic daily backup, and a settings screen. No bookkeeping logic is built here — only the infrastructure every later phase depends on.

</domain>

<decisions>
## Implementation Decisions

### First-Launch Experience
- **D-01:** On first launch, show a single-screen setup wizard before the main app is displayed. Fields: bedrijfsnaam, BTW-nr, KOR flag, backup folder path.
- **D-02:** All wizard fields on one page — no multi-step flow.
- **D-03:** Backup folder defaults to the platform AppData/AppSupport path. The wizard displays this default and lets the user change it, but it is pre-filled so they can accept with one click.

### Database
- **D-04:** All money columns use INTEGER (eurocents). REAL/FLOAT/NUMERIC affinity is forbidden throughout the schema.
- **D-05:** Every SQLite connection enforces `PRAGMA foreign_keys = ON`, `PRAGMA journal_mode = WAL`, `PRAGMA synchronous = NORMAL` on open — not just at schema creation time.
- **D-06:** SQLite database file lives in the platform AppData/AppSupport directory (Tauri's `appDataDir`).

### Backup
- **D-07:** One backup snapshot is written per app launch (not per calendar day). Last 10 snapshots retained; older ones deleted automatically.
- **D-08:** Backup folder is user-configurable via the settings screen; default is platform AppData/AppSupport.

### Settings Screen
- **D-09:** Settings screen includes: bedrijfsnaam, BTW-nummer, KOR flag (checkbox), backup folder path (with file-picker), and a "backup now" manual trigger.
- **D-10:** Settings are stored in the SQLite database (a `settings` key-value table), not a separate config file.

### the agent's Discretion
- Window behavior (single window vs. system tray) — agent decides; standard single-window behavior is fine for v1.
- Tauri window title, icon, and app metadata — agent decides.

</decisions>

<canonical_refs>
## Canonical References

**Downstream agents MUST read these before planning or implementing.**

### Project Context
- `.planning/PROJECT.md` — Project scope, constraints, and core value
- `.planning/REQUIREMENTS.md` — v1 requirements; Phase 1 covers DATA-01

### Architecture & Stack
- `.planning/research/STACK.md` — Definitive technology choices: Tauri v2, SQLite via `@tauri-apps/plugin-sql`, React/Vite, shadcn/ui
- `.planning/research/ARCHITECTURE.md` — Data model (transaction+splits), SQLite schema patterns, build order rationale
- `.planning/research/PITFALLS.md` — Critical pitfalls: INTEGER cents, FK ON per connection, WAL mode, single-instance lock, soft deletes

### No external specs — requirements fully captured in decisions above.

</canonical_refs>

<code_context>
## Existing Code Insights

### Reusable Assets
- None yet — Phase 1 is the first phase; all code is new.

### Established Patterns
- None yet — patterns established here carry forward to all later phases.

### Integration Points
- SQLite schema established in this phase is the foundation for all subsequent phases (Ledger Core, Reports, BTW Engine, Import).
- Settings (bedrijfsnaam, BTW-nr, KOR flag) are read by Phase 5 (BTW Engine) for aangifte pre-fill.

</code_context>

<specifics>
## Specific Ideas

- No specific UI references — open to standard shadcn/ui form patterns for the wizard and settings screen.

</specifics>

<deferred>
## Deferred Ideas

- Multi-tenancy / multiple administrations per install — explicitly out of scope (one install = one bedrijf).
- Cloud sync or multi-device backup — out of scope for v1.
- System tray / minimize-to-tray behavior — deferred; standard single-window behavior for v1.

</deferred>

---

*Phase: 1-Foundation*
*Context gathered: 2026-05-02*
